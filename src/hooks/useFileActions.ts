import { getSecret, VAULT_KEY_CHANNEL_ID, channelIdKey } from "../lib/secure/vault";
import { logger } from "@/lib/logger";
import {
  getErrorMessage,
  normalizeFolderFullPath,
  normalizeFolderPath,
  validateFolderName,
} from "@/lib/utils";
import {
  deleteTelegramMessage,
  folderIdForPath,
  fullPathForFolder,
  findFoldersByPath,
} from "../lib/storage/metadataStore";
import { useFileStore } from "../stores/fileStore";
import { useAuthStore } from "../stores/authStore";
import { FileColorLabel, TeleFile, TeleFileVersion } from "../lib/types";
import { toast } from "sonner";
import { cacheFileOffline, removeOfflineCache } from "../lib/storage/offlineStorage";
import {
  canonicalChannelId,
  clearDeletedMessages,
  recordDeletedMessages,
} from "../lib/storage/tombstones";
import { isBackupItem } from "../lib/backup/visibility";
import { getFileMessageIds } from "../lib/files/segmentHelpers";
import { cloneTelegramFileMessages } from "../lib/upload/dedupeCheck";
import { removeManifestEntriesByMessageIds } from "../lib/backup/manifest";
import { logVaultState } from "../lib/runtime/bridge";
import {
  enqueueSave,
  flushAllQueues,
  retryQueue,
  IndexRetryExhaustedError,
} from "../lib/storage/indexQueue";
import { IndexNotReadyError, isIndexReady } from "../lib/telegram/indexReadiness";
import { useCallback, useMemo } from "react";
import { logEvent } from "../lib/events";
import i18n from "../i18n";
import { useTranslation } from "react-i18next";


/**
 * ActionQueue — serializes offline-toggle operations (which touch local FS)
 * so a single file can't have two concurrent download/remove flows.
 *
 * Index writes are no longer serialized here. The IndexQueue owns all
 * index persistence and coalesces concurrent actions automatically.
 */
class ActionQueue {
  private queue: (() => Promise<any>)[] = [];
  private running = false;

  async enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const res = await task();
          resolve(res);
        } catch (err) {
          reject(err);
        }
      });
      this.process();
    });
  }

  private async process() {
    if (this.running) return;
    this.running = true;
    useFileStore.getState().setIsOperating(true);

    try {
      while (this.queue.length > 0) {
        const task = this.queue.shift();
        if (task) {
          try {
            await task();
          } catch (err) {
            logger.error("Error executing queued task:", err);
          }
        }
      }
    } finally {
      this.running = false;
      useFileStore.getState().setIsOperating(false);
    }
  }
}

const fileActionQueue = new ActionQueue();

const DIRECTORY_MIMES = new Set(["inode/directory", "application/x-directory"]);

function isFolder(file: TeleFile): boolean {
  return DIRECTORY_MIMES.has(file.mime);
}

function snapshotOfFile(file: TeleFile): TeleFileVersion {
  return {
    messageId: file.messageId,
    channelId: file.channelId,
    size: file.size,
    uploadedAt: file.uploadedAt,
    ...(file.name ? { name: file.name } : {}),
    ...(file.mime ? { mime: file.mime } : {}),
    ...(file.hash ? { hash: file.hash } : {}),
    ...(file.segments ? { segments: file.segments } : {}),
    ...(file.enc ? { enc: file.enc } : {}),
  };
}

function isNameTakenInFolder(files: TeleFile[], folderPath: string, name: string): boolean {
  const target = normalizeFolderPath(folderPath);
  return files.some((f) => {
    if (f.trashed || f.archived) return false;
    if (isFolder(f)) return false;
    return normalizeFolderPath(f.folderPath) === target && f.name === name;
  });
}

function uniqueCopyFileName(files: TeleFile[], folderPath: string, name: string): string {
  if (!isNameTakenInFolder(files, folderPath, name)) return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 1; i < 10000; i++) {
    const candidate = `${base} (${i})${ext}`;
    if (!isNameTakenInFolder(files, folderPath, candidate)) return candidate;
  }
  return `${base} (${Date.now()})${ext}`;
}

function uniqueCopiedFolderName(files: TeleFile[], parentPath: string, name: string): string {
  const parent = normalizeFolderPath(parentPath);
  const existing = new Set(
    files
      .filter((f) => isFolder(f) && normalizeFolderPath(f.folderPath) === parent)
      .map((f) => f.name)
  );
  let candidate = `${name} (copy)`;
  let suffix = 2;
  while (existing.has(candidate)) {
    candidate = `${name} (copy ${suffix++})`;
  }
  return candidate;
}

function newCopyId(): string {
  return Math.random().toString(36).substring(2, 11);
}

function getFolderFullPath(folder: TeleFile): string {
  return normalizeFolderFullPath(folder.folderPath, folder.name);
}

function isSameOrDescendantPath(path: string, parentPath: string): boolean {
  const normalizedPath = normalizeFolderPath(path);
  const normalizedParentPath = normalizeFolderPath(parentPath);
  return normalizedPath === normalizedParentPath || normalizedPath.startsWith(`${normalizedParentPath}/`);
}

function matchesSingleFileOrSubtree(candidate: TeleFile, target: TeleFile): boolean {
  if (candidate.id === target.id) return true;
  if (!isFolder(target)) return false;
  const folderPathPrefix = getFolderFullPath(target);
  return (
    (isFolder(candidate) && getFolderFullPath(candidate) === folderPathPrefix) ||
    isSameOrDescendantPath(candidate.folderPath, folderPathPrefix)
  );
}

function matchesBulkFilesOrSubtree(
  candidate: TeleFile,
  fileIdSet: Set<string>,
  folderPrefixes: string[]
): boolean {
  if (fileIdSet.has(candidate.id)) return true;
  if (folderPrefixes.length === 0) return false;
  return folderPrefixes.some(
    (prefix) =>
      (isFolder(candidate) && getFolderFullPath(candidate) === prefix) ||
      isSameOrDescendantPath(candidate.folderPath, prefix)
  );
}

/**
 * Push a snapshot of the current files array onto the rollback ring.
 * Each call to `applyOptimistic` does this BEFORE mutating, so each action
 * gets its own independent rollback target (replaces the old global
 * `originalFilesBeforeOptimistic` which only worked for the first action).
 */
function pushSnapshotForRollback(): void {
  useFileStore.getState().pushSnapshot();
}

/**
 * Pop the most recent rollback snapshot and restore the files array to it.
 * Called when an action's index save fails with a HARD error.
 */
/** Exported for tests: only the action that still owns the store may roll it back. */
export function isCurrentOptimisticState(appliedFiles: TeleFile[]): boolean {
  return useFileStore.getState().files === appliedFiles;
}

function rollbackToLastSnapshot(): boolean {
  const snap = useFileStore.getState().popSnapshot();
  if (!snap) return false;
  useFileStore.getState().setFiles(snap);
  return true;
}

/**
 * Optimistically apply a new files array and persist it to Telegram.
 *
 * - Pushes a rollback snapshot BEFORE the optimistic update so each call
 *   has its own independent rollback target.
 * - Routes the persistence through the IndexQueue, which coalesces
 *   concurrent calls into a single Telegram edit. Transient errors
 *   (FLOOD_WAIT, timeout) stay optimistic and retry indefinitely; hard
 *   errors trigger a rollback to the snapshot.
 */
async function applyOptimistic(
  channelId: string,
  nextFiles: TeleFile[],
  options: { skipRollbackOnHardError?: boolean; eventType?: string; eventPayload?: Record<string, unknown> } = {}
): Promise<void> {
  const store = useFileStore.getState();

  // Suppress writes unless discovery produced a complete index AND the initial
  // bootstrap has finished applying it. A cached file list is NOT enough:
  // persisting an optimistic state on top of unknown Telegram state can
  // overwrite a newer index with a stale/partial one.
  if (!isIndexReady() || !store.bootstrapComplete) {
    await logVaultState(
      `ACTION_SUPPRESSED_INDEX_NOT_READY state=${store.indexLoadState} files=${nextFiles.length}`
    );
    // Nothing was applied yet, so there is nothing to roll back. Popping a
    // snapshot here would restore a *previous* action's state.
    toast.error(i18n.t("files:actions.bootstrapPending"));
    throw new IndexNotReadyError();
  }

  pushSnapshotForRollback();
  store.setFiles(nextFiles);
  // setFiles normalizes into a new array; remember the exact reference that
  // this action applied so we only roll back our own optimistic state.
  const appliedFiles = useFileStore.getState().files;
  store.setSyncing(true);

  try {
    await enqueueSave(channelId, nextFiles);
    // Commit succeeded (or is being transparently retried). Clear this
    // snapshot from the ring — the optimistic state is now canonical.
    useFileStore.getState().popSnapshot();
    await logVaultState(`ACTION_OK files=${nextFiles.length}`);
    // Audit-log this action. Fire-and-forget — failures never interrupt
    // the user's flow. Caller passes `eventType` for known actions;
    // falls back to a generic type for un-tagged callers (none today,
    // but keeps the hook forward-compatible).
    if (options.eventType) {
      logEvent({
        type: options.eventType,
        payload: { fileCount: nextFiles.length, ...options.eventPayload },
      });
    }
  } catch (err: unknown) {
    // Retry exhaustion is not a hard failure: the state was intentionally
    // kept and will be retried (60s timer / manual Retry). Never roll it back.
    if (err instanceof IndexRetryExhaustedError) {
      if (isCurrentOptimisticState(appliedFiles)) {
        useFileStore.getState().popSnapshot();
      }
      await logVaultState(`ACTION_INDEX_STUCK kept=true: ${getErrorMessage(err, String(err))}`);
      toast.warning(i18n.t("files:actions.indexStuck"));
      return;
    }
    if (options.skipRollbackOnHardError) {
      await logVaultState(`ACTION_HARD_ERR_NO_ROLLBACK: ${getErrorMessage(err, String(err))}`);
      throw err;
    }
    // Only roll back if the store still holds *this* action's optimistic
    // state. A newer action may already have applied its own state; rolling
    // back then would clobber it.
    const isCurrent = isCurrentOptimisticState(appliedFiles);
    const rolled = isCurrent ? rollbackToLastSnapshot() : false;
    await logVaultState(
      `ACTION_HARD_ERR rolled=${rolled} current=${isCurrent}: ${getErrorMessage(err, String(err))}`
    );
    if (!isCurrent) throw err;
    toast.error(
      i18n.t("files:actions.saveFailed", { error: getErrorMessage(err, i18n.t("files:actions.unknownError")) })
    );
    throw err;
  } finally {
    useFileStore.getState().setSyncing(false);
  }
}

function messageIdsFor(files: TeleFile[]): number[] {
  const ids = new Set<number>();
  for (const file of files) {
    for (const id of getFileMessageIds(file)) ids.add(id);
    for (const version of file.versions ?? []) {
      for (const id of getFileMessageIds({
        messageId: version.messageId,
        segments: version.segments,
      })) {
        ids.add(id);
      }
    }
  }
  return Array.from(ids);
}

/**
 * Message ids that actually live in `channelId`. Imported Telegram chat files
 * carry their source channel id; their message ids must never be deleted from
 * (or tombstoned in) the TeleDrive storage channel just because both ids are
 * small integers. Version snapshots are checked individually because an
 * overwritten imported file can point its current entry at the storage
 * channel while its older version still lives in the source chat.
 */
function storageMessageIdsFor(channelId: string, files: TeleFile[]): number[] {
  const canonical = canonicalChannelId(channelId);
  const ids = new Set<number>();
  for (const file of files) {
    if (!file.channelId || canonicalChannelId(file.channelId) === canonical) {
      for (const id of getFileMessageIds(file)) ids.add(id);
    }
    for (const version of file.versions ?? []) {
      const versionChannel = version.channelId || file.channelId;
      if (
        !versionChannel ||
        canonicalChannelId(versionChannel) === canonical
      ) {
        for (const id of getFileMessageIds({
          messageId: version.messageId,
          segments: version.segments,
        })) {
          ids.add(id);
        }
      }
    }
  }
  return Array.from(ids);
}

async function deleteRemoteResourcesForFiles(
  channelId: string,
  targets: TeleFile[],
  logContext: string
): Promise<void> {
  await Promise.allSettled(targets.map((f) => removeOfflineCache(f.id)));
  const msgIds = storageMessageIdsFor(channelId, targets);
  if (msgIds.length === 0) return;
  await Promise.allSettled(
    msgIds.map((msgId) =>
      deleteTelegramMessage(channelId, msgId).catch((err) => {
        logger.warn(
          `[${logContext}] Could not delete message ${msgId}:`,
          err?.message || err
        );
      })
    )
  );
}

/** Remove durable manifest rows for backup files the user deleted. */
async function forgetDeletedBackupEntries(
  channelId: string,
  targets: TeleFile[],
): Promise<void> {
  const backupIds = messageIdsFor(targets.filter((f) => isBackupItem(f)));
  if (backupIds.length === 0) return;
  try {
    await removeManifestEntriesByMessageIds(channelId, backupIds);
  } catch (err) {
    logger.warn("[useFileActions] Failed to prune backup manifest:", err);
  }
}

/**
 * Permanently removing entries must also stop the orphan scan and manifest
 * merge from treating their still-existing Telegram messages as live files.
 * Record local tombstones before the index commit; clear them again if the
 * commit rolls the optimistic state back.
 */
async function applyDeletion(
  channelId: string,
  remainingFiles: TeleFile[],
  targets: TeleFile[],
  options: { eventType: string; eventPayload?: Record<string, unknown> },
): Promise<void> {
  const messageIds = storageMessageIdsFor(channelId, targets);
  recordDeletedMessages(channelId, messageIds);
  try {
    await applyOptimistic(channelId, remainingFiles, options);
  } catch (err) {
    const stillPresent = new Set(
      messageIdsFor(useFileStore.getState().files),
    );
    clearDeletedMessages(
      channelId,
      messageIds.filter((id) => stillPresent.has(id)),
    );
    throw err;
  }
}

if (typeof window !== "undefined") {
  // Best-effort flush on tab close. The queue resolves any pending entries
  // so callers don't hang. We don't try to await (browsers can't).
  window.addEventListener("beforeunload", () => {
    void flushAllQueues();
  });

  // Expose a tiny dev hook so the diagnostics page can force a retry.
  (window as any).__teledriveRetryIndex = (channelId: string) =>
    retryQueue(channelId);

  // Emergency gate release. If bootstrap ever wedges past its safety nets
  // (Tauri IPC deadlock, hung GramJS request, etc.), the user can open
  // DevTools and run `__teledriveForceBootstrapComplete()` to flip the gate
  // so drag/drop/rename/delete work again. This should never normally need
  // to run — the dead-man switch in bootstrap.ts handles it — but it's a
  // cheap last-resort escape hatch.
  (window as any).__teledriveForceBootstrapComplete = () => {
    useFileStore.getState().setBootstrapComplete(true);
    useFileStore.getState().setIndexLoadState("ready");
    logger.warn(
      "[teledrive] bootstrapComplete and indexLoadState forced to ready via dev hook — gate bypassed"
    );
  };
}

export function useFileActions() {
  const isOperating = useFileStore((state) => state.isOperating);
  const currentFolder = useFileStore((state) => state.currentFolder);
  const phoneNumber = useAuthStore((state) => state.phoneNumber);
  const { t } = useTranslation("files");

  const getChannelId = useCallback(async () => {
    let cid: string | null = null;
    if (phoneNumber) {
      cid = await getSecret(channelIdKey(phoneNumber));
    }
    if (!cid) {
      cid = await getSecret(VAULT_KEY_CHANNEL_ID);
    }
    if (!cid) {
      toast.error(t("actions.channelNotInitialized"));
      throw new Error("Channel ID missing");
    }
    return cid;
  }, [phoneNumber, t]);

  const createFolder = useCallback(async (name: string) => {
    const validation = validateFolderName(name);
    if (!validation.ok) {
      if (validation.reason === "slash") {
        toast.error(t("actions.folder.invalidSlash"));
      }
      return;
    }
    try {
      const channelId = await getChannelId();
      const cleanName = validation.name;

      // No-op if a folder with the same full path already exists.
      const files = useFileStore.getState().files;
      const targetParent = normalizeFolderPath(currentFolder);
      const newFullPath = normalizeFolderFullPath(targetParent, cleanName);
      if (findFoldersByPath(files, newFullPath).length > 0) {
        toast.info(t("actions.folder.alreadyExists", { name: cleanName }));
        return;
      }

      const newFolder: TeleFile = {
        id: folderIdForPath(newFullPath),
        name: cleanName,
        size: 0,
        mime: "inode/directory",
        folderPath: targetParent,
        messageId: 0,
        channelId,
        uploadedAt: Date.now(),
        starred: false,
        trashed: false,
      };

      toast.success(t("actions.folder.created", { name: cleanName }));
      await applyOptimistic(channelId, [...files, newFolder], { eventType: "folder.created", eventPayload: { name: cleanName } });
    } catch (err: unknown) {
      logger.error("Failed to create folder:", err);
      toast.error(getErrorMessage(err, t("actions.folder.createFailed")));
    }
  }, [currentFolder, getChannelId, t]);

  const renameFile = useCallback(async (fileId: string, newName: string) => {
    if (!newName.trim()) return;
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const fileToRename = allFiles.find((f) => f.id === fileId);
      if (!fileToRename) throw new Error(t("actions.fileNotFound"));

      const isFolderRename = fileToRename.mime === "inode/directory" || fileToRename.mime === "application/x-directory";

      let oldPath = "";
      let newPath = "";
      let cleanNewName = newName.trim().normalize("NFC");
      if (isFolderRename) {
        const validation = validateFolderName(newName);
        if (!validation.ok) {
          if (validation.reason === "slash") {
            toast.error(t("actions.folder.invalidSlash"));
          }
          return;
        }
        cleanNewName = validation.name;
        oldPath = fullPathForFolder(fileToRename);
        newPath = normalizeFolderFullPath(fileToRename.folderPath, cleanNewName);
      }

      const updatedFiles = allFiles.map((f) => {
        if (isFolderRename) {
          if (isFolder(f) && fullPathForFolder(f) === oldPath) {
            return { ...f, name: cleanNewName };
          }
          const currentPath = normalizeFolderPath(f.folderPath);
          if (currentPath === oldPath) {
            return { ...f, folderPath: newPath };
          }
          if (currentPath.startsWith(oldPath + "/")) {
            return { ...f, folderPath: newPath + currentPath.substring(oldPath.length) };
          }
          return f;
        }
        if (f.id === fileId) {
          return { ...f, name: cleanNewName };
        }
        return f;
      });

      toast.success(t("actions.rename.success"));
      await applyOptimistic(channelId, updatedFiles, { eventType: "file.renamed", eventPayload: { name: fileToRename.name } });
    } catch (err: unknown) {
      logger.error("Failed to rename:", err);
      toast.error(getErrorMessage(err, t("actions.rename.failed")));
    }
  }, [getChannelId, t]);

  const toggleStar = useCallback(async (file: TeleFile) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const currentFile = allFiles.find((f) => f.id === file.id);
      const nextStarred = currentFile ? !currentFile.starred : !file.starred;

      const updatedFiles = allFiles.map((f) =>
        f.id === file.id ? { ...f, starred: nextStarred } : f
      );

      toast.success(nextStarred ? t("actions.star.added") : t("actions.star.removed"));
      // skipRollbackOnHardError: star is a low-stakes metadata toggle. If the index
      // queue hits a transient error it retries automatically; we never want the
      // star to snap back on a timeout — the queue will eventually persist it.
      await applyOptimistic(channelId, updatedFiles, {
        eventType: nextStarred ? "file.starred" : "file.unstarred",
        eventPayload: { name: file.name },
        skipRollbackOnHardError: true,
      });
    } catch (err: unknown) {
      logger.error("Failed to toggle star:", err);
      toast.error(getErrorMessage(err, t("actions.star.failed")));
    }
  }, [getChannelId, t]);

  const moveToTrash = useCallback(async (file: TeleFile) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const trashedAt = Date.now();
      const updatedFiles = allFiles.map((f) =>
        matchesSingleFileOrSubtree(f, file) ? { ...f, trashed: true, trashedAt } : f
      );

      toast.success(t("actions.trash.moved", { name: file.name }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "file.trashed", eventPayload: { name: file.name } });
    } catch (err: unknown) {
      logger.error("Failed to move to trash:", err);
      toast.error(getErrorMessage(err, t("actions.trash.moveFailed")));
    }
  }, [getChannelId, t]);

  const restoreFromTrash = useCallback(async (file: TeleFile) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const updatedFiles = allFiles.map((f) => {
        if (!matchesSingleFileOrSubtree(f, file)) return f;
        const next = { ...f, trashed: false };
        delete next.trashedAt;
        return next;
      });

      toast.success(t("actions.trash.restored", { name: file.name }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "file.restored", eventPayload: { name: file.name } });
    } catch (err: unknown) {
      logger.error("Failed to restore from trash:", err);
      toast.error(getErrorMessage(err, t("actions.trash.restoreFailed")));
    }
  }, [getChannelId, t]);

  const archiveFile = useCallback(async (file: TeleFile) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const updatedFiles = allFiles.map((f) =>
        matchesSingleFileOrSubtree(f, file) ? { ...f, archived: true, starred: false } : f
      );

      toast.success(t("actions.archive.archived", { name: file.name }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "file.archived", eventPayload: { name: file.name } });
    } catch (err: unknown) {
      logger.error("Failed to archive:", err);
      toast.error(getErrorMessage(err, t("actions.archive.archiveFailed")));
    }
  }, [getChannelId, t]);

  const unarchiveFile = useCallback(async (file: TeleFile) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const updatedFiles = allFiles.map((f) =>
        matchesSingleFileOrSubtree(f, file) ? { ...f, archived: false } : f
      );

      toast.success(t("actions.archive.unarchived", { name: file.name }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "file.unarchived", eventPayload: { name: file.name } });
    } catch (err: unknown) {
      logger.error("Failed to unarchive:", err);
      toast.error(getErrorMessage(err, t("actions.archive.unarchiveFailed")));
    }
  }, [getChannelId, t]);

  const deletePermanently = useCallback(async (fileId: string) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const fileToDelete = allFiles.find((f) => f.id === fileId);
      if (!fileToDelete) throw new Error(t("actions.fileNotFound"));

      const targets = allFiles.filter((f) => matchesSingleFileOrSubtree(f, fileToDelete));
      const active = allFiles.filter((f) => !matchesSingleFileOrSubtree(f, fileToDelete));

      toast.success(t("actions.delete.success"));
      await applyDeletion(channelId, active, targets, {
        eventType: "file.deleted",
        eventPayload: { fileId },
      });
      void forgetDeletedBackupEntries(channelId, targets);

      // After the index commits, asynchronously delete offline caches and
      // Telegram messages in the background. If the index save had failed,
      // applyOptimistic would have rolled back and we'd never reach here.
      void (async () => {
        try {
          await deleteRemoteResourcesForFiles(channelId, targets, "deletePermanently");
          logEvent({ type: "file.deleted.acknowledged", payload: { fileId } });
        } catch (err) {
          logger.error("[deletePermanently] Background deletion error:", err);
        }
      })();
    } catch (err: unknown) {
      logger.error("Failed to delete permanently:", err);
      toast.error(getErrorMessage(err, t("actions.delete.failed")));
    }
  }, [getChannelId, t]);

  const emptyTrash = useCallback(async () => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const trashed = allFiles.filter((f) => f.trashed);
      const active = allFiles.filter((f) => !f.trashed);

      if (trashed.length === 0) {
        toast.info(t("actions.emptyTrash.alreadyEmpty"));
        return;
      }

      toast.success(t("actions.emptyTrash.success", { count: trashed.length }));
      await applyDeletion(channelId, active, trashed, {
        eventType: "files.deleted",
        eventPayload: { count: trashed.length },
      });
      void forgetDeletedBackupEntries(channelId, trashed);

      // After the index commits, asynchronously clear cache & delete telegram messages in background
      void (async () => {
        try {
          await deleteRemoteResourcesForFiles(channelId, trashed, "emptyTrash");
        } catch (err) {
          logger.error("[emptyTrash] Background deletion error:", err);
        }
      })();
    } catch (err: unknown) {
      logger.error("Failed to empty trash:", err);
      toast.error(getErrorMessage(err, t("actions.emptyTrash.failed")));
    }
  }, [getChannelId, t]);

  const moveMultipleToTrash = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));

      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const trashedAt = Date.now();
      const updatedFiles = files.map((f) =>
        matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes)
          ? { ...f, trashed: true, trashedAt }
          : f
      );

      toast.success(t("actions.bulk.trashed", { count: fileIds.length }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "files.trashed", eventPayload: { count: fileIds.length } });
    } catch (err: unknown) {
      logger.error("Failed to move multiple to trash:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.trashFailed")));
    }
  }, [getChannelId, t]);

  const restoreMultipleFromTrash = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));

      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const updatedFiles = files.map((f) => {
        if (!matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes)) return f;
        const next = { ...f, trashed: false };
        delete next.trashedAt;
        return next;
      });

      toast.success(t("actions.bulk.restored", { count: fileIds.length }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "files.restored", eventPayload: { count: fileIds.length } });
    } catch (err: unknown) {
      logger.error("Failed to restore multiple from trash:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.restoreFailed")));
    }
  }, [getChannelId, t]);

  const deleteMultiplePermanently = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));
      
      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const targets = files.filter((f) =>
        matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes)
      );
      const active = files.filter(
        (f) => !matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes)
      );

      toast.success(t("actions.bulk.deleted", { count: fileIds.length }));
      await applyDeletion(channelId, active, targets, {
        eventType: "files.deleted",
        eventPayload: { count: fileIds.length },
      });
      void forgetDeletedBackupEntries(channelId, targets);

      // After the index commits, asynchronously clear cache & delete telegram messages in background
      void (async () => {
        try {
          await deleteRemoteResourcesForFiles(channelId, targets, "deleteMultiplePermanently");
        } catch (err) {
          logger.error("[deleteMultiplePermanently] Background deletion error:", err);
        }
      })();
    } catch (err: unknown) {
      logger.error("Failed to delete multiple permanently:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.deleteFailed")));
    }
  }, [getChannelId, t]);

  const archiveMultiple = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));

      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const updatedFiles = files.map((f) =>
        matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes)
          ? { ...f, archived: true, starred: false }
          : f
      );

      toast.success(t("actions.bulk.archived", { count: fileIds.length }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "files.archived", eventPayload: { count: fileIds.length } });
    } catch (err: unknown) {
      logger.error("Failed to archive multiple:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.archiveFailed")));
    }
  }, [getChannelId, t]);

  const starMultiple = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));

      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const updatedFiles = files.map((f) =>
        matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes) && !f.trashed && !f.archived
          ? { ...f, starred: true }
          : f
      );

      toast.success(t("actions.bulk.starred", { count: fileIds.length }));
      // skipRollbackOnHardError: same rationale as toggleStar — queue retries automatically.
      await applyOptimistic(channelId, updatedFiles, {
        eventType: "files.starred",
        eventPayload: { count: fileIds.length },
        skipRollbackOnHardError: true,
      });
    } catch (err: unknown) {
      logger.error("Failed to star multiple:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.starFailed")));
    }
  }, [getChannelId, t]);

  const unarchiveMultiple = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const files = useFileStore.getState().files;
      const fileIdSet = new Set(fileIds);
      const targetFiles = files.filter((f) => fileIdSet.has(f.id));

      const folderPrefixes = targetFiles
        .filter(isFolder)
        .map(getFolderFullPath);

      const updatedFiles = files.map((f) =>
        matchesBulkFilesOrSubtree(f, fileIdSet, folderPrefixes) ? { ...f, archived: false } : f
      );

      toast.success(t("actions.bulk.unarchived", { count: fileIds.length }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "files.unarchived", eventPayload: { count: fileIds.length } });
    } catch (err: unknown) {
      logger.error("Failed to unarchive multiple:", err);
      toast.error(getErrorMessage(err, t("actions.bulk.unarchiveFailed")));
    }
  }, [getChannelId, t]);

  const copyFiles = useCallback(async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const canonical = canonicalChannelId(channelId);
      const allFiles = useFileStore.getState().files;
      const selected = allFiles.filter((f) => fileIds.includes(f.id));
      if (selected.length === 0) {
        toast.info(t("actions.copy.nothingToCopy", { defaultValue: "Nothing to copy." }));
        return;
      }

      // Drop selections that are already covered by a selected folder so
      // their subtree is only copied once.
      const roots = selected.filter((item) => {
        const itemPath = isFolder(item)
          ? getFolderFullPath(item)
          : normalizeFolderPath(item.folderPath);
        return !selected.some(
          (other) =>
            other.id !== item.id &&
            isFolder(other) &&
            isSameOrDescendantPath(itemPath, getFolderFullPath(other))
        );
      });

      const working: TeleFile[] = [...allFiles];
      const created: TeleFile[] = [];
      let failures = 0;

      const cloneOneFile = async (
        source: TeleFile,
        targetFolderPath: string,
        desiredName: string
      ): Promise<TeleFile | null> => {
        if (source.channelId && canonicalChannelId(source.channelId) !== canonical) {
          logger.warn(`[copyFiles] Cannot copy cross-channel file ${source.name}`);
          failures++;
          return null;
        }
        const name = uniqueCopyFileName(working, targetFolderPath, desiredName);
        try {
          const cloned = await cloneTelegramFileMessages(
            channelId,
            source,
            targetFolderPath,
            name
          );
          const copy: TeleFile = {
            ...source,
            id: newCopyId(),
            name,
            folderPath: targetFolderPath,
            messageId: Number(cloned.message.id),
            channelId,
            uploadedAt: Date.now(),
            starred: false,
            trashed: false,
            archived: false,
          };
          delete copy.trashedAt;
          delete copy.offline;
          delete copy.thumbnailUrl;
          delete copy.lastOpenedAt;
          delete copy.versions;
          delete copy.segments;
          delete copy.hash;
          delete copy.enc;
          if (cloned.segments) copy.segments = cloned.segments;
          if (source.hash) copy.hash = source.hash;
          if (source.enc) copy.enc = { ...source.enc };
          return copy;
        } catch (err) {
          logger.warn(`[copyFiles] Clone failed for ${source.name}:`, err);
          failures++;
          return null;
        }
      };

      for (const root of roots) {
        if (!isFolder(root)) {
          const folder = normalizeFolderPath(root.folderPath);
          const copy = await cloneOneFile(root, folder, root.name);
          if (copy) {
            working.push(copy);
            created.push(copy);
          }
          continue;
        }

        const oldRootPath = getFolderFullPath(root);
        const parentPath = normalizeFolderPath(root.folderPath);
        const newRootName = uniqueCopiedFolderName(working, parentPath, root.name);
        const newRootFullPath = normalizeFolderFullPath(parentPath, newRootName);

        const rootCopy: TeleFile = {
          ...root,
          id: folderIdForPath(newRootFullPath),
          name: newRootName,
          folderPath: parentPath,
          messageId: 0,
          uploadedAt: Date.now(),
          starred: false,
          trashed: false,
          archived: false,
        };
        delete rootCopy.trashedAt;
        delete rootCopy.offline;
        delete rootCopy.versions;
        delete rootCopy.segments;
        delete rootCopy.enc;
        delete rootCopy.hash;
        working.push(rootCopy);
        created.push(rootCopy);

        const subtree = allFiles.filter((candidate) => {
          if (candidate.id === root.id || candidate.trashed) return false;
          const p = normalizeFolderPath(candidate.folderPath);
          return p === oldRootPath || p.startsWith(`${oldRootPath}/`);
        });

        // Nested folders first so their new paths exist before files land.
        for (const sub of subtree.filter(isFolder)) {
          const oldFull = getFolderFullPath(sub);
          if (!oldFull.startsWith(oldRootPath)) continue;
          const rel = oldFull.slice(oldRootPath.length);
          const newFull = `${newRootFullPath}${rel}`;
          const parentFull = newFull.slice(0, newFull.lastIndexOf("/")) || "/";
          const folderCopy: TeleFile = {
            ...sub,
            id: folderIdForPath(newFull),
            folderPath: normalizeFolderPath(parentFull),
            messageId: 0,
            uploadedAt: Date.now(),
            starred: false,
            trashed: false,
            archived: false,
          };
          delete folderCopy.trashedAt;
          delete folderCopy.offline;
          delete folderCopy.versions;
          delete folderCopy.segments;
          delete folderCopy.enc;
          delete folderCopy.hash;
          working.push(folderCopy);
          created.push(folderCopy);
        }

        for (const sub of subtree.filter((candidate) => !isFolder(candidate))) {
          const folder = normalizeFolderPath(sub.folderPath);
          const rel = folder === oldRootPath ? "" : folder.slice(oldRootPath.length);
          const newFolder = normalizeFolderPath(`${newRootFullPath}${rel}`);
          const copy = await cloneOneFile(sub, newFolder, sub.name);
          if (copy) {
            working.push(copy);
            created.push(copy);
          }
        }
      }

      if (created.length === 0) {
        toast.error(
          t("actions.copy.failed", {
            defaultValue: "Could not copy the selected item(s).",
          })
        );
        return;
      }

      await applyOptimistic(channelId, working, {
        eventType: "files.copied",
        eventPayload: { count: created.length },
      });
      if (failures > 0) {
        toast.warning(
          t("actions.copy.partial", {
            count: created.length,
            failed: failures,
            defaultValue: `Copied ${created.length} item(s); ${failures} could not be copied.`,
          })
        );
      } else {
        toast.success(
          t("actions.copy.success", {
            count: created.length,
            defaultValue: `Copied ${created.length} item(s).`,
          })
        );
      }
    } catch (err: unknown) {
      logger.error("Failed to copy items:", err);
      toast.error(
        getErrorMessage(
          err,
          t("actions.copy.failed", { defaultValue: "Could not copy the selected item(s)." })
        )
      );
    }
  }, [getChannelId, t]);

  const updateFileTags = useCallback(async (fileId: string, tags: string[]) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const seen = new Set<string>();
      const cleanTags: string[] = [];
      for (const raw of tags) {
        const tag = raw.trim().replace(/\s+/g, " ");
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        cleanTags.push(tag.slice(0, 40));
      }
      const updatedFiles = allFiles.map((f) => {
        if (f.id !== fileId) return f;
        const next = { ...f };
        if (cleanTags.length > 0) next.tags = cleanTags;
        else delete next.tags;
        return next;
      });
      await applyOptimistic(channelId, updatedFiles, {
        eventType: "file.tagsUpdated",
        eventPayload: { fileId },
      });
      toast.success(t("actions.tags.saved", { defaultValue: "Tags updated." }));
    } catch (err: unknown) {
      logger.error("Failed to update tags:", err);
      toast.error(
        getErrorMessage(err, t("actions.tags.saveFailed", { defaultValue: "Could not update tags." }))
      );
    }
  }, [getChannelId, t]);

  const updateFileColorLabel = useCallback(async (fileId: string, colorLabel?: FileColorLabel) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const updatedFiles = allFiles.map((f) => {
        if (f.id !== fileId) return f;
        const next = { ...f };
        if (colorLabel) next.colorLabel = colorLabel;
        else delete next.colorLabel;
        return next;
      });
      await applyOptimistic(channelId, updatedFiles, {
        eventType: "file.colorLabelUpdated",
        eventPayload: { fileId, colorLabel: colorLabel ?? null },
        skipRollbackOnHardError: true,
      });
      toast.success(t("actions.colorLabel.saved", { defaultValue: "Label updated." }));
    } catch (err: unknown) {
      logger.error("Failed to update color label:", err);
      toast.error(
        getErrorMessage(
          err,
          t("actions.colorLabel.saveFailed", { defaultValue: "Could not update label." })
        )
      );
    }
  }, [getChannelId, t]);

  const updateFileAppearance = useCallback(
    async (
      fileId: string,
      updates: { tags?: string[]; colorLabel?: FileColorLabel | null }
    ) => {
      try {
        const channelId = await getChannelId();
        const allFiles = useFileStore.getState().files;
        let cleanTags: string[] | undefined;
        if (updates.tags !== undefined) {
          const seen = new Set<string>();
          cleanTags = [];
          for (const raw of updates.tags) {
            const tag = raw.trim().replace(/\s+/g, " ");
            if (!tag) continue;
            const key = tag.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            cleanTags.push(tag.slice(0, 40));
          }
        }
        const updatedFiles = allFiles.map((f) => {
          if (f.id !== fileId) return f;
          const next = { ...f };
          if (cleanTags !== undefined) {
            if (cleanTags.length > 0) next.tags = cleanTags;
            else delete next.tags;
          }
          if (updates.colorLabel !== undefined) {
            if (updates.colorLabel) next.colorLabel = updates.colorLabel;
            else delete next.colorLabel;
          }
          return next;
        });
        await applyOptimistic(channelId, updatedFiles, {
          eventType: "file.appearanceUpdated",
          eventPayload: { fileId },
          skipRollbackOnHardError: true,
        });
        toast.success(t("actions.tags.saved", { defaultValue: "Labels updated." }));
      } catch (err: unknown) {
        logger.error("Failed to update file labels:", err);
        toast.error(
          getErrorMessage(
            err,
            t("actions.tags.saveFailed", { defaultValue: "Could not update labels." })
          )
        );
      }
    },
    [getChannelId, t]
  );

  const restoreFileVersion = useCallback(async (fileId: string, versionIndex: number) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const file = allFiles.find((f) => f.id === fileId);
      if (!file || !file.versions || !file.versions[versionIndex]) {
        throw new Error(t("actions.versions.notFound", { defaultValue: "Version not found." }));
      }
      const target = file.versions[versionIndex];
      const nextVersions = file.versions.filter((_, idx) => idx !== versionIndex);
      nextVersions.push(snapshotOfFile(file));

      const updated: TeleFile = {
        ...file,
        messageId: target.messageId,
        channelId: target.channelId || file.channelId,
        size: target.size,
        uploadedAt: target.uploadedAt,
        versions: nextVersions,
      };
      if (target.name) updated.name = target.name;
      if (target.mime) updated.mime = target.mime;
      delete updated.hash;
      delete updated.segments;
      delete updated.enc;
      delete updated.thumbnailUrl;
      delete updated.offline;
      delete updated.duration;
      if (target.hash) updated.hash = target.hash;
      if (target.segments) updated.segments = target.segments;
      if (target.enc) updated.enc = target.enc;

      await applyOptimistic(
        channelId,
        allFiles.map((f) => (f.id === fileId ? updated : f)),
        { eventType: "file.versionRestored", eventPayload: { fileId, versionIndex } }
      );
      toast.success(
        t("actions.versions.restored", { defaultValue: "Version restored." })
      );
    } catch (err: unknown) {
      logger.error("Failed to restore version:", err);
      toast.error(
        getErrorMessage(
          err,
          t("actions.versions.restoreFailed", { defaultValue: "Could not restore version." })
        )
      );
    }
  }, [getChannelId, t]);

  const deleteFileVersion = useCallback(async (fileId: string, versionIndex: number) => {
    try {
      const channelId = await getChannelId();
      const allFiles = useFileStore.getState().files;
      const file = allFiles.find((f) => f.id === fileId);
      if (!file || !file.versions || !file.versions[versionIndex]) {
        throw new Error(t("actions.versions.notFound", { defaultValue: "Version not found." }));
      }
      const target = file.versions[versionIndex];
      const nextVersions = file.versions.filter((_, idx) => idx !== versionIndex);
      const updated: TeleFile = { ...file };
      if (nextVersions.length > 0) updated.versions = nextVersions;
      else delete updated.versions;

      await applyOptimistic(
        channelId,
        allFiles.map((f) => (f.id === fileId ? updated : f)),
        { eventType: "file.versionDeleted", eventPayload: { fileId, versionIndex } }
      );
      toast.success(
        t("actions.versions.deleted", { defaultValue: "Version deleted." })
      );
      const messageIds = getFileMessageIds({
        messageId: target.messageId,
        segments: target.segments,
      });
      if (
        messageIds.length > 0 &&
        (!target.channelId || canonicalChannelId(target.channelId) === canonicalChannelId(channelId))
      ) {
        void Promise.allSettled(
          messageIds.map((id) => deleteTelegramMessage(channelId, id).catch(() => {}))
        );
      }
    } catch (err: unknown) {
      logger.error("Failed to delete version:", err);
      toast.error(
        getErrorMessage(
          err,
          t("actions.versions.deleteFailed", { defaultValue: "Could not delete version." })
        )
      );
    }
  }, [getChannelId, t]);

  const toggleOffline = useCallback(async (file: TeleFile) => {
    return fileActionQueue.enqueue(async () => {
      try {
        const channelId = await getChannelId();
        const allFiles = useFileStore.getState().files;
        const currentFile = allFiles.find((f) => f.id === file.id);
        const nextOffline = currentFile ? !currentFile.offline : !file.offline;

        if (nextOffline) {
          toast.info(t("actions.offline.downloading", { name: file.name }));
          await cacheFileOffline(channelId, file.messageId, file.id, undefined, {
            segments: file.segments,
            enc: file.enc,
            plainSize: file.enc?.plainSize ?? file.size,
          });
          toast.success(t("actions.offline.available", { name: file.name }));
        } else {
          await removeOfflineCache(file.id);
          toast.success(t("actions.offline.unavailable", { name: file.name }));
        }

        // Update the offline flag through the same optimistic + queue path
        // as every other action. This way a flood-wait on the index write
        // doesn't block the user, and the toggle stays consistent with the
        // visible files array.
        const updatedFiles = useFileStore
          .getState()
          .files.map((f) =>
            f.id === file.id ? { ...f, offline: nextOffline } : f
          );
        await applyOptimistic(channelId, updatedFiles, { eventType: "file.offlineToggled", eventPayload: { name: file.name, offline: nextOffline } });
      } catch (err: unknown) {
        logger.error("Failed to toggle offline availability:", err);
        toast.error(getErrorMessage(err, t("actions.offline.failed")));
      }
    });
  }, [getChannelId, t]);

  const moveMultipleFilesOrFolders = useCallback(async (fileIds: string[], targetFolderPath: string) => {
    if (fileIds.length === 0) return;
    try {
      const channelId = await getChannelId();
      const normalizedTargetPath = normalizeFolderPath(targetFolderPath);
      
      const files = useFileStore.getState().files;
      const selectedIdSet = new Set(fileIds);
      const selectedFiles = files.filter((f) => selectedIdSet.has(f.id));

      if (selectedFiles.length === 0) {
        toast.info(t("actions.move.nothingToMove"));
        return;
      }

      if (normalizedTargetPath !== "/") {
        const targetFolderExists = files.some(
          (f) => isFolder(f) && getFolderFullPath(f) === normalizedTargetPath
        );
        if (!targetFolderExists) {
          throw new Error(t("actions.move.destinationMissing"));
        }
      }

      const selectedFolders = selectedFiles.filter(isFolder);
      const selectedFolderPaths = selectedFolders.map((folder) => ({
        folder,
        fullPath: getFolderFullPath(folder),
      }));

      for (const { folder, fullPath } of selectedFolderPaths) {
        if (isSameOrDescendantPath(normalizedTargetPath, fullPath)) {
          throw new Error(t("actions.move.intoItself", { name: folder.name }));
        }
      }

      const rootSelectedIds = new Set<string>();
      for (const file of selectedFiles) {
        const filePath = isFolder(file) ? getFolderFullPath(file) : normalizeFolderPath(file.folderPath);
        const isCoveredBySelectedParent = selectedFolderPaths.some(
          ({ folder, fullPath }) => folder.id !== file.id && isSameOrDescendantPath(filePath, fullPath)
        );

        if (!isCoveredBySelectedParent) {
          rootSelectedIds.add(file.id);
        }
      }

      const movedRootFolders = selectedFolders
        .filter((folder) => rootSelectedIds.has(folder.id))
        .map((folder) => {
          const oldFullPath = getFolderFullPath(folder);
          const newFullPath = normalizedTargetPath === "/"
            ? `/${folder.name}`
            : `${normalizedTargetPath}/${folder.name}`;
          return { folder, oldFullPath, newFullPath };
        });
      
      const updatedFiles = files.map((f) => {
        // Files/folers explicitly selected: re-home them.
        if (rootSelectedIds.has(f.id)) {
          if (normalizeFolderPath(f.folderPath) === normalizedTargetPath) return f;
          return { ...f, folderPath: normalizedTargetPath };
        }

        for (const { oldFullPath, newFullPath } of movedRootFolders) {
          // Apply the path shift to EVERY folder entry sharing the old full
          // path — handles duplicates from the pre-fix bootstrap bug. Files
          // (non-folders) match by their `folderPath` field as before.
          if (isFolder(f) && fullPathForFolder(f) === oldFullPath) {
            return { ...f, folderPath: newFullPath };
          }
          const currentPath = normalizeFolderPath(f.folderPath);
          if (currentPath === oldFullPath) {
            return { ...f, folderPath: newFullPath };
          }
          if (currentPath.startsWith(`${oldFullPath}/`)) {
            return { ...f, folderPath: `${newFullPath}${currentPath.substring(oldFullPath.length)}` };
          }
        }

        return f;
      });

      const hasChanges = updatedFiles.some((file, index) => file !== files[index]);
      if (!hasChanges) {
        toast.info(t("actions.move.alreadyInFolder"));
        return;
      }

      toast.success(t("actions.move.success", { count: fileIds.length }));
      await applyOptimistic(channelId, updatedFiles, { eventType: "files.moved", eventPayload: { count: fileIds.length, target: targetFolderPath } });
    } catch (err: unknown) {
      logger.error("Failed to move items:", err);
      toast.error(getErrorMessage(err, t("actions.move.failed")));
    }
  }, [getChannelId, t]);

  return useMemo(() => ({
    isOperating,
    createFolder,
    renameFile,
    toggleStar,
    moveToTrash,
    restoreFromTrash,
    archiveFile,
    unarchiveFile,
    deletePermanently,
    emptyTrash,
    moveMultipleToTrash,
    restoreMultipleFromTrash,
    deleteMultiplePermanently,
    starMultiple,
    archiveMultiple,
    unarchiveMultiple,
    toggleOffline,
    moveMultipleFilesOrFolders,
    copyFiles,
    updateFileTags,
    updateFileColorLabel,
    updateFileAppearance,
    restoreFileVersion,
    deleteFileVersion,
  }), [
    isOperating,
    createFolder,
    renameFile,
    toggleStar,
    moveToTrash,
    restoreFromTrash,
    archiveFile,
    unarchiveFile,
    deletePermanently,
    emptyTrash,
    moveMultipleToTrash,
    restoreMultipleFromTrash,
    deleteMultiplePermanently,
    starMultiple,
    archiveMultiple,
    unarchiveMultiple,
    toggleOffline,
    moveMultipleFilesOrFolders,
    copyFiles,
    updateFileTags,
    updateFileColorLabel,
    updateFileAppearance,
    restoreFileVersion,
    deleteFileVersion,
  ]);
}

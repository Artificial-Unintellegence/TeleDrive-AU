import { logger } from "@/lib/logger";
import { getClient } from "./client";
import { canonicalChannelId } from "./peerId";
import { matchesStorageChannelTitle } from "./channelManager";
import { useFileStore } from "@/stores/fileStore";
import { TeleFile } from "../types";
import { normalizeFolderFullPath, normalizeFolderPath } from "../files/pathUtils";
import {
  CHANNEL_FILE_ID_PREFIX,
  CHANNEL_FOLDER_ID_PREFIX,
} from "./importedIds";

export { CHANNEL_FILE_ID_PREFIX, CHANNEL_FOLDER_ID_PREFIX };

/**
 * Existing Telegram channel import.
 *
 * On login we mount every channel/supergroup the signed-in account can read as
 * a top-level folder in "My Drive" (excluding TeleDrive's own storage channel).
 * Opening one of those folders fetches its message history and exposes every
 * video, photo, audio file and document as a normal TeleDrive file entry, so the
 * existing Telegram library can be browsed, streamed and downloaded without a
 * manual import step.
 *
 * Both requests go through GramJS:
 *   - `client.getDialogs()`        -> `Api.messages.GetDialogs`
 *   - `client.getMessages(peer)`   -> `Api.messages.GetHistory`
 */

/** Full folder path -> source Telegram channel id. Populated by the last sync. */
const channelFolderRegistry = new Map<string, string>();
/** In-flight per-channel history fetches, so opening + refresh share one RPC. */
const inflightHistory = new Map<string, Promise<number>>();

export interface ChannelFolderRef {
  channelId: string;
  /** Full virtual folder path, e.g. `/Movies`. */
  folderPath: string;
  title: string;
}

export function isChannelFolder(file: Pick<TeleFile, "id">): boolean {
  return typeof file?.id === "string" && file.id.startsWith(CHANNEL_FOLDER_ID_PREFIX);
}

function channelFolderId(channelId: string): string {
  return `${CHANNEL_FOLDER_ID_PREFIX}${canonicalChannelId(channelId)}`;
}

function channelFileIdPrefix(channelId: string): string {
  return `${CHANNEL_FILE_ID_PREFIX}${canonicalChannelId(channelId)}:`;
}

function sanitizeChannelTitle(title: string | undefined): string {
  const cleaned = String(title ?? "")
    .trim()
    .normalize("NFC")
    .replace(/[\\/]+/g, "∕");
  return cleaned || "Telegram Channel";
}

function firstLine(text: unknown, max = 120): string {
  const line = String(text ?? "")
    .trim()
    .split(/\r?\n/)[0]
    .trim();
  return line.length > 0 && line.length <= max ? line : "";
}

function extensionForMime(mime: string): string {
  const map: Record<string, string> = {
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
    "video/x-matroska": "mkv",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/x-wav": "wav",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "application/pdf": "pdf",
  };
  return map[mime] ?? "";
}

interface ExtractedMedia {
  name: string;
  size: number;
  mime: string;
  duration?: number;
}

function extractMedia(message: any): ExtractedMedia | null {
  if (!message?.media || message.action) return null;

  const document = message.media.document ?? message.document;
  if (document) {
    const mime: string = document.mimeType || "application/octet-stream";
    const attributes: any[] = document.attributes ?? [];
    const filenameAttr = attributes.find(
      (a: any) => a?.className === "DocumentAttributeFilename"
    );
    const videoAttr = attributes.find(
      (a: any) => a?.className === "DocumentAttributeVideo"
    );
    const audioAttr = attributes.find(
      (a: any) => a?.className === "DocumentAttributeAudio"
    );

    let name: string = filenameAttr?.fileName || "";
    if (!name) name = firstLine(audioAttr?.title);
    if (!name) name = firstLine(message.message ?? message.text);
    if (!name) {
      const ext = extensionForMime(mime);
      const base = mime.startsWith("video/")
        ? "Video"
        : mime.startsWith("audio/")
          ? "Audio"
          : mime.startsWith("image/")
            ? "Photo"
            : "Document";
      name = `${base} ${message.id}${ext ? `.${ext}` : ""}`;
    }

    return {
      name,
      size: Number(document.size) || 0,
      mime,
      duration:
        Number(videoAttr?.duration) ||
        Number(audioAttr?.duration) ||
        undefined,
    };
  }

  const photo = message.media.photo ?? message.photo;
  if (photo) {
    let size = 0;
    for (const candidate of photo.sizes ?? []) {
      const candidateSize = Number(candidate?.size) || 0;
      if (candidateSize > size) size = candidateSize;
    }
    const caption = firstLine(message.message ?? message.text);
    return {
      name: caption || `Photo ${message.id}.jpg`,
      size,
      mime: "image/jpeg",
    };
  }

  return null;
}

async function fetchChannelMessages(channelId: string, maxMessages: number): Promise<any[]> {
  const client = getClient();
  // Prefer the cached input entity: `getMessages` needs the access hash for a
  // channel id, and the dialog fetch has just populated the session cache.
  let peer: any = channelId;
  try {
    peer = await client.getInputEntity(channelId);
  } catch (err) {
    logger.warn("[channelFolders] getInputEntity failed, using raw id:", err);
  }
  const collected: any[] = [];
  let offsetId = 0;
  let previousOffset = -1;

  while (collected.length < maxMessages) {
    const batchSize = Math.min(100, maxMessages - collected.length);
    const batch = await client.getMessages(peer, {
      limit: batchSize,
      offsetId,
    });
    if (!Array.isArray(batch) || batch.length === 0) break;

    collected.push(...batch);

    const last = batch[batch.length - 1];
    const lastId = Number(last?.id);
    if (!Number.isFinite(lastId) || lastId <= 0 || lastId === previousOffset) break;
    previousOffset = lastId;
    offsetId = lastId;

    if (batch.length < batchSize) break;
  }

  return collected;
}

function messagesToFiles(
  messages: any[],
  channelId: string,
  folderPath: string
): TeleFile[] {
  const canonical = canonicalChannelId(channelId);
  const files: TeleFile[] = [];

  for (const message of messages) {
    if (!message?.id) continue;
    const caption = String(message.message ?? message.text ?? "").trim();
    // Never re-import TeleDrive's own metadata or upload markers.
    if (caption.includes("teledrive_index") || caption.startsWith("teledrive_file:")) {
      continue;
    }

    const media = extractMedia(message);
    if (!media) continue;

    files.push({
      id: `${channelFileIdPrefix(canonical)}${Number(message.id)}`,
      name: media.name,
      size: media.size,
      mime: media.mime,
      folderPath,
      messageId: Number(message.id),
      channelId: canonical,
      uploadedAt: (Number(message.date) || 0) * 1000,
      starred: false,
      trashed: false,
      archived: false,
      ...(media.duration ? { duration: media.duration } : {}),
    });
  }

  return files;
}

/**
 * Fetches a channel's history and merges its media into the virtual folder.
 * Existing entries keep their local flags (starred/trashed/offline/lastOpenedAt).
 * Returns the number of media files now in the folder.
 */
export async function syncChannelFolderMessages(
  channelId: string,
  folderPath: string,
  maxMessages = 1000
): Promise<number> {
  const canonical = canonicalChannelId(channelId);
  const normPath = normalizeFolderPath(folderPath);
  const inflightKey = `${canonical}::${normPath}`;
  const existingFetch = inflightHistory.get(inflightKey);
  if (existingFetch) return existingFetch;

  const task = (async () => {
    try {
      const messages = await fetchChannelMessages(canonical, maxMessages);
      const fetched = messagesToFiles(messages, canonical, normPath);
      const prefix = channelFileIdPrefix(canonical);

      const current = useFileStore.getState().files;
      const previousById = new Map<string, TeleFile>();
      for (const file of current) {
        if (file.id.startsWith(prefix)) previousById.set(file.id, file);
      }

      const merged = fetched.map((file) => {
        const previous = previousById.get(file.id);
        if (!previous) return file;
        return {
          ...file,
          starred: previous.starred,
          trashed: previous.trashed,
          archived: previous.archived,
          offline: previous.offline,
          lastOpenedAt: previous.lastOpenedAt,
        };
      });

      const others = current.filter((file) => !file.id.startsWith(prefix));
      useFileStore.getState().setFiles([...others, ...merged]);
      logger.log(
        `[channelFolders] Synced ${merged.length} media item(s) from ${canonical} into ${normPath}`
      );
      return merged.length;
    } catch (err) {
      logger.warn(`[channelFolders] Failed to sync ${canonical} (${normPath}):`, err);
      throw err;
    } finally {
      inflightHistory.delete(inflightKey);
    }
  })();

  inflightHistory.set(inflightKey, task);
  return task;
}

/**
 * Lists the account's channels/supergroups and mounts each one as a top-level
 * folder in My Drive. TeleDrive's own storage channel is excluded.
 * Returns the mounted channel folders.
 */
export async function syncTelegramChannelFolders(
  storageChannelId: string
): Promise<TeleFile[]> {
  const client = getClient();
  const storageCanonical = canonicalChannelId(storageChannelId || "");
  const mounted: TeleFile[] = [];
  const seenIds = new Set<string>();
  let anyFetchSucceeded = false;

  for (const folder of [0, 1]) {
    let dialogs: any[] = [];
    try {
      // GramJS `getDialogs` invokes `Api.messages.GetDialogs` and resolves the
      // entity for every dialog. folder 0 = main list, 1 = archive.
      dialogs = await client.getDialogs({ limit: 200, folder });
      anyFetchSucceeded = true;
    } catch (err) {
      logger.warn(`[channelFolders] getDialogs(folder=${folder}) failed:`, err);
      continue;
    }

    for (const dialog of dialogs ?? []) {
      const entity: any = (dialog as any)?.entity;
      // Channels and supergroups are `Channel` entities. Basic groups are
      // `Chat` and are intentionally skipped.
      if (entity?.className !== "Channel") continue;
      if (!dialog?.id) continue;

      const entityId = canonicalChannelId(String(dialog.id));
      if (!entityId || seenIds.has(entityId)) continue;
      seenIds.add(entityId);

      const title: string = dialog.title || entity.title || "Telegram Channel";
      if (entityId === storageCanonical) continue;
      if (matchesStorageChannelTitle(title)) continue;

      const folderName = sanitizeChannelTitle(title);
      const fullPath = normalizeFolderFullPath("/", folderName);
      channelFolderRegistry.set(fullPath, entityId);

      mounted.push({
        id: channelFolderId(entityId),
        name: folderName,
        size: 0,
        mime: "inode/directory",
        folderPath: "/",
        messageId: 0,
        channelId: entityId,
        uploadedAt: Date.now(),
        starred: false,
        trashed: false,
        archived: false,
      });
    }
  }

  // A transient Telegram failure must not erase previously mounted folders.
  if (!anyFetchSucceeded) {
    logger.warn("[channelFolders] Dialog fetch failed; keeping existing mounts");
    return [];
  }

  // Replace previous channel-folder mounts, preserving every normal entry.
  const current = useFileStore.getState().files;
  const nonChannelFolders = current.filter((file) => !isChannelFolder(file));
  useFileStore.getState().setFiles([...nonChannelFolders, ...mounted]);

  channelFolderRegistry.clear();
  for (const folder of mounted) {
    channelFolderRegistry.set(
      normalizeFolderFullPath(folder.folderPath, folder.name),
      folder.channelId
    );
  }

  logger.log(`[channelFolders] Mounted ${mounted.length} Telegram channel folder(s)`);
  return mounted;
}

/**
 * Finds the channel behind a virtual folder path using the in-memory mounts
 * first, then the last sync registry (covers a folder collapsed by a same-name
 * user folder in the render dedupe pass).
 */
export function resolveChannelFolder(
  folderPath: string,
  files: TeleFile[] = useFileStore.getState().files
): ChannelFolderRef | null {
  const norm = normalizeFolderPath(folderPath);
  if (norm === "/") return null;

  for (const file of files) {
    if (!isChannelFolder(file)) continue;
    const fullPath = normalizeFolderFullPath(file.folderPath, file.name);
    if (fullPath === norm) {
      return { channelId: canonicalChannelId(file.channelId), folderPath: norm, title: file.name };
    }
  }

  const channelId = channelFolderRegistry.get(norm);
  if (channelId) {
    return {
      channelId,
      folderPath: norm,
      title: norm.split("/").filter(Boolean).pop() ?? "Telegram Channel",
    };
  }

  return null;
}

/** Clears session-only registry state (used after logout). */
export function resetChannelFolderRegistry(): void {
  channelFolderRegistry.clear();
  inflightHistory.clear();
}

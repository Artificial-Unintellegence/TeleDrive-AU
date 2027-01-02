import { logger } from "@/lib/logger";
import { useFileStore } from "../../stores/fileStore";
import { useAuthStore } from "../../stores/authStore";
import { useUIStore } from "../../stores/uiStore";
import { channelIdKey, getSecret, VAULT_KEY_CHANNEL_ID } from "../secure/vault";
import { enqueueSave } from "../storage/indexQueue";
import { isIndexReady } from "../telegram/indexReadiness";
import { canonicalChannelId, clearDeletedMessages, recordDeletedMessages } from "../storage/tombstones";
import { deleteTelegramMessage } from "../storage/metadataStore";
import { getFileMessageIds } from "./segmentHelpers";
import { removeOfflineCache } from "../storage/offlineStorage";

const DAY_MS = 24 * 60 * 60 * 1000;

async function resolveActiveChannelId(): Promise<string | null> {
  const { phoneNumber } = useAuthStore.getState();
  let channelId: string | null = null;
  if (phoneNumber) {
    channelId = await getSecret(channelIdKey(phoneNumber)).catch(() => null);
  }
  if (!channelId) {
    channelId = await getSecret(VAULT_KEY_CHANNEL_ID).catch(() => null);
  }
  return channelId ?? null;
}

/**
 * Permanently deletes items that have been sitting in Trash longer than the
 * user's configured retention window. Safe to call periodically: it no-ops
 * until the drive index is ready and authenticated.
 */
export async function purgeExpiredTrash(now = Date.now()): Promise<number> {
  const retentionDays = useUIStore.getState().trashAutoPurgeDays;
  if (!retentionDays || retentionDays <= 0) return 0;
  if (!useAuthStore.getState().isAuthenticated) return 0;
  if (!isIndexReady() || !useFileStore.getState().bootstrapComplete) return 0;

  const channelId = await resolveActiveChannelId();
  if (!channelId) return 0;

  const cutoff = now - retentionDays * DAY_MS;
  const files = useFileStore.getState().files;
  const expired = files.filter(
    (file) =>
      file.trashed &&
      typeof file.trashedAt === "number" &&
      file.trashedAt > 0 &&
      file.trashedAt <= cutoff
  );
  if (expired.length === 0) return 0;

  const expiredIds = new Set(expired.map((file) => file.id));
  const remaining = files.filter((file) => !expiredIds.has(file.id));

  const canonical = canonicalChannelId(channelId);
  const messageIds = Array.from(
    new Set(
      expired
        .filter((file) => !file.channelId || canonicalChannelId(file.channelId) === canonical)
        .flatMap((file) => {
          const versionIds = (file.versions ?? []).flatMap((version) =>
            getFileMessageIds({
              messageId: version.messageId,
              segments: version.segments,
            })
          );
          return [...getFileMessageIds(file), ...versionIds];
        })
    )
  );

  recordDeletedMessages(channelId, messageIds);
  try {
    useFileStore.getState().setFiles(remaining);
    await enqueueSave(channelId, remaining);
  } catch (err) {
    useFileStore.getState().setFiles(files);
    const stillPresent = new Set(
      files.flatMap((file) => getFileMessageIds(file))
    );
    clearDeletedMessages(
      channelId,
      messageIds.filter((id) => stillPresent.has(id))
    );
    throw err;
  }

  // Best-effort remote cleanup after metadata commit.
  void Promise.allSettled([
    ...expired.map((file) => removeOfflineCache(file.id)),
    ...messageIds.map((messageId) =>
      deleteTelegramMessage(channelId, messageId).catch((err) => {
        logger.warn(
          `[trashPurge] Could not delete message ${messageId}:`,
          err?.message || err
        );
      })
    ),
  ]);

  return expired.length;
}

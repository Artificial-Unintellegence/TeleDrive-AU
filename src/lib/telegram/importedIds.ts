/**
 * Ids of entries imported from the user's existing Telegram channels.
 *
 * These live only in the in-memory file store: they are re-fetched from their
 * source channel when a channel folder is opened or refreshed. They must never
 * be written into TeleDrive's own index channel, otherwise a star/rename would
 * persist message ids that belong to a different chat.
 */
export const CHANNEL_FOLDER_ID_PREFIX = "tgchan:";
export const CHANNEL_FILE_ID_PREFIX = "tgchanfile:";

export function isImportedChannelEntryId(id: unknown): boolean {
  if (typeof id !== "string") return false;
  return (
    id.startsWith(CHANNEL_FOLDER_ID_PREFIX) ||
    id.startsWith(CHANNEL_FILE_ID_PREFIX)
  );
}

export function withoutImportedChannelEntries<T extends { id: string }>(
  files: T[]
): T[] {
  // Fast path: most saves never contain imported entries.
  for (let i = 0; i < files.length; i++) {
    if (isImportedChannelEntryId(files[i].id)) {
      return files.filter((file) => !isImportedChannelEntryId(file.id));
    }
  }
  return files;
}

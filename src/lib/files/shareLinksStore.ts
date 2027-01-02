import type { FileShareLink } from "../types";

const STORAGE_KEY = "teledrive_share_links_v1";

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function readShareLinks(): FileShareLink[] {
  if (!storageAvailable()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is FileShareLink =>
        entry &&
        typeof entry === "object" &&
        typeof entry.id === "string" &&
        typeof entry.url === "string" &&
        typeof entry.fileId === "string"
    );
  } catch {
    return [];
  }
}

export function writeShareLinks(links: FileShareLink[]): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(links));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("teledrive-share-links-changed"));
    }
  } catch {
    // best effort
  }
}

export function addShareLink(link: FileShareLink): void {
  const existing = readShareLinks().filter((entry) => entry.id !== link.id);
  writeShareLinks([...existing, link]);
}

export function removeShareLinkRecord(linkId: string): void {
  writeShareLinks(readShareLinks().filter((entry) => entry.id !== linkId));
}

export function listShareLinksForFile(fileId: string): FileShareLink[] {
  return readShareLinks()
    .filter((entry) => entry.fileId === fileId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function isShareLinkExpired(
  link: Pick<FileShareLink, "expiresAt">,
  now = Date.now()
): boolean {
  return typeof link.expiresAt === "number" && link.expiresAt > 0 && link.expiresAt <= now;
}

/**
 * Revoke a link on Telegram (all forwarded messages) and remove its local record.
 * Local record is removed even if server deletion fails so the UI doesn't keep
 * a stale link around.
 */
export async function revokeShareLink(linkId: string): Promise<void> {
  const links = readShareLinks();
  const link = links.find((entry) => entry.id === linkId);
  if (!link) return;
  try {
    const { revokePublicShareLink } = await import("../telegram/publicShare");
    await revokePublicShareLink(
      link.outboxChannelId,
      link.outboxMessageId,
      link.outboxMessageIds
    );
  } finally {
    removeShareLinkRecord(linkId);
  }
}

/** Auto-revoke every local link whose expiry has passed. */
export async function revokeExpiredShareLinks(now = Date.now()): Promise<number> {
  const links = readShareLinks();
  const expired = links.filter((link) => isShareLinkExpired(link, now));
  if (expired.length === 0) return 0;
  let revoked = 0;
  for (const link of expired) {
    try {
      await revokeShareLink(link.id);
      revoked++;
    } catch {
      // remove record even if remote delete failed; nothing else we can do
      removeShareLinkRecord(link.id);
    }
  }
  return revoked;
}

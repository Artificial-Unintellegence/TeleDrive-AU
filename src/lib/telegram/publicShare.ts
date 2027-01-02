import { Api, utils } from "telegram";
import { getClient } from "./client";
import { canonicalChannelId } from "./peerId";
import { getSecret, saveSecret } from "../secure/vault";
import type { FileShareLink, TeleFile } from "../types";
import { getFileMessageIds } from "../files/segmentHelpers";
import { normalizeFolderFullPath } from "../utils";
import { useFileStore } from "../../stores/fileStore";
import { addShareLink } from "../files/shareLinksStore";

const OUTBOX_ID_KEY = "teledrive_public_outbox_id";
const OUTBOX_USER_KEY = "teledrive_public_outbox_user";

export interface PublicShareOptions {
  /** Absolute expiry timestamp in ms. */
  expiresAt?: number;
  /** Optional access code (stored & shown, not enforced by Telegram). */
  password?: string;
  note?: string;
}

export interface PublicShareResult {
  url: string;
  outboxChannelId: string;
  outboxMessageId: number;
  /** All forwarded message ids (multi-part files / folders). */
  outboxMessageIds: number[];
  username: string;
  link: FileShareLink;
}

interface ShareMessageRef {
  channelId: string;
  messageId: number;
}

interface GatherResult {
  items: ShareMessageRef[];
  kind: "file" | "folder";
  itemCount: number;
  hasEncryption: boolean;
}

function isDirectoryEntry(file: TeleFile): boolean {
  return file.mime === "inode/directory" || file.mime === "application/x-directory";
}

function gatherShareItems(file: TeleFile): GatherResult {
  if (isDirectoryEntry(file)) {
    const fullPath = normalizeFolderFullPath(file.folderPath, file.name);
    const prefix = `${fullPath}/`;
    const allFiles = useFileStore.getState().files;
    const descendants = allFiles.filter((candidate) => {
      if (candidate.trashed || candidate.id === file.id || isDirectoryEntry(candidate)) {
        return false;
      }
      const folder = candidate.folderPath || "/";
      return folder === fullPath || folder.startsWith(prefix);
    });
    const items: ShareMessageRef[] = [];
    let itemCount = 0;
    let hasEncryption = false;
    for (const child of descendants) {
      if (child.enc) hasEncryption = true;
      const ids = getFileMessageIds(child);
      if (ids.length === 0) continue;
      itemCount++;
      for (const messageId of ids) {
        items.push({
          channelId: child.channelId || file.channelId,
          messageId,
        });
      }
    }
    return { items, kind: "folder", itemCount, hasEncryption };
  }

  const ids = getFileMessageIds(file);
  const items = ids.map((messageId) => ({
    channelId: file.channelId,
    messageId,
  }));
  return {
    items,
    kind: "file",
    itemCount: items.length > 0 ? 1 : 0,
    hasEncryption: Boolean(file.enc),
  };
}

async function ensurePublicOutbox(): Promise<{
  id: string;
  username: string;
}> {
  const client = getClient();
  const savedId = await getSecret(OUTBOX_ID_KEY);
  const savedUser = await getSecret(OUTBOX_USER_KEY);
  if (savedId && savedUser) {
    try {
      const peer = await client.getEntity(canonicalChannelId(savedId));
      const uname = (peer as any)?.username || savedUser;
      if (uname) return { id: canonicalChannelId(savedId), username: uname };
    } catch {}
  }
  const res = await client.invoke(
    new Api.channels.CreateChannel({
      title: "TeleDrive Public Share",
      about: "Public file links shared via TeleDrive.",
      broadcast: true,
    })
  );
  const ch = (res as any).chats?.[0];
  if (!ch) throw new Error("Could not create public share channel");
  const id = canonicalChannelId(utils.getPeerId(ch));
  const inputCh = await client.getInputEntity(id);
  for (let i = 0; i < 5; i++) {
    const rand = Math.random().toString(36).slice(2, 10);
    const uname = `tdshare_${rand}`;
    try {
      await client.invoke(
        new Api.channels.UpdateUsername({
          channel: inputCh as any,
          username: uname,
        })
      );
      await saveSecret(OUTBOX_ID_KEY, id);
      await saveSecret(OUTBOX_USER_KEY, uname);
      return { id, username: uname };
    } catch (e: any) {
      if (!String(e?.message || "").includes("USERNAME_OCCUPIED")) throw e;
    }
  }
  throw new Error("Could not assign public share username");
}

function extractForwardedMessageId(result: any): number {
  let messageId = 0;
  const visit = (entries: any[]) => {
    for (const entry of entries) {
      if (!entry) continue;
      if (entry?.message?.id) messageId = Number(entry.message.id);
      else if (typeof entry?.id === "number") messageId = entry.id;
      if (Array.isArray(entry?.updates)) visit(entry.updates);
    }
  };
  if (Array.isArray(result?.updates)) visit(result.updates);
  if (!messageId && typeof result?.id === "number") messageId = result.id;
  if (!messageId && result?.message?.id) messageId = Number(result.message.id);
  return messageId;
}

async function forwardMessageToOutbox(
  outboxId: string,
  ref: ShareMessageRef
): Promise<number> {
  const client = getClient();
  const fromPeer = await client.getInputEntity(canonicalChannelId(ref.channelId));
  const toPeer = await client.getInputEntity(outboxId);
  let fwd: any = null;
  try {
    fwd = await client.invoke(
      new Api.messages.ForwardMessages({
        fromPeer,
        id: [ref.messageId],
        randomId: [BigInt(Math.floor(Math.random() * 1e15)) as any],
        toPeer,
        dropAuthor: true,
      })
    );
  } catch (e: any) {
    if (!String(e?.message || "").includes("ID 0")) throw e;
  }
  let msgId = extractForwardedMessageId(fwd);
  if (!msgId) {
    const recent = await client.getMessages(outboxId, { limit: 1 });
    msgId = recent?.[0]?.id || 0;
  }
  if (!msgId) throw new Error("Failed to resolve shared message ID");
  return msgId;
}

export async function createPublicShareLink(
  file: TeleFile,
  options: PublicShareOptions = {}
): Promise<PublicShareResult> {
  if (file.size < 0) {
    throw new Error("Invalid file size for sharing.");
  }
  const gathered = gatherShareItems(file);
  if (gathered.items.length === 0) {
    if (gathered.kind === "folder") {
      throw new Error("This folder has no files to share yet.");
    }
    throw new Error("This file has no live Telegram message to share.");
  }
  const outbox = await ensurePublicOutbox();
  const forwardedIds: number[] = [];
  for (const item of gathered.items) {
    const msgId = await forwardMessageToOutbox(outbox.id, item);
    forwardedIds.push(msgId);
  }
  const primaryId = forwardedIds[0];
  const createdAt = Date.now();
  const url = `https://t.me/${outbox.username}/${primaryId}`;
  const link: FileShareLink = {
    id: `${file.id}_${createdAt}_${Math.random().toString(36).slice(2, 8)}`,
    fileId: file.id,
    fileName: file.name,
    kind: gathered.kind,
    url,
    outboxChannelId: outbox.id,
    outboxMessageId: primaryId,
    outboxMessageIds: forwardedIds,
    username: outbox.username,
    createdAt,
    ...(options.expiresAt ? { expiresAt: options.expiresAt } : {}),
    ...(options.password ? { password: options.password } : {}),
    ...(options.note ? { note: options.note } : {}),
    ...(gathered.kind === "folder" ? { itemCount: gathered.itemCount } : {}),
    ...(gathered.hasEncryption ? { hasEncryption: true } : {}),
  };
  addShareLink(link);
  return {
    url,
    outboxChannelId: outbox.id,
    outboxMessageId: primaryId,
    outboxMessageIds: forwardedIds,
    username: outbox.username,
    link,
  };
}

export async function revokePublicShareLink(
  outboxChannelId: string,
  outboxMessageId: number,
  outboxMessageIds?: number[]
): Promise<void> {
  const ids = Array.from(
    new Set(
      [outboxMessageId, ...(outboxMessageIds ?? [])].filter(
        (id): id is number => typeof id === "number" && id > 0
      )
    )
  );
  if (ids.length === 0) return;
  const client = getClient();
  const channel = await client.getInputEntity(
    canonicalChannelId(outboxChannelId)
  );
  await client.invoke(
    new Api.channels.DeleteMessages({
      channel: channel as any,
      id: ids,
    })
  );
}

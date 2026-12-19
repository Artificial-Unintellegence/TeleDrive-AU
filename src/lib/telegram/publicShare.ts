import { Api, utils } from "telegram";
import { getClient } from "./client";
import { canonicalChannelId } from "./peerId";
import { getSecret, saveSecret } from "../secure/vault";
import { TeleFile } from "../types";

const OUTBOX_ID_KEY = "teledrive_public_outbox_id";
const OUTBOX_USER_KEY = "teledrive_public_outbox_user";

export interface PublicShareResult {
  url: string;
  outboxChannelId: string;
  outboxMessageId: number;
  username: string;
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
export async function createPublicShareLink(
  file: TeleFile
): Promise<PublicShareResult> {
  if (file.enc) {
    throw new Error("Encrypted files cannot be shared via public link.");
  }
  if (file.segments && file.segments.length > 1) {
    throw new Error("Multi-part split files cannot be shared publicly.");
  }
  const client = getClient();
  const outbox = await ensurePublicOutbox();
  const fromPeer = await client.getInputEntity(
    canonicalChannelId(file.channelId)
  );
  const toPeer = await client.getInputEntity(outbox.id);
  let fwd: any = null;
  try {
    fwd = await client.invoke(
      new Api.messages.ForwardMessages({
        fromPeer,
        id: [file.messageId],
        randomId: [BigInt(Math.floor(Math.random() * 1e15)) as any],
        toPeer,
        dropAuthor: true,
      })
    );
  } catch (e: any) {
    if (!String(e?.message || "").includes("ID 0")) throw e;
  }
  const updates = fwd?.updates || [];
  let msgId = 0;
  for (const u of updates) {
    if (u?.id && typeof u.id === "number") msgId = u.id;
    if (u?.message?.id) msgId = u.message.id;
  }
  if (!msgId) {
    const recent = await client.getMessages(outbox.id, { limit: 1 });
    msgId = recent?.[0]?.id || 0;
  }
  if (!msgId) throw new Error("Failed to resolve shared message ID");
  return {
    url: `https://t.me/${outbox.username}/${msgId}`,
    outboxChannelId: outbox.id,
    outboxMessageId: msgId,
    username: outbox.username,
  };
}

export async function revokePublicShareLink(
  outboxChannelId: string,
  outboxMessageId: number
): Promise<void> {
  const client = getClient();
  const channel = await client.getInputEntity(
    canonicalChannelId(outboxChannelId)
  );
  await client.invoke(
    new Api.channels.DeleteMessages({
      channel: channel as any,
      id: [outboxMessageId],
    })
  );
}

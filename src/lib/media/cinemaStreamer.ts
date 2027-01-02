import { TeleFile } from "@/lib/types";
import { downloadFileToBuffer } from "@/lib/telegram/downloader";
import { getFileMessageIds } from "@/lib/files/segmentHelpers";

export function srtToWebVtt(srt: string): string {
  const norm = srt.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (norm.startsWith("WEBVTT")) return norm;
  return "WEBVTT\n\n" + norm.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2") + "\n";
}

export async function loadSubtitleTrackUrl(sub: TeleFile): Promise<string | null> {
  if (!sub.channelId || !sub.messageId) return null;
  const buf = await downloadFileToBuffer(sub.channelId, sub.messageId, undefined, undefined, {
    segments: sub.segments, enc: sub.enc, plainSize: sub.size,
  });
  const vtt = srtToWebVtt(new TextDecoder("utf-8").decode(buf));
  return URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
}

export async function createCinemaPlayableUrl(
  file: TeleFile,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (!file.channelId || !file.messageId) throw new Error("Missing Telegram stream reference");
  const msgId = getFileMessageIds(file)[0] || file.messageId;
  const mime = file.mime?.startsWith("video/") ? file.mime : "video/mp4";
  onProgress?.(5, "Connecting 512 KiB TeleFlix stream...");
  const full = await downloadFileToBuffer(
    file.channelId,
    msgId,
    (pct) => onProgress?.(pct, `Buffering TeleFlix (${pct}%)...`),
    signal,
    { segments: file.segments, enc: file.enc, plainSize: file.size }
  );
  return URL.createObjectURL(new Blob([new Uint8Array(full)], { type: mime }));
}

import { useFileStore } from "@/stores/fileStore";
import { useTransferStore } from "@/stores/transferStore";
import { Button } from "@/components/ui/button";
import { ArrowUpDown, Upload, Download, CheckCircle2, XCircle, Pause, Play, X, RefreshCw, Radio } from "lucide-react";
import { retryUploadItem } from "@/lib/upload/uploadManager";
import { pauseDownload, resumeDownload, cancelDownload, downloadFileFromTelegram } from "@/lib/telegram/downloader";

function fmtBytes(b: number): string {
  if (!b || b <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), u.length - 1);
  return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

function EqualizerBars({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
      <span className={`w-1 rounded-full bg-sky-500 transition-all ${active ? "h-2.5 animate-pulse" : "h-1 opacity-40"}`} />
      <span className={`w-1 rounded-full bg-[#0b57d0] dark:bg-[#a8c7fa] transition-all ${active ? "h-3.5 animate-pulse [animation-delay:150ms]" : "h-1.5 opacity-40"}`} />
      <span className={`w-1 rounded-full bg-sky-400 transition-all ${active ? "h-2 animate-pulse [animation-delay:300ms]" : "h-1 opacity-40"}`} />
      <span className={`w-1 rounded-full bg-[#0b57d0] dark:bg-[#a8c7fa] transition-all ${active ? "h-3 animate-pulse [animation-delay:450ms]" : "h-1.5 opacity-40"}`} />
    </span>
  );
}

export default function TransfersPage() {
  const uploadQueue = useFileStore((s) => s.uploadQueue);
  const removeFromQueue = useFileStore((s) => s.removeFromQueue);
  const clearQueue = useFileStore((s) => s.clearQueue);
  const downloads = useTransferStore((s) => s.downloads);
  const removeDownload = useTransferStore((s) => s.removeDownload);
  const clearFinishedDownloads = useTransferStore((s) => s.clearFinishedDownloads);

  const activeUp = uploadQueue.filter((i) => i.status === "uploading" || i.status === "pending");
  const activeDown = downloads.filter((i) => i.status === "downloading" || i.status === "paused" || i.status === "saving");
  const totalActive = activeUp.length + activeDown.length;
  const totalSpeed = [
    ...uploadQueue.filter((i) => i.status === "uploading").map((i) => i.speed || 0),
    ...downloads.filter((i) => i.status === "downloading").map((i) => i.speed || 0),
  ].reduce((a, b) => a + b, 0);
  const isConnecting = totalActive > 0 && totalSpeed === 0;

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 select-none">
      <div className="p-4 sm:p-5 rounded-3xl border border-sky-200/70 dark:border-sky-500/20 bg-gradient-to-r from-sky-50/90 via-white to-indigo-50/70 dark:from-[#0e1522] dark:via-[#0c0d0f] dark:to-[#101624] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="relative h-12 w-12 rounded-2xl bg-[#0b57d0]/10 dark:bg-sky-500/15 text-[#0b57d0] dark:text-sky-400 flex items-center justify-center shrink-0">
            {totalActive > 0 && <span className="absolute inset-0 rounded-2xl border-2 border-sky-400/50 animate-ping" />}
            <ArrowUpDown className={`h-5 w-5 ${totalActive > 0 ? "animate-bounce" : ""}`} />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-[#1f1f1f] dark:text-[#e3e3e3]">Transfers</h1>
              <EqualizerBars active={totalActive > 0} />
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/10 text-[#0b57d0] dark:text-sky-300">
                {totalActive} active
              </span>
            </div>
            <p className="text-xs font-mono text-[#0b57d0] dark:text-sky-400 flex items-center gap-1.5">
              <Radio className={`h-3.5 w-3.5 ${totalActive > 0 ? "animate-pulse" : "opacity-50"}`} />
              {isConnecting ? "Connecting DC... · 512 KiB MTProto" : `${fmtBytes(totalSpeed)}/s · 512 KiB MTProto`}
            </p>
          </div>
        </div>
        {(uploadQueue.length > 0 || downloads.length > 0) && (
          <Button variant="outline" size="sm" onClick={() => { clearQueue(); clearFinishedDownloads(); }} className="rounded-full text-xs h-8.5 px-4 cursor-pointer self-start sm:self-auto">
            Clear Completed
          </Button>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Uploads ({uploadQueue.length})</h2>
        {uploadQueue.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] text-xs text-[#747775]">No active or queued uploads.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] overflow-hidden">
            {uploadQueue.map((item) => {
              const exactPct = item.size > 0 && item.uploadedBytes !== undefined ? Math.min(99.9, (item.uploadedBytes / item.size) * 100) : (item.progress || 0);
              const doneBytes = item.uploadedBytes ?? Math.round((exactPct / 100) * (item.size || 0));
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${item.status === "uploading" ? "bg-sky-500/15 text-sky-500 animate-pulse" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"}`}>
                        <Upload className={`h-4 w-4 ${item.status === "uploading" ? "animate-bounce" : ""}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{item.name}</p>
                        <p className="text-[11px] font-mono text-[#747775] dark:text-[#8e918f]">
                          {fmtBytes(doneBytes)} / {fmtBytes(item.size || 0)}
                          {item.status === "uploading" && ` · ${(item.speed || 0) > 0 ? `${fmtBytes(item.speed || 0)}/s` : "Connecting DC..."} · 512 KiB MTProto`}
                          {item.status === "error" && item.error ? ` · ${item.error}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      {item.status === "uploading" && <span className="font-mono font-bold text-[#0b57d0] dark:text-sky-400">{exactPct > 0 && exactPct < 10 ? `${exactPct.toFixed(1)}%` : `${Math.round(exactPct)}%`}</span>}
                      {item.status === "pending" && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06]">Queued</span>}
                      {item.status === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                      {item.status === "error" && (
                        <>
                          <XCircle className="h-4 w-4 text-red-500" />
                          <button type="button" onClick={() => retryUploadItem(item.id)} className="p-1 text-sky-500 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" /></button>
                        </>
                      )}
                      {item.status !== "uploading" && (
                        <button type="button" onClick={() => removeFromQueue(item.id)} className="p-1 text-[#747775] cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </div>
                  {(item.status === "uploading" || item.status === "pending") && (
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#0b57d0] via-sky-400 to-[#0b57d0] transition-all duration-300 animate-pulse" style={{ width: `${Math.max(item.status === "uploading" ? 4 : 0, exactPct)}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Downloads ({downloads.length})</h2>
        {downloads.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] text-xs text-[#747775]">No active or recent downloads.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] overflow-hidden">
            {downloads.map((d) => (
              <div key={d.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${d.status === "downloading" ? "bg-emerald-500/15 text-emerald-500 animate-pulse" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"}`}>
                      <Download className={`h-4 w-4 ${d.status === "downloading" ? "animate-bounce" : ""}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{d.name}</p>
                      <p className="text-[11px] font-mono text-[#747775] dark:text-[#8e918f]">
                        {d.size ? `${fmtBytes(Math.round(((d.progress || 0) / 100) * d.size))} / ${fmtBytes(d.size)} · ` : ""}{fmtBytes(d.speed || 0)}/s
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {(d.status === "downloading" || d.status === "paused") && (
                      <>
                        <span className="font-mono font-bold text-emerald-500">{d.progress}%</span>
                        <button type="button" onClick={() => (d.status === "paused" ? resumeDownload(d.id) : pauseDownload(d.id))} className="p-1 text-sky-500 cursor-pointer">
                          {d.status === "paused" ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                        </button>
                        <button type="button" onClick={() => cancelDownload(d.id)} className="p-1 text-[#747775] cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                      </>
                    )}
                    {d.status === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                    {d.status === "error" && (
                      <button type="button" onClick={() => { removeDownload(d.id); void downloadFileFromTelegram(d.channelId, d.messageId, d.name); }} className="p-1 text-sky-500 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" /></button>
                    )}
                  </div>
                </div>
                {(d.status === "downloading" || d.status === "paused" || d.status === "saving") && (
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 transition-all duration-300 animate-pulse" style={{ width: `${Math.max(4, d.progress || 0)}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

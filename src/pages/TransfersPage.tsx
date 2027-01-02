import { useEffect, useState } from "react";
import { useFileStore } from "@/stores/fileStore";
import { useTransferStore } from "@/stores/transferStore";
import { Button } from "@/components/ui/button";
import { ArrowUpDown, Upload, Download, CheckCircle2, XCircle, Pause, Play, X, RefreshCw, Radio, Clock } from "lucide-react";
import { retryUploadItem, pauseUploadItem, resumeUploadItem, cancelUploadItem, resolveUploadConflict } from "@/lib/upload/uploadManager";
import { pauseDownload, resumeDownload, cancelDownload, downloadFileFromTelegram } from "@/lib/telegram/downloader";

function fmtBytes(b: number): string {
  if (!b || b <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), u.length - 1);
  return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

function fmtDuration(sec?: number): string {
  if (sec === undefined || !Number.isFinite(sec) || sec < 0) return "";
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `${h}h ${remM}m`;
}

function SpeedSparkline({ samples }: { samples: number[] }) {
  if (samples.length < 2) return null;
  const max = Math.max(...samples, 1);
  const pts = samples.map((v, idx) => {
    const x = (idx / (samples.length - 1)) * 120;
    const y = 26 - (v / max) * 22;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 120 28" className="w-28 h-7 shrink-0 overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#0b57d0] dark:text-sky-400" points={pts} />
    </svg>
  );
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
  const failedUp = uploadQueue.filter((i) => i.status === "error");
  const totalActive = activeUp.length + activeDown.length;
  const totalSpeed = [
    ...uploadQueue.filter((i) => i.status === "uploading").map((i) => i.speed || 0),
    ...downloads.filter((i) => i.status === "downloading").map((i) => i.speed || 0),
  ].reduce((a, b) => a + b, 0);

  const remainingBytes = [
    ...activeUp.map((i) => Math.max(0, (i.size || 0) - (i.uploadedBytes ?? Math.round(((i.progress || 0) / 100) * (i.size || 0))))),
    ...activeDown.map((d) => Math.max(0, (d.size || 0) - (d.receivedBytes || 0))),
  ].reduce((a, b) => a + b, 0);
  const overallEta = totalSpeed > 0 && remainingBytes > 0 ? Math.round(remainingBytes / totalSpeed) : undefined;
  const isConnecting = totalActive > 0 && totalSpeed === 0;

  const [speedHistory, setSpeedHistory] = useState<number[]>([0, 0]);
  useEffect(() => {
    const id = setInterval(() => {
      setSpeedHistory((prev) => [...prev.slice(-29), totalSpeed]);
    }, 1000);
    return () => clearInterval(id);
  }, [totalSpeed]);

  const hasDownloading = downloads.some((d) => d.status === "downloading");
  const hasPaused = downloads.some((d) => d.status === "paused");
  const hasUploading = uploadQueue.some((i) => i.status === "uploading" || i.status === "pending");
  const hasPausedUploads = uploadQueue.filter((i) => i.status === "paused");

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 select-none">
      <div className="p-4 sm:p-5 rounded-3xl border border-sky-200/70 dark:border-sky-500/20 bg-gradient-to-r from-sky-50/90 via-white to-indigo-50/70 dark:from-[#0e1522] dark:via-[#0c0d0f] dark:to-[#101624] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="relative h-12 w-12 rounded-2xl bg-[#0b57d0]/10 dark:bg-sky-500/15 text-[#0b57d0] dark:text-sky-400 flex items-center justify-center shrink-0">
            {totalActive > 0 && <span className="absolute inset-0 rounded-2xl border-2 border-sky-400/50 animate-ping" />}
            <ArrowUpDown className={`h-5 w-5 ${totalActive > 0 ? "animate-bounce" : ""}`} />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#1f1f1f] dark:text-[#e3e3e3]">Transfers</h1>
              <EqualizerBars active={totalActive > 0} />
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/10 text-[#0b57d0] dark:text-sky-300">
                {totalActive} active
              </span>
              {remainingBytes > 0 && (
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-[#444746] dark:text-[#c4c7c5]">
                  {fmtBytes(remainingBytes)} left{overallEta ? ` · ~${fmtDuration(overallEta)}` : ""}
                </span>
              )}
            </div>
            <div className="text-xs font-mono tabular-nums text-[#0b57d0] dark:text-sky-400 flex flex-wrap items-center gap-x-2 gap-y-1 min-h-[1.25rem]">
              <Radio className={`h-3.5 w-3.5 ${totalActive > 0 ? "animate-pulse" : "opacity-50"}`} />
              <span className="inline-block min-w-[11.5rem] whitespace-nowrap">{isConnecting ? "Connecting DC..." : `${fmtBytes(totalSpeed)}/s`}</span><span className="opacity-60">·</span><span className="whitespace-nowrap">512 KiB MTProto</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {totalActive > 0 && <SpeedSparkline samples={speedHistory} />}
          {failedUp.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => failedUp.forEach((i) => retryUploadItem(i.id))} className="rounded-full text-xs h-8.5 px-3.5 cursor-pointer text-sky-600 dark:text-sky-400">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Retry Failed ({failedUp.length})
            </Button>
          )}
          {hasUploading && (
            <Button variant="outline" size="sm" onClick={() => uploadQueue.filter((i) => i.status === "uploading" || i.status === "pending").forEach((i) => pauseUploadItem(i.id))} className="rounded-full text-xs h-8.5 px-3.5 cursor-pointer">
              <Pause className="h-3.5 w-3.5 mr-1.5" /> Pause Uploads
            </Button>
          )}
          {hasPausedUploads.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => hasPausedUploads.forEach((i) => resumeUploadItem(i.id))} className="rounded-full text-xs h-8.5 px-3.5 cursor-pointer">
              <Play className="h-3.5 w-3.5 mr-1.5" /> Resume Uploads ({hasPausedUploads.length})
            </Button>
          )}
          {hasDownloading && (
            <Button variant="outline" size="sm" onClick={() => downloads.filter((d) => d.status === "downloading").forEach((d) => pauseDownload(d.id))} className="rounded-full text-xs h-8.5 px-3.5 cursor-pointer">
              <Pause className="h-3.5 w-3.5 mr-1.5" /> Pause All
            </Button>
          )}
          {hasPaused && (
            <Button variant="outline" size="sm" onClick={() => downloads.filter((d) => d.status === "paused").forEach((d) => resumeDownload(d.id))} className="rounded-full text-xs h-8.5 px-3.5 cursor-pointer">
              <Play className="h-3.5 w-3.5 mr-1.5" /> Resume All
            </Button>
          )}
          {(uploadQueue.length > 0 || downloads.length > 0) && (
            <Button variant="outline" size="sm" onClick={() => { clearQueue(); clearFinishedDownloads(); }} className="rounded-full text-xs h-8.5 px-4 cursor-pointer">
              Clear Completed
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Uploads ({uploadQueue.length})</h2>
        {uploadQueue.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] text-xs text-[#747775]">No active or queued uploads.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] overflow-hidden">
            {uploadQueue.map((item) => {
              const exactPct = item.size > 0 && item.uploadedBytes !== undefined ? Math.min(99.9, (item.uploadedBytes / item.size) * 100) : (item.progress || 0);
              const doneBytes = item.status === "done" ? item.size : (item.uploadedBytes ?? Math.round((exactPct / 100) * (item.size || 0)));
              const remBytes = Math.max(0, (item.size || 0) - doneBytes);
              const etaSec = item.eta ?? ((item.speed || 0) > 0 ? Math.round(remBytes / (item.speed || 1)) : undefined);
              const tookSec = item.status === "done" && item.startedAt && item.completedAt ? Math.max(1, Math.round((item.completedAt - item.startedAt) / 1000)) : undefined;
              const avgSpeed = tookSec && item.size > 0 ? item.size / tookSec : undefined;
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${item.status === "uploading" ? "bg-sky-500/15 text-sky-500 animate-pulse" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"}`}>
                        <Upload className={`h-4 w-4 ${item.status === "uploading" ? "animate-bounce" : ""}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{item.name}</p>
                        <p className="text-[11px] font-mono tabular-nums text-[#747775] dark:text-[#8e918f] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{fmtBytes(doneBytes)} / {fmtBytes(item.size || 0)}</span>
                          {item.status === "uploading" && (
                            <>
                              <span>· {(item.speed || 0) > 0 ? `${fmtBytes(item.speed || 0)}/s` : "Connecting DC..."}</span>
                              {etaSec !== undefined && <span className="inline-flex items-center gap-1 text-[#0b57d0] dark:text-sky-400">· <Clock className="h-3 w-3 inline" /> {fmtDuration(etaSec)} left</span>}
                            </>
                          )}
                          {item.status === "done" && tookSec !== undefined && (
                            <span className="text-emerald-600 dark:text-emerald-400">· Took {fmtDuration(tookSec)}{avgSpeed ? ` (avg ${fmtBytes(avgSpeed)}/s)` : ""}</span>
                          )}
                          {item.status === "error" && item.error ? <span>· {item.error}</span> : null}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      {item.status === "uploading" && <span className="font-mono font-bold text-[#0b57d0] dark:text-sky-400">{exactPct > 0 && exactPct < 10 ? `${exactPct.toFixed(1)}%` : `${Math.round(exactPct)}%`}</span>}
                      {item.status === "pending" && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06]">Queued</span>}
                      {item.status === "paused" && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">Paused</span>}
                      {item.status === "conflict" && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">Conflict</span>}
                      {item.status === "cancelled" && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-[#747775]">Cancelled</span>}
                      {item.status === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                      {item.status === "error" && (
                        <>
                          <XCircle className="h-4 w-4 text-red-500" />
                          <button type="button" onClick={() => retryUploadItem(item.id)} className="p-1 text-sky-500 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" /></button>
                        </>
                      )}
                      {item.status === "uploading" && (
                        <button type="button" onClick={() => pauseUploadItem(item.id)} className="p-1 text-sky-500 cursor-pointer" title="Pause"><Pause className="h-3.5 w-3.5" /></button>
                      )}
                      {item.status === "pending" && (
                        <button type="button" onClick={() => cancelUploadItem(item.id)} className="p-1 text-[#747775] cursor-pointer" title="Cancel"><X className="h-3.5 w-3.5" /></button>
                      )}
                      {item.status === "paused" && (
                        <button type="button" onClick={() => resumeUploadItem(item.id)} className="p-1 text-sky-500 cursor-pointer" title="Resume"><Play className="h-3.5 w-3.5" /></button>
                      )}
                      {item.status === "conflict" && (
                        <button type="button" onClick={() => cancelUploadItem(item.id)} className="p-1 text-[#747775] cursor-pointer" title="Cancel"><X className="h-3.5 w-3.5" /></button>
                      )}
                      {item.status !== "uploading" && item.status !== "pending" && item.status !== "paused" && item.status !== "conflict" && (
                        <button type="button" onClick={() => removeFromQueue(item.id)} className="p-1 text-[#747775] cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </div>
                  {(item.status === "uploading" || item.status === "pending" || item.status === "paused" || item.status === "conflict") && (
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-300 ${item.status === "paused" || item.status === "conflict" ? "bg-slate-400 dark:bg-slate-600" : "bg-gradient-to-r from-[#0b57d0] via-sky-400 to-[#0b57d0] animate-pulse"}`} style={{ width: `${Math.max(item.status === "uploading" ? 4 : 0, exactPct)}%` }} />
                    </div>
                  )}
                  {item.status === "conflict" && item.conflict && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/70 dark:bg-rose-950/20 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200">
                      <span>{item.conflict.existingName || item.name} already exists in this folder.</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button type="button" onClick={() => resolveUploadConflict(item.id, "keep_both")} className="font-medium px-2 py-1 rounded-md border border-rose-300/70 dark:border-rose-400/30 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer">Keep both</button>
                        <button type="button" onClick={() => resolveUploadConflict(item.id, "overwrite")} className="font-medium px-2 py-1 rounded-md bg-[#0b57d0] text-white hover:bg-[#0842a0] cursor-pointer">Overwrite</button>
                        <button type="button" onClick={() => resolveUploadConflict(item.id, "cancel")} className="font-medium px-2 py-1 rounded-md hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer">Cancel</button>
                      </div>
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
            {downloads.map((d) => {
              const doneBytes = d.status === "done" ? d.size : (d.receivedBytes || 0);
              const remBytes = Math.max(0, (d.size || 0) - doneBytes);
              const etaSec = d.eta ?? ((d.speed || 0) > 0 ? Math.round(remBytes / (d.speed || 1)) : undefined);
              const tookSec = d.status === "done" && d.startedAt && d.completedAt ? Math.max(1, Math.round((d.completedAt - d.startedAt) / 1000)) : undefined;
              const avgSpeed = tookSec && d.size > 0 ? d.size / tookSec : undefined;
              return (
                <div key={d.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${d.status === "downloading" ? "bg-emerald-500/15 text-emerald-500 animate-pulse" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"}`}>
                        <Download className={`h-4 w-4 ${d.status === "downloading" ? "animate-bounce" : ""}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{d.name}</p>
                        <p className="text-[11px] font-mono tabular-nums text-[#747775] dark:text-[#8e918f] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{fmtBytes(doneBytes)} / {fmtBytes(d.size || 0)}</span>
                          {d.status === "downloading" && (
                            <>
                              <span>· {fmtBytes(d.speed || 0)}/s</span>
                              {etaSec !== undefined && <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">· <Clock className="h-3 w-3 inline" /> {fmtDuration(etaSec)} left</span>}
                            </>
                          )}
                          {d.status === "paused" && <span>· Paused</span>}
                          {d.status === "done" && tookSec !== undefined && (
                            <span className="text-emerald-600 dark:text-emerald-400">· Took {fmtDuration(tookSec)}{avgSpeed ? ` (avg ${fmtBytes(avgSpeed)}/s)` : ""}</span>
                          )}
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

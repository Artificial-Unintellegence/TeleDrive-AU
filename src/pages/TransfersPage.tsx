import { useFileStore } from "@/stores/fileStore";
import { useTransferStore } from "@/stores/transferStore";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  ArrowUpDown,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Pause,
  Play,
  X,
  RefreshCw,
} from "lucide-react";
import { retryUploadItem } from "@/lib/upload/uploadManager";
import {
  pauseDownload,
  resumeDownload,
  cancelDownload,
  downloadFileFromTelegram,
} from "@/lib/telegram/downloader";

function fmtBytes(b: number): string {
  if (!b || b <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), u.length - 1);
  return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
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
  const totalSpeed = [
    ...uploadQueue.filter((i) => i.status === "uploading").map((i) => i.speed || 0),
    ...downloads.filter((i) => i.status === "downloading").map((i) => i.speed || 0),
  ].reduce((a, b) => a + b, 0);

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <ArrowUpDown className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">Transfers</h1>
            <p className="text-xs text-[#747775] dark:text-[#8e918f]">
              {activeUp.length + activeDown.length} active · {fmtBytes(totalSpeed)}/s live MTProto throughput
            </p>
          </div>
        </div>
        {(uploadQueue.length > 0 || downloads.length > 0) && (
          <Button variant="outline" size="sm" onClick={() => { clearQueue(); clearFinishedDownloads(); }} className="rounded-full text-xs h-8 px-3.5 cursor-pointer self-start">
            Clear Completed
          </Button>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747775]">
          Uploads ({uploadQueue.length})
        </h2>
        {uploadQueue.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] text-xs text-[#747775]">
            No active or queued uploads.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f]">
            {uploadQueue.map((item) => (
              <div key={item.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Upload className="h-4 w-4 text-sky-500 shrink-0" />
                    <span className="text-xs font-medium truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {item.status === "uploading" && <span className="font-mono text-sky-500">{fmtBytes(item.speed || 0)}/s · {item.progress}%</span>}
                    {item.status === "pending" && <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06]">Queued</span>}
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
                {item.status === "uploading" && <Progress value={item.progress} className="h-1.5" />}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747775]">
          Downloads ({downloads.length})
        </h2>
        {downloads.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] text-xs text-[#747775]">
            No active or recent downloads.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f]">
            {downloads.map((d) => (
              <div key={d.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Download className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="text-xs font-medium truncate text-[#1f1f1f] dark:text-[#e3e3e3]">{d.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {(d.status === "downloading" || d.status === "paused") && (
                      <>
                        <span className="font-mono text-emerald-500">{fmtBytes(d.speed || 0)}/s · {d.progress}%</span>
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
                {(d.status === "downloading" || d.status === "paused" || d.status === "saving") && <Progress value={d.progress} className="h-1.5" />}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

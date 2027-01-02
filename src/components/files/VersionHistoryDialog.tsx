import { useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TeleFile } from "@/lib/types";
import { useFileStore } from "@/stores/fileStore";
import { useFileActions } from "@/hooks/useFileActions";
import { History, RotateCcw, Trash2, FileClock, Loader2 } from "lucide-react";
import { useState } from "react";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(ts?: number): string {
  if (!ts) return "Unknown date";
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return "Unknown date";
  }
}

interface VersionHistoryDialogProps {
  file: TeleFile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function VersionHistoryDialog({
  file,
  open,
  onOpenChange,
}: VersionHistoryDialogProps) {
  const files = useFileStore((state) => state.files);
  const { restoreFileVersion, deleteFileVersion } = useFileActions();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const liveFile = useMemo(
    () => (file ? files.find((entry) => entry.id === file.id) || file : null),
    [files, file]
  );

  if (!liveFile) return null;

  const versions = liveFile.versions ?? [];

  const handleRestore = async (index: number) => {
    setBusyKey(`restore-${index}`);
    try {
      await restoreFileVersion(liveFile.id, index);
      onOpenChange(false);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (index: number) => {
    setBusyKey(`delete-${index}`);
    try {
      await deleteFileVersion(liveFile.id, index);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg w-[94vw] max-h-[84vh] overflow-y-auto rounded-2xl p-6 bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/[0.08]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            <History className="h-5 w-5 text-sky-500 shrink-0" />
            <span className="truncate">Version history &middot; {liveFile.name}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          <div className="rounded-xl border border-sky-200/70 dark:border-sky-400/20 bg-sky-50/60 dark:bg-sky-500/[0.06] p-3 flex items-center gap-2.5">
            <FileClock className="h-4 w-4 text-sky-600 dark:text-sky-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] truncate">
                Current version
              </div>
              <div className="text-[10px] text-[#747775] dark:text-[#8e918f] truncate">
                {formatDate(liveFile.uploadedAt)} &middot; {formatBytes(liveFile.size)}
                {liveFile.messageId ? ` &middot; #${liveFile.messageId}` : ""}
              </div>
            </div>
          </div>

          {versions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 p-6 text-center text-xs text-[#747775] dark:text-[#8e918f]">
              No earlier versions kept for this file. Versions appear here when you overwrite a file during upload.
            </div>
          ) : (
            <div className="space-y-2">
              {versions.map((version, index) => (
                <div
                  key={`${version.messageId}-${version.uploadedAt}-${index}`}
                  className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#1f1f1f] dark:text-[#e3e3e3] truncate">
                      {version.name || liveFile.name}
                    </div>
                    <div className="text-[10px] text-[#747775] dark:text-[#8e918f] truncate">
                      {formatDate(version.uploadedAt)} &middot; {formatBytes(version.size)}
                      {version.messageId ? ` &middot; #${version.messageId}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyKey !== null}
                      onClick={() => handleRestore(index)}
                      className="h-8 px-2.5 rounded-lg text-[11px] gap-1 text-[#0b57d0] dark:text-[#a8c7fa] cursor-pointer"
                      title="Restore this version"
                    >
                      {busyKey === `restore-${index}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Restore
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyKey !== null}
                      onClick={() => handleDelete(index)}
                      className="h-8 px-2 rounded-lg text-[11px] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 cursor-pointer"
                      title="Delete this version"
                    >
                      {busyKey === `delete-${index}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 rounded-lg text-xs cursor-pointer"
            >
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useFileStore } from "@/stores/fileStore";
import { useDarkMode } from "@/hooks/useDarkMode";
import { useTheme } from "@/hooks/useTheme";
import { FileIcon } from "@/components/files/FileIcon";
import { FolderIcon } from "@/components/files/FolderIcon";
import {
  Search,
  HardDrive,
  Clock,
  Star,
  Trash2,
  Settings,
  CloudDownload,
  Moon,
  Sun,
  DatabaseBackup,
} from "lucide-react";
import { TeleFile } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFile?: (file: TeleFile) => void;
}

export function CommandPaletteDialog({ open, onOpenChange, onOpenFile }: Props) {
  const [query, setQuery] = useState("");
  const [idx, setIdx] = useState(0);
  const navigate = useNavigate();
  const files = useFileStore((s) => s.files);
  const isDark = useDarkMode();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (open) { setQuery(""); setIdx(0); }
  }, [open]);

  const actions = useMemo(() => [
    { id: "drive", label: "Go to My Drive", icon: HardDrive, run: () => navigate("/drive/my-drive") },
    { id: "recent", label: "Go to Recent Files", icon: Clock, run: () => navigate("/drive/recent") },
    { id: "starred", label: "Go to Starred", icon: Star, run: () => navigate("/drive/starred") },
    { id: "backups", label: "Go to Backups", icon: DatabaseBackup, run: () => navigate("/drive/backups") },
    { id: "trash", label: "Go to Trash", icon: Trash2, run: () => navigate("/drive/trash") },
    { id: "settings", label: "Open Settings", icon: Settings, run: () => navigate("/drive/settings") },
    { id: "import", label: "Import from Cloud", icon: CloudDownload, run: () => window.dispatchEvent(new CustomEvent("teledrive-open-cloud-import")) },
    { id: "theme", label: isDark ? "Switch to Light Mode" : "Switch to Dark Mode", icon: isDark ? Sun : Moon, run: () => setTheme(isDark ? "light" : "dark") },
  ], [navigate, isDark, setTheme]);

  const q = query.trim().toLowerCase();
  const mAct = useMemo(() => (q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions.slice(0, 5)), [actions, q]);
  const mFiles = useMemo(() => {
    const active = files.filter((f) => !f.trashed);
    return (q ? active.filter((f) => f.name.toLowerCase().includes(q) || (f.folderPath || "").toLowerCase().includes(q)) : active).slice(0, 8);
  }, [files, q]);
  const total = mAct.length + mFiles.length;
  const pick = (i: number) => {
    if (i < mAct.length) { mAct[i].run(); onOpenChange(false); return; }
    const f = mFiles[i - mAct.length];
    if (!f) return;
    if (f.mime === "inode/directory" || f.mime === "application/x-directory") {
      const next = `${f.folderPath === "/" ? "" : f.folderPath}/${f.name}`;
      navigate(`/drive/folder/${encodeURIComponent(next)}`);
    } else onOpenFile?.(f);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl w-[94vw] p-0 gap-0 rounded-2xl overflow-hidden bg-white/95 dark:bg-[#111214]/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.08] shadow-2xl">
        <div className="flex items-center gap-2.5 px-4 border-b border-slate-200/70 dark:border-white/[0.06]">
          <Search className="h-4 w-4 text-sky-500 shrink-0" />
          <Input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setIdx(0); }} onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIdx((v) => (total ? (v + 1) % total : 0)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((v) => (total ? (v - 1 + total) % total : 0)); }
            else if (e.key === "Enter" && total > 0) { e.preventDefault(); pick(idx); }
          }} placeholder="Search files, synced channels, or actions..." className="border-0 focus-visible:ring-0 h-12 text-sm bg-transparent px-0" />
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {mAct.map((a, i) => { const Icon = a.icon; return (
            <button key={a.id} type="button" onClick={() => pick(i)} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${idx === i ? "bg-[#e9eef6] dark:bg-[#1f2124] text-[#0b57d0] dark:text-[#a8c7fa]" : "text-[#1f1f1f] dark:text-[#e3e3e3]"}`}>
              <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{a.label}</span>
            </button>
          ); })}
          {mFiles.map((f, fi) => { const i = mAct.length + fi; const d = f.mime === "inode/directory" || f.mime === "application/x-directory"; return (
            <button key={f.id} type="button" onClick={() => pick(i)} className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-left cursor-pointer ${idx === i ? "bg-[#e9eef6] dark:bg-[#1f2124]" : ""}`}>
              <span className="flex items-center gap-2.5 min-w-0 font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">{d ? <FolderIcon className="h-4 w-4 shrink-0" /> : <FileIcon mime={f.mime} name={f.name} className="h-4 w-4 shrink-0" />}<span className="truncate">{f.name}</span></span>
              <span className="text-[10px] font-mono text-[#747775] truncate max-w-[140px]">{f.folderPath || "/"}</span>
            </button>
          ); })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

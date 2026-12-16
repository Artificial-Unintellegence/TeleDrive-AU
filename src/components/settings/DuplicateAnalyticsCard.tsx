import { useMemo, useState } from "react";
import { TeleFile } from "@/lib/types";
import { useFileActions } from "@/hooks/useFileActions";
import { Button } from "@/components/ui/button";
import { CopyCheck, Trash2, Sparkles, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";

function fmt(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), u.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

export function DuplicateAnalyticsCard({ files }: { files: TeleFile[] }) {
  const { moveToTrash } = useFileActions();
  const [expanded, setExpanded] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const { groups, wastedBytes, extraCount } = useMemo(() => {
    const map = new Map<string, TeleFile[]>();
    for (const f of files) {
      if (f.trashed || f.mime === "inode/directory" || !f.size) continue;
      const key = f.hash ? `sha:${f.hash}` : `ns:${f.name.toLowerCase()}::${f.size}`;
      const arr = map.get(key) || [];
      arr.push(f);
      map.set(key, arr);
    }
    const dupGroups: TeleFile[][] = [];
    let wasted = 0;
    let extra = 0;
    for (const list of map.values()) {
      if (list.length > 1) {
        list.sort((a, b) => (a.uploadedAt || 0) - (b.uploadedAt || 0));
        dupGroups.push(list);
        extra += list.length - 1;
        wasted += list.slice(1).reduce((s, x) => s + (x.size || 0), 0);
      }
    }
    dupGroups.sort((a, b) => (b[0]?.size || 0) - (a[0]?.size || 0));
    return { groups: dupGroups, wastedBytes: wasted, extraCount: extra };
  }, [files]);

  const handleCleanAll = async () => {
    setCleaning(true);
    try {
      for (const grp of groups) {
        for (const dup of grp.slice(1)) await moveToTrash(dup);
      }
      toast.success(`Moved ${extraCount} duplicate file(s) to Trash`);
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="p-5 border border-slate-200/90 dark:border-white/[0.06] rounded-2xl bg-white dark:bg-[#0c0d0f] shadow-xs space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-violet-500/10 dark:bg-violet-500/20 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
            <CopyCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Duplicate File Analytics
            </h3>
            <p className="text-xs text-[#747775] dark:text-[#8E918F]">
              {extraCount > 0
                ? `${extraCount} duplicate copy(s) across ${groups.length} group(s) · Reclaim ${fmt(wastedBytes)}`
                : "No exact duplicate files found across your synced channels."}
            </p>
          </div>
        </div>
        {extraCount > 0 && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setExpanded((v) => !v)} className="rounded-full text-xs h-8 px-3 gap-1 cursor-pointer">
              <span>{expanded ? "Hide" : "Inspect"}</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </Button>
            <Button size="sm" disabled={cleaning} onClick={() => void handleCleanAll()} className="rounded-full text-xs h-8 px-3.5 gap-1.5 bg-violet-600 hover:bg-violet-700 text-white cursor-pointer">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{cleaning ? "Cleaning…" : `Reclaim ${fmt(wastedBytes)}`}</span>
            </Button>
          </div>
        )}
      </div>
      {expanded && groups.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-[#F0F4F9]/60 dark:bg-[#060709] px-3 max-h-56 overflow-y-auto">
          {groups.map((grp) => (
            <div key={grp[0].id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-medium truncate block text-[#1F1F1F] dark:text-[#E3E3E3]">{grp[0].name}</span>
                <span className="text-[11px] text-[#747775]">{grp.length} copies · {fmt(grp[0].size)} each</span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => void Promise.all(grp.slice(1).map((d) => moveToTrash(d)))} className="text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-xl h-7 px-2.5 gap-1 cursor-pointer shrink-0">
                <Trash2 className="h-3 w-3" /><span>Trash {grp.length - 1}</span>
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

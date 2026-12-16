import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { HardDriveDownload, Loader2, Power, PowerOff } from "lucide-react";
import { useFileStore } from "@/stores/fileStore";
import {
  getSystemDriveStatus,
  mountSystemDrive,
  syncWebDavCatalog,
  unmountSystemDrive,
  type WebDavStatus,
} from "@/lib/runtime/webdavBridge";
import { isWindows } from "@/lib/os";
const isAndroid = () => /android/i.test(navigator.userAgent);
import { toast } from "sonner";

export function SystemDriveCard() {
  const files = useFileStore((s) => s.files);
  const [status, setStatus] = useState<WebDavStatus>({ active: false, port: 0, target: null, url: null });
  const [letter, setLetter] = useState("T");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAndroid()) void getSystemDriveStatus().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    if (status.active) void syncWebDavCatalog(files).catch(() => {});
  }, [status.active, files]);

  const toggleMount = async () => {
    setBusy(true);
    try {
      if (status.active) {
        await unmountSystemDrive();
        setStatus({ active: false, port: 0, target: null, url: null });
        toast.success("Unmounted TeleDrive system drive");
      } else {
        const res = await mountSystemDrive(letter);
        setStatus(res);
        toast.success(`Mounted TeleDrive at ${res.target}`);
      }
    } catch (e: any) {
      toast.error(String(e || "Failed to toggle system drive"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-5 border border-slate-200/90 dark:border-white/[0.06] rounded-2xl bg-white dark:bg-[#0c0d0f] shadow-xs space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-sky-500/10 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <HardDriveDownload className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">Mount as System Drive</h3>
            <p className="text-xs text-[#747775] dark:text-[#8E918F]">
              {isAndroid()
                ? "Active in Android's native Files app & system file picker as TeleDrive."
                : status.active
                  ? `Mounted at ${status.target} (${status.url})`
                  : "Expose TeleDrive inside Windows This PC, Linux File Manager, or macOS Finder."}
            </p>
          </div>
        </div>
        {!isAndroid() && (
          <div className="flex items-center gap-2">
            {isWindows() && !status.active && (
              <select value={letter} onChange={(e) => setLetter(e.target.value)} className="h-8 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F0F4F9] dark:bg-[#060709] px-2 text-xs">
                {["T", "Z", "Y", "X", "W", "V"].map((l) => <option key={l} value={l}>{l}:</option>)}
              </select>
            )}
            <Button size="sm" variant={status.active ? "outline" : "default"} disabled={busy} onClick={() => void toggleMount()} className="rounded-full text-xs h-8 px-3.5 gap-1.5 cursor-pointer">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : status.active ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
              <span>{status.active ? "Unmount" : "Mount Drive"}</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

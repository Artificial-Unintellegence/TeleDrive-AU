import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TeleFile } from "@/lib/types";
import {
  createPublicShareLink,
  PublicShareResult,
  revokePublicShareLink,
} from "@/lib/telegram/publicShare";
import { Copy, Check, Share2, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface ShareFileDialogProps {
  file: TeleFile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
export function ShareFileDialog({
  file,
  open,
  onOpenChange,
}: ShareFileDialogProps) {
  const [loading, setLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [share, setShare] = useState<PublicShareResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setShare(null);
      setError(null);
      setCopied(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    createPublicShareLink(file)
      .then((res) => {
        if (!cancelled) setShare(res);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || "Failed to create link");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, file]);

  if (!file) return null;
  const handleCopy = async () => {
    if (!share?.url) return;
    await navigator.clipboard.writeText(share.url);
    setCopied(true);
    toast.success("Public link copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async () => {
    if (!share) return;
    setRevoking(true);
    try {
      await revokePublicShareLink(
        share.outboxChannelId,
        share.outboxMessageId
      );
      toast.success("Public link revoked");
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke link");
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl w-[94vw] rounded-2xl p-6 bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/[0.08]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            <Share2 className="h-5 w-5 text-sky-500 shrink-0" />
            <span className="truncate">Share &ldquo;{file.name}&rdquo;</span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <p className="text-xs text-[#747775] dark:text-[#8e918f]">
            Anyone with this Telegram link can download this file without accessing your private storage channel.
          </p>
          {loading && (
            <div className="flex items-center gap-2 text-xs text-sky-500 py-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Publishing file to public outbox channel…</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          {share && !loading && (
            <>
              <div className="flex items-center gap-2">
                <Input readOnly value={share.url} className="font-mono text-xs h-10 rounded-xl" />
                <Button onClick={handleCopy} className="h-10 px-4 rounded-xl shrink-0 gap-1.5 cursor-pointer">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
              </div>
              <div className="flex justify-end pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revoking}
                  onClick={handleRevoke}
                  className="text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl gap-1.5 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{revoking ? "Revoking…" : "Revoke Link"}</span>
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

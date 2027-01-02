import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TeleFile, FileShareLink } from "@/lib/types";
import { createPublicShareLink } from "@/lib/telegram/publicShare";
import {
  isShareLinkExpired,
  listShareLinksForFile,
  revokeExpiredShareLinks,
  revokeShareLink,
} from "@/lib/files/shareLinksStore";
import {
  Copy,
  Check,
  Share2,
  Trash2,
  Loader2,
  QrCode,
  Clock,
  KeyRound,
  Folder,
  Link2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

interface ShareFileDialogProps {
  file: TeleFile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ExpiryOption = "never" | "1h" | "1d" | "7d" | "30d" | "custom";

function isDirectoryFile(file: TeleFile): boolean {
  return file.mime === "inode/directory" || file.mime === "application/x-directory";
}

function computeExpiresAt(option: ExpiryOption, customValue: string): number | undefined {
  const now = Date.now();
  switch (option) {
    case "1h":
      return now + 60 * 60 * 1000;
    case "1d":
      return now + 24 * 60 * 60 * 1000;
    case "7d":
      return now + 7 * 24 * 60 * 60 * 1000;
    case "30d":
      return now + 30 * 24 * 60 * 60 * 1000;
    case "custom": {
      const parsed = customValue ? new Date(customValue).getTime() : NaN;
      return Number.isFinite(parsed) && parsed > now ? parsed : undefined;
    }
    default:
      return undefined;
  }
}

function formatDateTime(ts?: number): string {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return "";
  }
}

export function ShareFileDialog({
  file,
  open,
  onOpenChange,
}: ShareFileDialogProps) {
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [links, setLinks] = useState<FileShareLink[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>("never");
  const [customExpiry, setCustomExpiry] = useState("");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [qrLinkId, setQrLinkId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const isFolder = useMemo(() => (file ? isDirectoryFile(file) : false), [file]);
  const fileId = file?.id ?? null;

  const refreshLinks = useCallback(() => {
    if (!fileId) {
      setLinks([]);
      return;
    }
    setLinks(
      listShareLinksForFile(fileId).filter((link) => !isShareLinkExpired(link))
    );
  }, [fileId]);

  useEffect(() => {
    if (!open || !fileId) {
      setLinks([]);
      setError(null);
      setExpiryOption("never");
      setCustomExpiry("");
      setPassword("");
      setNote("");
      setQrLinkId(null);
      setQrDataUrl(null);
      return;
    }
    setExpiryOption("never");
    setCustomExpiry("");
    setPassword("");
    setNote("");
    setError(null);
    refreshLinks();
    // Clean up any links whose expiry elapsed while the app was closed.
    void revokeExpiredShareLinks().finally(() => refreshLinks());
    const onChange = () => refreshLinks();
    window.addEventListener("teledrive-share-links-changed", onChange);
    return () => {
      window.removeEventListener("teledrive-share-links-changed", onChange);
    };
  }, [open, fileId, refreshLinks]);

  useEffect(() => {
    let cancelled = false;
    const link = links.find((entry) => entry.id === qrLinkId);
    if (!link) {
      setQrDataUrl(null);
      return;
    }
    setQrDataUrl(null);
    import("qrcode")
      .then((mod) =>
        mod.toDataURL(link.url, {
          width: 200,
          margin: 1,
          color: { dark: "#000000", light: "#ffffff" },
        })
      )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrLinkId, links]);

  if (!file) return null;

  const handleCreate = async () => {
    let expiresAt: number | undefined;
    if (expiryOption === "custom") {
      expiresAt = computeExpiresAt("custom", customExpiry);
      if (!expiresAt) {
        setError("Choose a future expiration date and time, or select Never.");
        return;
      }
    } else {
      expiresAt = computeExpiresAt(expiryOption, customExpiry);
    }
    setCreating(true);
    setError(null);
    try {
      const res = await createPublicShareLink(file, {
        expiresAt,
        password: password.trim() || undefined,
        note: note.trim() || undefined,
      });
      refreshLinks();
      setQrLinkId(res.link.id);
      toast.success(isFolder ? "Folder link created" : "Public link created");
    } catch (err: any) {
      setError(err?.message || "Failed to create link");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (link: FileShareLink) => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedId(link.id);
      toast.success("Public link copied to clipboard");
      setTimeout(() => setCopiedId((cur) => (cur === link.id ? null : cur)), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleRevoke = async (link: FileShareLink) => {
    setRevokingId(link.id);
    try {
      await revokeShareLink(link.id);
      if (qrLinkId === link.id) {
        setQrLinkId(null);
        setQrDataUrl(null);
      }
      refreshLinks();
      toast.success("Public link revoked");
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke link");
    } finally {
      setRevokingId(null);
    }
  };

  const selectedQrLink = links.find((link) => link.id === qrLinkId) || null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl w-[94vw] max-h-[88vh] overflow-y-auto rounded-2xl p-6 bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/[0.08]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            {isFolder ? (
              <Folder className="h-5 w-5 text-sky-500 shrink-0" />
            ) : (
              <Share2 className="h-5 w-5 text-sky-500 shrink-0" />
            )}
            <span className="truncate">Share &ldquo;{file.name}&rdquo;</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <p className="text-xs text-[#747775] dark:text-[#8e918f] leading-relaxed">
            {isFolder
              ? "Creates a public Telegram link containing every file in this folder. Anyone with the link can view those files without accessing your private storage channel."
              : "Creates a public Telegram link to this file. Anyone with the link can download it without accessing your private storage channel."}
          </p>

          {file.enc && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300/60 dark:border-amber-400/20 bg-amber-50/70 dark:bg-amber-500/[0.06] p-3 text-[11px] text-amber-800 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                This file is end-to-end encrypted. The shared copy remains encrypted and can only be decrypted with your vault passphrase.
              </span>
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#444746] dark:text-[#c4c7c5]">
                  <Clock className="h-3.5 w-3.5" />
                  Link expires
                </label>
                <select
                  value={expiryOption}
                  onChange={(e) => setExpiryOption(e.target.value as ExpiryOption)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#191a1d] px-2.5 text-xs text-[#1f1f1f] dark:text-[#e3e3e3] outline-none focus:border-[#0b57d0]"
                >
                  <option value="never">Never</option>
                  <option value="1h">After 1 hour</option>
                  <option value="1d">After 1 day</option>
                  <option value="7d">After 7 days</option>
                  <option value="30d">After 30 days</option>
                  <option value="custom">Custom date…</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#444746] dark:text-[#c4c7c5]">
                  <KeyRound className="h-3.5 w-3.5" />
                  Access code (optional)
                </label>
                <Input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="e.g. 4821"
                  maxLength={64}
                  className="h-9 text-xs rounded-lg"
                />
              </div>
            </div>

            {expiryOption === "custom" && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#444746] dark:text-[#c4c7c5]">
                  Expiration date &amp; time
                </label>
                <Input
                  type="datetime-local"
                  value={customExpiry}
                  onChange={(e) => setCustomExpiry(e.target.value)}
                  className="h-9 text-xs rounded-lg"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[#444746] dark:text-[#c4c7c5]">
                Note for your records (optional)
              </label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Who is this link for?"
                maxLength={120}
                className="h-9 text-xs rounded-lg"
              />
            </div>

            {password.trim() && (
              <p className="text-[10px] text-[#747775] dark:text-[#8e918f]">
                Telegram links cannot enforce a password by themselves. Share the access code separately; it is stored with this link and shown below as a reminder.
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                onClick={handleCreate}
                disabled={creating}
                className="h-9 px-4 rounded-lg text-xs gap-1.5 cursor-pointer"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>{creating ? "Creating link…" : "Create link"}</span>
              </Button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                Active links
              </h3>
              <span className="text-[10px] text-[#747775] dark:text-[#8e918f]">
                {links.length}
              </span>
            </div>

            {links.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 p-4 text-center text-[11px] text-[#747775] dark:text-[#8e918f]">
                No active links for this {isFolder ? "folder" : "file"} yet.
              </div>
            ) : (
              <div className="space-y-2">
                {links.map((link) => (
                  <div
                    key={link.id}
                    className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        readOnly
                        value={link.url}
                        className="font-mono text-[11px] h-9 rounded-lg flex-1"
                        onFocus={(e) => e.currentTarget.select()}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleCopy(link)}
                        className="h-9 px-3 rounded-lg shrink-0 gap-1 cursor-pointer"
                      >
                        {copiedId === link.id ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setQrLinkId(qrLinkId === link.id ? null : link.id)}
                        className="h-9 px-2 rounded-lg shrink-0 text-[#0b57d0] dark:text-[#a8c7fa] cursor-pointer"
                        title="Show QR code"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={revokingId === link.id}
                        onClick={() => handleRevoke(link)}
                        className="h-9 px-2 rounded-lg shrink-0 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 cursor-pointer"
                        title="Revoke link"
                      >
                        {revokingId === link.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#747775] dark:text-[#8e918f]">
                      <span>Created {formatDateTime(link.createdAt)}</span>
                      {link.expiresAt ? (
                        <span>Expires {formatDateTime(link.expiresAt)}</span>
                      ) : (
                        <span>Never expires</span>
                      )}
                      {link.kind === "folder" && (
                        <span>
                          Folder{link.itemCount ? ` · ${link.itemCount} file${link.itemCount === 1 ? "" : "s"}` : ""}
                        </span>
                      )}
                      {link.outboxMessageIds && link.outboxMessageIds.length > 1 && (
                        <span>{link.outboxMessageIds.length} parts</span>
                      )}
                      {link.password && (
                        <span className="font-mono text-amber-700 dark:text-amber-300">
                          Code: {link.password}
                        </span>
                      )}
                      {link.note && <span>Note: {link.note}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedQrLink && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-4">
              <div className="text-[11px] font-medium text-[#444746] dark:text-[#c4c7c5]">
                Scan to open {selectedQrLink.url}
              </div>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Share link QR code"
                  className="w-44 h-44 rounded-lg bg-white p-1"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center text-[11px] text-[#747775]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              )}
              {selectedQrLink.password && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 font-mono">
                  Access code: {selectedQrLink.password}
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

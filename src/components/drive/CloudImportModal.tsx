import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import { useAuthStore } from "@/stores/authStore";
import { useCloudImportStore, CLOUD_PROVIDERS, CLOUD_PROVIDER_LABELS } from "@/stores/cloudImportStore";
import { uploadFileToTelegram } from "@/lib/telegram/uploader";
import { getStorageChannelId } from "@/lib/telegram/channelManager";
import { probeRemoteUrl } from "@/lib/remote-upload-source";
import { uint8ToBase64 } from "@/lib/storage/downloadStreamWriter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Upload,
  Cloud,
  Link,
  Check,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Folder,
  FileText,
  Image,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type CloudProvider = "google-drive" | "google-photos" | "onedrive" | "dropbox";

interface CloudImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CloudFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  isFolder: boolean;
  downloadUrl: string;
  provider: CloudProvider;
  modified?: string;
}

const CHUNK_SIZE = 512 * 1024;

const PROVIDER_SCOPES: Record<CloudProvider, string> = {
  "google-drive": "https://www.googleapis.com/auth/drive.readonly",
  "google-photos": "https://www.googleapis.com/auth/photoslibrary.readonly",
  onedrive: "files.readall",
  dropbox: "files.content.read",
};

const PROVIDER_AUTH_URLS: Record<CloudProvider, string> = {
  "google-drive": "https://accounts.google.com/o/oauth2/v2/auth",
  "google-photos": "https://accounts.google.com/o/oauth2/v2/auth",
  onedrive: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  dropbox: "https://www.dropbox.com/oauth2/authorize",
};

function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function sha256Buffer(input: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return new Uint8Array(buf);
}

async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await sha256Buffer(verifier);
  const challenge = base64UrlEncode(digest);
  return { verifier, challenge };
}

function buildAuthUrl(provider: CloudProvider, clientId: string, challenge: string): string {
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: "http://localhost",
    scope: PROVIDER_SCOPES[provider],
    response_type: "code",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  });
  if (provider === "google-drive" || provider === "google-photos") {
    params.set("access_type", "offline");
    params.set("include_granted_scopes", "true");
    params.set("prompt", "consent");
  }
  return `${PROVIDER_AUTH_URLS[provider]}?${params.toString()}`;
}

function providerValidateEndpoint(provider: CloudProvider): string {
  switch (provider) {
    case "google-drive":
    case "google-photos":
      return "https://www.googleapis.com/oauth2/v1/tokeninfo";
    case "onedrive":
      return "https://graph.microsoft.com/v1.0/me";
    case "dropbox":
      return "https://api.dropboxapi.com/2/users/get_current_account";
  }
}

export default function CloudImportModal({
  isOpen,
  onClose,
}: CloudImportModalProps) {
  const { t } = useTranslation("drive");
  const clientIds = useCloudImportStore((s) => s.clientIds);
  const setClientId = useCloudImportStore((s) => s.setClientId);
  const provider = useCloudImportStore((s) => s.provider);
  const setProvider = useCloudImportStore((s) => s.setProvider);
  const accessToken = useCloudImportStore((s) => s.accessToken);
  const setAccessToken = useCloudImportStore((s) => s.setAccessToken);
  const clearConnection = useCloudImportStore((s) => s.clearConnection);

  const phoneNumber = useAuthStore((state) => state.phoneNumber);

  const [step, setStep] = useState<"provider" | "connect" | "browse" | "importing">("provider");
  const [selectedProvider, setSelectedProvider] = useState<CloudProvider | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [breadcrumbs, setBreadcrumbs] = useState<{ name: string; id: string | null }[]>([
    { name: "Root", id: null },
  ]);
  const [listing, setListing] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [totalToImport, setTotalToImport] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [clientIdInputs, setClientIdInputs] = useState<Record<CloudProvider, string>>(
    {} as Record<CloudProvider, string>
  );

  const pkce = useRef<{ verifier: string; challenge: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep("provider");
      setSelectedProvider(null);
      setFiles([]);
      setSelectedIds(new Set());
      setBreadcrumbs([{ name: "Root", id: null }]);
      setError(null);
      // Seed client id inputs from persisted values.
      setClientIdInputs({ ...clientIds });
    }
    return () => {
      // noop
    };
  }, [isOpen, clientIds]);

  // ---------- Provider API: list files ----------
  const listProviderFiles = useCallback(
    async (provider: CloudProvider, token: string, folderId: string | null): Promise<CloudFile[]> => {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };

      if (provider === "google-drive") {
        const q = folderId ? `'${folderId}' in parents and trashed = false` : "root in parents and trashed = false";
        const url = new URL("https://www.googleapis.com/drive/v3/files");
        url.searchParams.set("q", q);
        url.searchParams.set("fields", "files(id,name,size,mimeType,modifiedTime),nextPageToken");
        url.searchParams.set("pageSize", "100");
        const res = await fetch(url.toString(), { headers });
        if (!res.ok) throw new Error(`Google Drive list failed: HTTP ${res.status}`);
        const data = await res.json();
        return (data.files ?? []).map((f: any) => ({
          id: f.id,
          name: f.name,
          size: Number(f.size || 0),
          mimeType: f.mimeType,
          isFolder: f.mimeType === "application/vnd.google-apps.folder",
          downloadUrl: `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`,
          provider: "google-drive",
          modified: f.modifiedTime,
        }));
      }

      if (provider === "google-photos") {
        const url = new URL("https://photoslibrary.googleapis.com/v1/mediaItems");
        url.searchParams.set("pageSize", "100");
        if (folderId) url.searchParams.set("albumId", folderId);
        const res = await fetch(url.toString(), { headers });
        if (!res.ok) throw new Error(`Google Photos list failed: HTTP ${res.status}`);
        const data = await res.json();
        return (data.mediaItems ?? []).map((f: any) => ({
          id: f.id,
          name: f.filename,
          size: Number(f.sizeBytes || 0),
          mimeType: f.mimeType || "image/jpeg",
          isFolder: false,
          downloadUrl: `${f.baseUrl}=d`,
          provider: "google-photos",
          modified: f.mediaMetadata?.creationTime,
        }));
      }

      if (provider === "onedrive") {
        const base = folderId
          ? `https://graph.microsoft.com/v1.0/me/drive/items/${folderId}/children`
          : "https://graph.microsoft.com/v1.0/me/drive/root/children";
        const res = await fetch(base, { headers });
        if (!res.ok) throw new Error(`OneDrive list failed: HTTP ${res.status}`);
        const data = await res.json();
        return (data.value ?? []).map((f: any) => ({
          id: f.id,
          name: f.name,
          size: Number((f.size ?? 0)),
          mimeType: f.file?.mimeType || "application/octet-stream",
          isFolder: Boolean(f.folder),
          downloadUrl: `https://graph.microsoft.com/v1.0/me/drive/items/${f.id}/content`,
          provider: "onedrive",
          modified: f.lastModifiedDateTime,
        }));
      }

      // dropbox
      const res = await fetch("https://api.dropboxapi.com/2/files/list_folder", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ path: folderId ?? "", recursive: false, include_media_info: false }),
      });
      if (!res.ok) throw new Error(`Dropbox list failed: HTTP ${res.status}`);
      const data = await res.json();
      return (data.entries ?? []).map((f: any) => ({
        id: f.path_lower || f.id,
        name: f.name,
        size: Number(f.size || 0),
        mimeType: f[".tag"] === "folder" ? "inode/directory" : "application/octet-stream",
        isFolder: f[".tag"] === "folder",
        downloadUrl: `https://content.dropboxapi.com/2/files/download`,
        provider: "dropbox",
        modified: f.server_modified,
      }));
    },
    []
  );

  // ---------- Actions ----------
  const handleChooseProvider = (provider: CloudProvider) => {
    setSelectedProvider(provider);
    setStep("connect");
    setError(null);
  };

  const handleOpenAuthUrl = async () => {
    if (!selectedProvider) return;
    const clientId = clientIds[selectedProvider!] || clientIdInputs[selectedProvider!];
    if (!clientId) {
      setError("Configure a Client ID in Settings → Cloud Imports first.");
      return;
    }
    setConnecting(true);
    try {
      const { verifier, challenge } = await pkcePair();
      pkce.current = { verifier, challenge };
      const url = buildAuthUrl(selectedProvider, clientId, challenge);
      try {
        const win = window.open(url, "_blank", "width=700,height=700");
        if (!win) throw new Error("popup blocked");
      } catch {
        // Fallback: show the URL so the user can open it manually.
        setError(`Open this URL to authorize, then paste the access token below:\n${url}`);
      }
    } catch (err: unknown) {
      logger.error("[CloudImport] OAuth URL build failed:", err);
      setError("Failed to build authorization URL.");
    } finally {
      setConnecting(false);
    }
  };

  const handleConnect = useCallback(async () => {
    if (!selectedProvider) return;
    const token = tokenInput.trim();
    if (!token) {
      setError("Paste an OAuth access token first.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const endpoint = providerValidateEndpoint(selectedProvider);
      let res: Response;
      if (selectedProvider === "dropbox") {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        res = await fetch(`${endpoint}?access_token=${token}`);
      }
      if (!res.ok) throw new Error(`Token validation failed: HTTP ${res.status}`);
      await res.json();

      setProvider(selectedProvider);
      setAccessToken(token);
      setStep("browse");
      setBreadcrumbs([{ name: "Root", id: null }]);
      setSelectedIds(new Set());
      setFiles([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to connect.";
      setError(msg);
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  }, [selectedProvider, tokenInput, setProvider, setAccessToken]);

  const handleSaveClientId = useCallback(async (p: CloudProvider) => {
    const value = clientIdInputs[p]?.trim();
    if (!value) {
      setError("Enter a Client ID.");
      return;
    }
    setClientId(p, value);
    setClientIdInputs({ ...clientIdInputs, [p]: value });
    toast.success(`${CLOUD_PROVIDER_LABELS[p]} Client ID saved`);
  }, [clientIdInputs, setClientId]);

  const handleBrowseFolder = useCallback(async (folderId: string | null, name: string) => {
    setListing(true);
    setError(null);
    try {
      const list = await listProviderFiles(provider!, accessToken!, folderId);
      setFiles(list);
      setBreadcrumbs((prev) => {
        if (folderId === null) return [{ name: "Root", id: null }];
        const exists = prev.find((b) => b.id === folderId);
        if (exists) return prev.slice(0, prev.indexOf(exists) + 1);
        return [...prev, { name, id: folderId }];
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to list files.";
      setError(msg);
      toast.error(msg);
    } finally {
      setListing(false);
    }
  }, [provider, accessToken, listProviderFiles]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    const all = new Set(files.map((f) => f.id));
    if (all.size === selectedIds.size && [...all].every((i) => selectedIds.has(i))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(all);
    }
  };

  // ---------- Import: stream remote file to temp, then upload to Telegram ----------
  const streamRemoteToTemp = useCallback(
    async (downloadUrl: string, headers: Map<string, string>, targetPath: string): Promise<void> => {
      let offset = 0;
      let first = true;
      // Truncate/create the temp file on the first chunk.
      for (;;) {
        const end = offset + CHUNK_SIZE - 1;
        const rawRes = await invoke<ArrayBuffer | Uint8Array | number[]>(
          "fetch_remote_range",
          {
            url: downloadUrl,
            start_byte: offset,
            end_byte: end,
            headers: Array.from(headers.entries()),
          }
        );
        let bytes: Uint8Array;
        if (rawRes instanceof Uint8Array) {
          bytes = rawRes;
        } else if (Array.isArray(rawRes)) {
          bytes = new Uint8Array(rawRes);
        } else {
          bytes = new Uint8Array(rawRes as ArrayBuffer);
        }
        if (bytes.length === 0) break;
        await invoke("write_file_chunk_raw", bytes, {
          headers: {
            "x-file-path-b64": uint8ToBase64(new TextEncoder().encode(targetPath)),
            "x-append": first ? "0" : "1",
          },
        });
        first = false;
        offset += bytes.length;
        if (bytes.length < CHUNK_SIZE) break;
      }
      // Finalize.
      await invoke("write_file_chunk", {
        path: targetPath,
        data: [],
        append: true,
        done: true,
        sync: true,
      });
    },
    []
  );

  const handleImportSelected = useCallback(async () => {
    const sel = files.filter((f) => selectedIds.has(f.id) && !f.isFolder);
    if (sel.length === 0) {
      setError("Select at least one file to import.");
      return;
    }
    const channelId = await getStorageChannelId(phoneNumber ?? "");
    if (!channelId) {
      setError("No Telegram storage channel initialised. Set one in Settings → Storage.");
      return;
    }
    setTotalToImport(sel.length);
    setImportedCount(0);
    setStep("importing");
    setError(null);

    const headers = new Map<string, string>([
      ["Authorization", `Bearer ${accessToken!}`],
    ]);

    for (const file of sel) {
      try {
        // Probe for size (Link Check equivalent) using the existing remote_upload probe.
        const { probe } = await probeRemoteUrl(file.downloadUrl, headers);
        const size = probe.size > 0 ? probe.size : file.size;

        const tempPath = `/tmp/teledrive-cloud-import-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}.dat`;
        await streamRemoteToTemp(file.downloadUrl, headers, tempPath);

        await uploadFileToTelegram(channelId, file.name, size, tempPath, "/");
        setImportedCount((n) => n + 1);
        toast.success(`Imported "${file.name}"`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Import failed.";
        logger.error(`[CloudImport] Failed to import ${file.name}:`, err);
        toast.error(`Failed to import "${file.name}": ${msg}`);
        setImportedCount((n) => n + 1);
      }
    }
    setStep("browse");
  }, [files, selectedIds, phoneNumber, accessToken, streamRemoteToTemp]);

  const handleDisconnect = useCallback(() => {
    clearConnection();
    setStep("provider");
    setSelectedProvider(null);
    setAccessToken(null);
    setFiles([]);
    setSelectedIds(new Set());
    setBreadcrumbs([{ name: "Root", id: null }]);
  }, [clearConnection]);

  // ---------- Rendering ----------
  const iconByProvider: Record<CloudProvider, React.ComponentType<{ className?: string }>> = {
    "google-drive": Upload,
    "google-photos": Image,
    onedrive: Play,
    dropbox: FileText,
  };

  const brandBadgeClass: Record<CloudProvider, string> = {
    "google-drive": "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    "google-photos": "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400",
    onedrive: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400",
    dropbox: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400",
  };

  const canConnect = Boolean(tokenInput.trim()) && Boolean(selectedProvider);
  const selectedCount = selectedIds.size;

  if (step === "provider") {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => {
        if (!open) onClose();
      }}>
        <DialogContent className="animate-dialog-in backdrop-blur-md bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_10px_25px_rgba(15,23,42,0.08)] p-6 sm:p-8 space-y-5 max-w-md w-full transition-all duration-200 ease-out">
          <DialogHeader>
            <DialogTitle>{t("cloudImport.title")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {t("cloudImport.subtitle")}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {CLOUD_PROVIDERS.map((p) => {
              const Icon = iconByProvider[p];
              const configured = Boolean(clientIds[p] || clientIdInputs[p]);
              return (
                <Button
                  key={p}
                  onClick={() => handleChooseProvider(p)}
                  className={cn(
                    "group flex h-auto min-h-[56px] w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-all duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer",
                    "bg-white hover:bg-slate-50/90 border border-slate-200/90 text-slate-900 shadow-sm hover:shadow-md dark:bg-slate-900 dark:hover:bg-slate-800/90 dark:border-slate-700/80 dark:text-slate-100"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 ease-out group-hover:scale-105",
                        brandBadgeClass[p]
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                    </span>
                    <span className="whitespace-nowrap text-sm font-semibold leading-none">
                      {CLOUD_PROVIDER_LABELS[p]}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {configured && (
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <ChevronRight className="h-4 w-4 opacity-70 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                  </span>
                </Button>
              );
            })}
          </div>
          <div className="border-t border-slate-200/60 dark:border-white/[0.06] pt-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              {t("cloudImport.configureClientIds")}
            </p>
            <Button variant="outline" size="sm" onClick={() => onClose()} className="w-full">
              {t("cloudImport.openSettings")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) onClose();
    }}>
      <DialogContent showCloseButton={false} className="animate-dialog-in backdrop-blur-md bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_10px_25px_rgba(15,23,42,0.08)] p-0 sm:p-0 max-w-lg w-full max-h-[90vh] flex flex-col transition-all duration-200 ease-out">
        <DialogHeader className="px-6 sm:px-8 pb-1">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (step === "connect") setStep("provider");
                  else onClose();
                }}
                className="h-9 w-9 shrink-0 rounded-full"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <DialogTitle className="truncate text-sm font-semibold">
                {step === "connect"
                  ? `${CLOUD_PROVIDER_LABELS[selectedProvider!]} • ${t("cloudImport.connect")}`
                  : step === "browse"
                  ? `${CLOUD_PROVIDER_LABELS[provider!]} • ${t("cloudImport.selectFiles")}`
                  : t("cloudImport.importing")}
              </DialogTitle>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {step === "browse" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDisconnect}
                  className="h-9 px-3 text-xs rounded-full"
                >
                  {t("cloudImport.disconnect")}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label={t("actions.close", { defaultValue: "Close" })}
                className="h-9 w-9 shrink-0 rounded-full"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          {error && (
            <div className="mb-4 p-3 rounded-xl border border-rose-200/60 dark:border-rose-500/20 bg-rose-50 dark:bg-rose-950/20 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto h-6 w-6 p-0 text-rose-500"
                onClick={() => setError(null)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          {step === "connect" && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl border border-slate-200/60 dark:border-white/[0.06] bg-[#F0F4F9] dark:bg-[#060709]">
                <div className="flex items-center gap-2 mb-2">
                  <Link className="h-4 w-4 text-[#0B57D0] dark:text-[#8ab4f8]" />
                  <span className="text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]">
                    {t("cloudImport.clientId", { provider: CLOUD_PROVIDER_LABELS[selectedProvider!] })}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={clientIdInputs[selectedProvider!] ?? ""}
                    onChange={(e) => setClientIdInputs({ ...clientIdInputs, [selectedProvider!]: e.target.value })}
                    placeholder={t("cloudImport.clientIdPlaceholder")}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-white/[0.12] dark:bg-[#0c0d0f]"
                  />
                  <Button size="sm" onClick={() => handleSaveClientId(selectedProvider!)} disabled={connecting}>
                    {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("cloudImport.save")}
                  </Button>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  {t("cloudImport.clientIdHint")}
                </p>
              </div>

              <div className="space-y-3">
                <Button
                  onClick={handleOpenAuthUrl}
                  disabled={!clientIds[selectedProvider!] && !clientIdInputs[selectedProvider!]}
                  className="w-full text-sm"
                >
                  {connecting ? (
                    <span className="flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("cloudImport.openingAuth")}</span>
                  ) : (
                    <span className="flex items-center gap-2"><Link className="h-4 w-4" /> {t("cloudImport.connectOAuth")}</span>
                  )}
                </Button>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  {t("cloudImport.oauthHint")}
                </p>

                <div className="border-t border-slate-200/40 dark:border-white/[0.04] pt-4 space-y-3">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t("cloudImport.pasteToken")}
                  </p>
                  <Input
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={t("cloudImport.tokenPlaceholder")}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-white/[0.12] dark:bg-[#0c0d0f]"
                    disabled={connecting}
                  />
                  <Button
                    onClick={handleConnect}
                    disabled={!canConnect || connecting}
                    className="w-full text-sm"
                  >
                    {connecting ? t("cloudImport.validating") : t("cloudImport.connect")}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === "browse" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Folder className="h-4 w-4 text-slate-400" />
                  <span className="text-sm font-medium text-foreground">
                    {breadcrumbs.map((b, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && <span className="text-xs text-slate-400 mx-1">›</span>}
                        <span
                          onClick={() => handleBrowseFolder(b.id, b.name)}
                          className="text-sm text-[#0B57D0] dark:text-[#8ab4f8] hover:underline cursor-pointer"
                        >
                          {b.name}
                        </span>
                      </React.Fragment>
                    ))}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedCount > 0 ? `${selectedCount} ${t("cloudImport.selected")}` : `${files.length} ${t("cloudImport.items")}`}
                  </span>
                  <Button size="sm" onClick={handleSelectAll} className="text-xs px-2">
                    {selectedCount === files.length && files.length > 0 ? t("cloudImport.selectNone") : t("cloudImport.selectAll")}
                  </Button>
                  <Button
                    size="sm"
                    disabled={selectedCount === 0}
                    onClick={handleImportSelected}
                    className="text-xs bg-[#0B57D0] text-white hover:bg-[#1a73e8] dark:bg-[#004A77] dark:hover:bg-[#1a73e8] px-3"
                  >
                    {t("cloudImport.importSelected")}
                  </Button>
                </div>
              </div>

              {listing && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0B57D0] dark:text-[#8ab4f8]" />
                </div>
              )}

              {!listing && files.length === 0 && (
                <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400 dark:text-slate-500 text-sm">
                  <Cloud className="h-6 w-6 mb-2 opacity-50" />
                  <p>{t("cloudImport.noFiles")}</p>
                </div>
              )}

              {!listing && files.length > 0 && (
                <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] shadow-xs overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/60 dark:border-white/[0.06] bg-[#F0F4F9]/60 dark:bg-[#060709]/60">
                        <th className="h-10 px-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 w-8"></th>
                        <th className="h-10 px-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {t("cloudImport.name")}
                        </th>
                        <th className="h-10 px-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {t("cloudImport.size")}
                        </th>
                        <th className="h-10 px-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {t("cloudImport.type")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                      {files.map((f) => {
                        const selected = selectedIds.has(f.id);
                        return (
                          <tr
                            key={f.id}
                            onClick={(e) => {
                              if ((e.target as HTMLElement).closest("input")) return;
                              handleToggleSelect(f.id);
                            }}
                            className={cn(
                              "hover:bg-slate-50 dark:hover:bg-white/5 transition-colors",
                              selected && "bg-[#C2E7FF]/50 dark:bg-[#004A77]/20"
                            )}
                          >
                            <td className="h-10 px-4">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleToggleSelect(f.id);
                                }}
                                className="w-4 h-4 rounded text-[#0B57D0] focus:ring-[#0B57D0]"
                              />
                            </td>
                            <td className="h-10 px-4">
                              <div className="flex items-center gap-2">
                                {f.isFolder ? (
                                  <Folder className="h-4 w-4 text-amber-500 dark:text-amber-400 shrink-0" />
                                ) : (
                                  <div className="h-4 w-4 rounded flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-800">
                                    {f.mimeType.startsWith("image") ? (
                                      <Image className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                                    ) : f.mimeType.startsWith("video") ? (
                                      <Play className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                                    ) : (
                                      <FileText className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                                    )}
                                  </div>
                                )}
                                <span className="truncate block min-w-0">{f.name}</span>
                              </div>
                            </td>
                            <td className="h-10 px-4 text-slate-500 dark:text-slate-400">
                              {f.isFolder ? "—" : fileSize(f.size)}
                            </td>
                            <td className="h-10 px-4 text-slate-500 dark:text-slate-400 text-xs capitalize">
                              {f.isFolder ? t("cloudImport.folder") : f.mimeType.split("/")[0]}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {step === "importing" && (
            <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
              <div className="h-12 w-12 rounded-full bg-[#0B57D0]/10 dark:bg-[#004A77]/20 flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#0B57D0] dark:text-[#8ab4f8]" />
              </div>
              <p className="text-sm font-medium text-foreground">
                {t("cloudImport.importingFiles", { current: importedCount, total: totalToImport })}
              </p>
              <Button variant="outline" size="sm" onClick={onClose}>
                {t("cloudImport.done")}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function fileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

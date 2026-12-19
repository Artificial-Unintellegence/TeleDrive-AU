import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useFileStore } from "@/stores/fileStore";
import { cacheFileOffline, getOfflineFilePath } from "@/lib/storage/offlineStorage";
import { TeleFile } from "@/lib/types";

export interface WebDavStatus {
  active: boolean;
  port: number;
  target: string | null;
  url: string | null;
}

export async function syncWebDavCatalog(files: TeleFile[]): Promise<void> {
  const entries = await Promise.all(
    files
      .filter((f) => !f.trashed)
      .map(async (f) => {
        const isDir = f.mime === "inode/directory" || f.mime === "application/x-directory";
        const base = f.folderPath === "/" ? "" : f.folderPath.replace(/\/$/, "");
        const path = `${base}/${f.name}`.replace(/\/+/g, "/");
        const local_path = !isDir && f.offline ? await getOfflineFilePath(f.id) : null;
        return {
          id: f.id,
          name: f.name,
          path,
          is_dir: isDir,
          size: f.size || 0,
          mime: f.mime || "application/octet-stream",
          modified_ms: f.uploadedAt || 0,
          local_path,
        };
      })
  );
  await invoke("webdav_sync_catalog", { entries });
}

let listenerBound = false;

export function ensureWebDavHydrationListener(): void {
  if (listenerBound) return;
  listenerBound = true;
  void listen<{ id: string; name: string }>("webdav-hydrate-file", async (ev) => {
    const f = useFileStore.getState().files.find((x) => x.id === ev.payload.id);
    if (!f) return;
    await cacheFileOffline(f.channelId, f.messageId, f.id);
    const localPath = await getOfflineFilePath(f.id);
    await invoke("webdav_provide_file", { id: f.id, localPath });
  });
}

export async function mountSystemDrive(driveLetter = "T"): Promise<WebDavStatus> {
  ensureWebDavHydrationListener();
  await syncWebDavCatalog(useFileStore.getState().files);
  return invoke<WebDavStatus>("webdav_mount_drive", { driveLetter });
}

export async function unmountSystemDrive(): Promise<void> {
  await invoke("webdav_unmount_drive");
}

export async function getSystemDriveStatus(): Promise<WebDavStatus> {
  return invoke<WebDavStatus>("webdav_status");
}

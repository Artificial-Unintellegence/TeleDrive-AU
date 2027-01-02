import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CloudProvider = "google-drive" | "google-photos" | "onedrive" | "dropbox";

export const CLOUD_PROVIDERS: CloudProvider[] = [
  "google-drive",
  "google-photos",
  "onedrive",
  "dropbox",
];

export const CLOUD_PROVIDER_LABELS: Record<CloudProvider, string> = {
  "google-drive": "Google Drive",
  "google-photos": "Google Photos",
  onedrive: "OneDrive",
  dropbox: "Dropbox",
};

interface CloudImportState {
  // OAuth Client IDs configured in Settings -> Cloud Imports (persisted).
  clientIds: Record<CloudProvider, string>;
  setClientId: (provider: CloudProvider, clientId: string) => void;

  // Live session (not persisted — token lives only for this session).
  provider: CloudProvider | null;
  accessToken: string | null;
  setProvider: (provider: CloudProvider | null) => void;
  setAccessToken: (accessToken: string | null) => void;
  clearConnection: () => void;
}

const EMPTY_CLIENT_IDS: Record<CloudProvider, string> = {
  "google-drive": "",
  "google-photos": "",
  onedrive: "",
  dropbox: "",
};

export const useCloudImportStore = create<CloudImportState>()(
  persist(
    (set) => ({
      clientIds: { ...EMPTY_CLIENT_IDS },
      setClientId: (provider, clientId) =>
        set((state) => ({
          clientIds: { ...state.clientIds, [provider]: clientId },
        })),
      provider: null,
      accessToken: null,
      setProvider: (provider) => set({ provider }),
      setAccessToken: (accessToken) => set({ accessToken }),
      clearConnection: () => set({ provider: null, accessToken: null }),
    }),
    {
      name: "teledrive-cloud-import-storage",
      // Only client IDs survive a restart; the OAuth token is session-only.
      partialize: (state) => ({ clientIds: state.clientIds }),
    }
  )
);

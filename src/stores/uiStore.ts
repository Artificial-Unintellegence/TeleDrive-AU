import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Multi-device sync poll interval in milliseconds (0 = Manual only). */
export type SyncIntervalMs = 0 | 15000 | 30000 | 60000 | 300000;

export interface SavedFilter {
  id: string;
  name: string;
  filterType?: string;
  dateRange?: string;
  sizeRange?: string;
  tag?: string;
  colorLabel?: string;
}

interface UIState {
  viewMode: "grid" | "list";
  theme: "light" | "dark" | "system";
  sidebarOpen: boolean;
  sortBy: string;
  filterType: string;
  syncIntervalMs: SyncIntervalMs;
  /** Show desktop notifications when background uploads finish/fail. */
  notificationsEnabled: boolean;
  /** Days to keep trashed items before auto-purging (0 disables auto-purge). */
  trashAutoPurgeDays: number;
  /** User-defined saved filter presets. */
  savedFilters: SavedFilter[];
  setViewMode: (viewMode: "grid" | "list") => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSortBy: (sortBy: string) => void;
  setFilterType: (filterType: string) => void;
  setSyncIntervalMs: (syncIntervalMs: SyncIntervalMs) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setTrashAutoPurgeDays: (days: number) => void;
  addSavedFilter: (filter: Omit<SavedFilter, "id">) => void;
  removeSavedFilter: (id: string) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      viewMode: "grid",
      theme: "system",
      sidebarOpen: false,
      sortBy: "name_asc",
      filterType: "All",
      syncIntervalMs: 30000,
      notificationsEnabled: false,
      trashAutoPurgeDays: 30,
      savedFilters: [],
      setViewMode: (viewMode) => set({ viewMode }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setSortBy: (sortBy) => set({ sortBy }),
      setFilterType: (filterType) => set({ filterType }),
      setSyncIntervalMs: (syncIntervalMs) => set({ syncIntervalMs }),
      setNotificationsEnabled: (notificationsEnabled) =>
        set({ notificationsEnabled }),
      setTrashAutoPurgeDays: (trashAutoPurgeDays) =>
        set({ trashAutoPurgeDays: Math.max(0, Math.round(trashAutoPurgeDays)) }),
      addSavedFilter: (filter) =>
        set((state) => ({
          savedFilters: [
            ...state.savedFilters,
            { ...filter, id: Math.random().toString(36).slice(2, 10) },
          ],
        })),
      removeSavedFilter: (id) =>
        set((state) => ({
          savedFilters: state.savedFilters.filter((f) => f.id !== id),
        })),
    }),
    {
      name: "teledrive-ui-storage",
    }
  )
);

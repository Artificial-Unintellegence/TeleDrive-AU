import React from "react";
import { useTranslation } from "react-i18next";
import {
  FolderOpen,
  Star,
  FileCheck,
  Trash2,
  Archive,
  Shield,
  Upload,
  FolderPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface EmptyStateProps {
  mode: "drive" | "starred" | "recent" | "trash" | "archived" | "search" | "backups";
  folderPath?: string;
  searchQuery?: string;
  onUploadFiles?: () => void;
  onCreateFolder?: () => void;
}

type EmptyMode = EmptyStateProps["mode"];

const EMPTY_STATE_FALLBACKS: Record<EmptyMode, { title: string; subtitle: string }> = {
  drive: {
    title: "Your drive is empty",
    subtitle: "Upload files or create folders to get started.",
  },
  starred: {
    title: "No starred files",
    subtitle: "Add stars to files you want to find easily later.",
  },
  recent: {
    title: "No recent files",
    subtitle: "Files you've recently viewed or uploaded will appear here.",
  },
  trash: {
    title: "Trash is empty",
    subtitle: "Items moved to the trash will show up here.",
  },
  archived: {
    title: "No archived files",
    subtitle: "Archive files you want to keep but don't need in your main drive.",
  },
  search: {
    title: "No search results",
    subtitle: "We couldn't find any items matching your search.",
  },
  backups: {
    title: "No backups yet",
    subtitle: "Choose a folder in Settings → Device Backup, then run a backup.",
  },
};

const MODE_ICONS: Record<EmptyMode, React.ComponentType<{ className?: string }>> = {
  drive: FolderOpen,
  starred: Star,
  recent: FileCheck,
  trash: Trash2,
  archived: Archive,
  search: FolderOpen,
  backups: Shield,
};

export const EmptyState = React.memo(function EmptyState({
  mode,
  searchQuery = "",
  onUploadFiles,
  onCreateFolder,
}: EmptyStateProps) {
  const { t } = useTranslation("files");
  const fallback = EMPTY_STATE_FALLBACKS[mode] ?? EMPTY_STATE_FALLBACKS.drive;
  const Icon = MODE_ICONS[mode] ?? FolderOpen;

  const title =
    mode === "search"
      ? t("browser.emptyState.search.title", {
          query: searchQuery,
          defaultValue: fallback.title,
        })
      : t(`browser.emptyState.${mode}.title`, { defaultValue: fallback.title });

  const subtitle =
    mode === "search"
      ? t("browser.emptyState.search.subtitle", {
          query: searchQuery,
          defaultValue: fallback.subtitle,
        })
      : t(`browser.emptyState.${mode}.subtitle`, { defaultValue: fallback.subtitle });

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-8 text-center max-w-md mx-auto select-none animate-slide-up-fade">
      <div className="relative mb-5 sm:mb-6">
        <div className="absolute inset-0 bg-indigo-500/20 dark:bg-indigo-600/20 blur-2xl rounded-full scale-150 animate-pulse pointer-events-none" />
        <div className="relative p-5 sm:p-6 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.08)] transition-all duration-200 ease-out hover:-translate-y-0.5">
          <Icon className="h-10 w-10 sm:h-12 sm:w-12 text-indigo-400 dark:text-indigo-300 stroke-[1.5]" />
        </div>
      </div>

      <h3 className="text-base sm:text-lg font-semibold text-indigo-600 dark:text-indigo-300 mb-1.5 tracking-tight">
        {title}
      </h3>

      <p className="text-sm sm:text-base text-slate-500/70 dark:text-slate-300/70 mb-6 leading-relaxed max-w-xs">
        {subtitle}
      </p>

      {mode === "drive" && (onUploadFiles || onCreateFolder) && (
        <div className="flex flex-wrap gap-2.5 sm:gap-3 justify-center">
          {onUploadFiles && (
            <Button
              onClick={onUploadFiles}
              className="rounded-full bg-indigo-500 hover:bg-indigo-600 dark:bg-indigo-400 dark:hover:bg-indigo-300 text-white dark:text-[#003258] font-semibold px-5 h-10 text-xs sm:text-sm shadow-lg cursor-pointer active:scale-95 transition-all"
            >
              <Upload className="mr-2 h-4 w-4" />
              {t("browser.emptyState.uploadFiles", "Upload Files")}
            </Button>
          )}
          {onCreateFolder && (
            <Button
              variant="outline"
              onClick={onCreateFolder}
              className="rounded-full font-semibold px-4.5 h-10 text-xs sm:text-sm border-indigo-500 dark:border-indigo-400 bg-indigo-500/10 dark:bg-indigo-600/20 text-indigo-400 dark:text-indigo-300 hover:bg-indigo-500/20 dark:hover:bg-indigo-400/30 active:scale-95 transition-all"
            >
              <FolderPlus className="mr-2 h-4 w-4" />
              {t("browser.emptyState.newFolder", "New Folder")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
});

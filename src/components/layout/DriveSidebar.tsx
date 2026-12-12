import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Cloud, Settings } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { NewActionButton } from "./NewActionButton";
import { cn } from "@/lib/utils";

interface DriveSidebarProps {
  navItems: Array<{
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    path: string;
    badge: number | null;
    dropTarget: string | null;
  }>;
  formattedUsedSize: string;
  isMobile: boolean;
  isTouchInput?: boolean;
  setSidebarOpen: (open: boolean) => void;
  draggedItemIds: string[];
  actionableSidebarPaths: Set<string>;
  sidebarDragOverPath: string | null;
  setSidebarDragOverPath: (path: string | null) => void;
  handleSidebarDragOver: (e: React.DragEvent, path: string) => void;
  handleSidebarDragEnter: (e: React.DragEvent, path: string) => void;
  handleSidebarDragLeave: (e: React.DragEvent) => void;
  handleSidebarDrop: (e: React.DragEvent, path: string) => void;
  onImportCloud?: () => void;
}

/**
 * Enhanced Google Drive-style Sidebar with:
 * - Rounded pill navigation (My Drive, Recent, Starred, Remote Transfers, Trash, Backups, Settings)
 * - + New primary action button with dropdown (New Folder, Upload File, Upload Folder; cloud imports live in Import from Cloud)
 * - Telegram Cloud status card with Artificial-Unintellegence badge at bottom
 */
export const DriveSidebar = React.memo(function DriveSidebar({
  navItems,
  formattedUsedSize,
  isMobile,
  isTouchInput = false,
  setSidebarOpen,
  draggedItemIds,
  actionableSidebarPaths,
  sidebarDragOverPath,
  setSidebarDragOverPath,
  handleSidebarDragOver,
  handleSidebarDragEnter,
  handleSidebarDragLeave,
  handleSidebarDrop,
  onImportCloud,
}: DriveSidebarProps) {
  const location = useLocation();
  const { t } = useTranslation("drive");

  // Brand badge text
  const builtByLabel = t("sidebar.builtBy", "Built by Artificial-Unintellegence");

  return (
    <div className="flex flex-col h-full bg-background select-none">
      {/* Google Drive "+ New" button — Desktop only (Mobile uses the FAB in DriveLayout) */}
      {!isMobile && (
        <div className="px-4 pt-3 pb-3">
          <NewActionButton className="border-indigo-500/40 dark:border-indigo-500/20 hover:bg-indigo-500/10 dark:hover:bg-indigo-500/5 hover:shadow-lg hover:shadow-indigo-500/20 dark:hover:shadow-indigo-500/40 transition-all duration-200" />
        </div>
      )}

      {/* Navigation items: Google Drive full-rounded pills */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            location.pathname === item.path ||
            (item.path === "/drive/my-drive" && location.pathname.startsWith("/drive/folder/")) ||
            (item.path === "/drive/backups" && location.pathname.startsWith("/drive/backups"));
          const isCloudImport = item.path === "/drive/cloud-import";
          return (
            <Link
              key={item.label}
              to={item.path}
              onClick={(e) => {
                if (isCloudImport) {
                  e.preventDefault();
                  onImportCloud?.();
                  if (isMobile) setSidebarOpen(false);
                  return;
                }
                if (isMobile) setSidebarOpen(false);
              }}
              onDragOver={(e) => handleSidebarDragOver(e, item.path)}
              onDragEnter={(e) => handleSidebarDragEnter(e, item.path)}
              onDragLeave={handleSidebarDragLeave}
              onDrop={(e) => handleSidebarDrop(e, item.path)}
              onMouseEnter={() => {
                if (draggedItemIds.length > 0 && actionableSidebarPaths.has(item.path)) {
                  setSidebarDragOverPath(item.path);
                }
              }}
              onMouseLeave={() => {
                if (draggedItemIds.length > 0 && sidebarDragOverPath === item.path) {
                  setSidebarDragOverPath(null);
                }
              }}
              data-drop-target={item.dropTarget ?? undefined}
              className={cn(
                "flex items-center gap-3.5 px-4 rounded-full text-sm font-medium transition-colors select-none cursor-pointer",
                isMobile || isTouchInput ? "h-11" : "h-11 sm:h-10",
                isActive
                  ? "bg-indigo-600/90 text-white font-semibold shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.08)] dark:bg-indigo-500/80 dark:shadow-indigo-500/30 outline outline-2 outline-indigo-500/10 hover:bg-indigo-600/95 dark:hover:bg-indigo-600/75 active:scale-[0.98] transition-all duration-200 ease-out"
                  : sidebarDragOverPath === item.path
                  ? "bg-indigo-500/50 text-[#001d35] dark:bg-indigo-500/40 dark:text-[#c2e7ff]"
                  : "text-[#444746] dark:text-[#c4c746] hover:bg-[var(--muted)] dark:hover:bg-[var(--muted-two)] hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.08)] active:scale-[0.98] transition-all duration-200 ease-out"
              )}
            >
              <Icon
                className={cn(
                  "h-5 w-5 sm:h-4.5 sm:w-4.5 shrink-0",
                  isActive
                    ? "text-[#001d35] dark:text-[#c2e7ff]"
                    : "text-[#444746] dark:text-[#c4c746]"
                )}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="text-[11px] font-semibold opacity-70 px-1.5 py-0.5 rounded-full">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}

        {/* Settings item in mobile drawer */}
        {isMobile && (
          <div className="pt-2 mt-2 border-t border-slate-200/50 dark:border-white/[0.04]">
            <Link
              to="/settings"
              onClick={() => setSidebarOpen(false)}
              className={cn(
                "flex items-center gap-3.5 px-4 h-11 rounded-full text-sm font-medium transition-colors select-none cursor-pointer",
                location.pathname === "/settings"
                  ? "bg-indigo-600/70 text-white dark:bg-indigo-600/80"
                  : "text-[#444746] dark:text-[#c4c746] hover:bg-[var(--muted)] dark:hover:bg-[var(--muted-two)]"
              )}
            >
              <Settings className="h-5 w-5 shrink-0 text-[#444746] dark:text-[#c4c746]" />
              <span className="flex-1 truncate">{t("nav.settings") ?? "Settings"}</span>
            </Link>
          </div>
        )}
      </nav>

      {/* Storage panel: Google Drive Cloud Storage meter */}
      <div className="px-4 pb-[max(var(--safe-area-bottom,0px),20px)] pt-3.5 space-y-2.5 select-none border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-black/30 backdrop-blur-md rounded-2xl mx-2 mb-2 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.08)] transition-all duration-200 ease-out">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#444746] dark:text-[#c4c746]">
          <Cloud className="h-4.5 w-4.5 text-indigo-600 dark:text-[#a8c7fa]" />
          <span>{t("sidebar.storage", "Storage")}</span>
        </div>

        {/* Google style linear progress bar */}
        <div className="w-full h-1 bg-[#e0e2ec] dark:bg-[#161719] rounded-full overflow-hidden">
          <div className="h-full bg-indigo-600 dark:bg-[#a8c7fa] rounded-full w-2" />
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-[#444746] dark:text-[#c4c746]">
            <Trans
              t={t}
              i18nKey="sidebar.usedOfUnlimited"
              defaults="{{size}} of unlimited"
              values={{ size: formattedUsedSize }}
              components={{ strong: <strong className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]" /> }}
            />
          </span>
          <span className="text-[11px] text-indigo-600 dark:text-[#a8c7fa] font-medium">
            {t("sidebar.telegramCloudStorage", "Telegram Cloud Storage")}
          </span>
        </div>
      </div>

      {/* Brand badge footer — always visible, marks the app as By Artificial-Unintellegence */}
      <div className="px-4 pb-[max(var(--safe-area-bottom,0px),12px)] pt-2 border-t border-slate-200/50 dark:border-white/[0.04] text-center text-xs select-none">
        <span className="text-[#666666] dark:text-[#888888]">
          {builtByLabel}
        </span>
      </div>
    </div>
  );
});

interface CommandPaletteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFile?: (file: TeleFile) => void;
}

export function CommandPaletteDialog({
  open,
  onOpenChange,
  onOpenFile,
}: CommandPaletteDialogProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const navigate = useNavigate();
  const files = useFileStore((s) => s.files);
  const setCurrentFolder = useFileStore((s) => s.setCurrentFolder);
  const { isDark, toggleDarkMode } = useDarkMode();

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
    }
  }, [open]);

  const actions = useMemo(
    () => [
      { id: "act-drive", label: "Go to My Drive", icon: HardDrive, run: () => navigate("/drive/my-drive") },
      { id: "act-recent", label: "Go to Recent Files", icon: Clock, run: () => navigate("/drive/recent") },
      { id: "act-starred", label: "Go to Starred", icon: Star, run: () => navigate("/drive/starred") },
      { id: "act-backups", label: "Go to Backups", icon: DatabaseBackup, run: () => navigate("/drive/backups") },
      { id: "act-trash", label: "Go to Trash", icon: Trash2, run: () => navigate("/drive/trash") },
      { id: "act-settings", label: "Open Settings", icon: Settings, run: () => navigate("/drive/settings") },
      {
        id: "act-import",
        label: "Import from Cloud (GDrive / OneDrive / Dropbox)",
        icon: CloudDownload,
        run: () => window.dispatchEvent(new CustomEvent("teledrive-open-cloud-import")),
      },
      {
        id: "act-theme",
        label: isDark ? "Switch to Light Mode" : "Switch to Dark Mode",
        icon: isDark ? Sun : Moon,
        run: () => toggleDarkMode(),
      },
    ],
    [navigate, isDark, toggleDarkMode]
  );

  const q = query.trim().toLowerCase();
  const matchedActions = useMemo(
    () => (q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions.slice(0, 5)),
    [actions, q]
  );
  const matchedFiles = useMemo(() => {
    const active = files.filter((f) => !f.trashed);
    if (!q) return active.slice(0, 6);
    return active
      .filter((f) => f.name.toLowerCase().includes(q) || (f.folderPath || "").toLowerCase().includes(q))
      .slice(0, 12);
  }, [files, q]);

  const totalItems = matchedActions.length + matchedFiles.length;
  const triggerItem = (idx: number) => {
    if (idx < matchedActions.length) {
      matchedActions[idx].run();
      onOpenChange(false);
      return;
    }
    const f = matchedFiles[idx - matchedActions.length];
    if (!f) return;
    const isDir = f.mime === "inode/directory" || f.mime === "application/x-directory";
    if (isDir) {
      const nextPath = `${f.folderPath === "/" ? "" : f.folderPath}/${f.name}`;
      setCurrentFolder(nextPath);
      navigate("/drive/my-drive");
    } else if (onOpenFile) {
      onOpenFile(f);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl w-[94vw] p-0 gap-0 rounded-2xl overflow-hidden bg-white/95 dark:bg-[#111214]/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.08] shadow-2xl">
        <div className="flex items-center gap-2.5 px-4 border-b border-slate-200/70 dark:border-white/[0.06]">
          <Search className="h-4 w-4 text-sky-500 shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => (totalItems ? (i + 1) % totalItems : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => (totalItems ? (i - 1 + totalItems) % totalItems : 0));
              } else if (e.key === "Enter" && totalItems > 0) {
                e.preventDefault();
                triggerItem(activeIdx);
              }
            }}
            placeholder="Search files, synced channels, or actions..."
            className="border-0 focus-visible:ring-0 h-12 text-sm bg-transparent px-0"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-[#747775]">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {matchedActions.map((act, idx) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => triggerItem(idx)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                  activeIdx === idx
                    ? "bg-[#e9eef6] dark:bg-[#1f2124] text-[#0b57d0] dark:text-[#a8c7fa]"
                    : "text-[#1f1f1f] dark:text-[#e3e3e3] hover:bg-[#f0f4f9] dark:hover:bg-[#1a1c1f]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{act.label}</span>
              </button>
            );
          })}
          {matchedFiles.map((f, fIdx) => {
            const idx = matchedActions.length + fIdx;
            const isDir = f.mime === "inode/directory" || f.mime === "application/x-directory";
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => triggerItem(idx)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-left cursor-pointer ${
                  activeIdx === idx
                    ? "bg-[#e9eef6] dark:bg-[#1f2124]"
                    : "hover:bg-[#f0f4f9] dark:hover:bg-[#1a1c1f]"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                  {isDir ? <FolderIcon className="h-4 w-4 shrink-0" /> : <FileIcon mime={f.mime} name={f.name} className="h-4 w-4 shrink-0" />}
                  <span className="truncate">{f.name}</span>
                </span>
                <span className="text-[10px] font-mono text-[#747775] truncate max-w-[140px]">
                  {f.folderPath || "/"}
                </span>
              </button>
            );
          })}
          {totalItems === 0 && (
            <div className="py-8 text-center text-xs text-[#747775]">No matching files or commands</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

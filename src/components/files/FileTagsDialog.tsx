import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TeleFile, FileColorLabel } from "@/lib/types";
import { useFileActions } from "@/hooks/useFileActions";
import { Tag, X, Check, Palette } from "lucide-react";
import { cn } from "@/lib/utils";

const COLOR_OPTIONS: Array<{
  value: FileColorLabel;
  label: string;
  swatch: string;
}> = [
  { value: "red", label: "Red", swatch: "bg-red-500" },
  { value: "orange", label: "Orange", swatch: "bg-orange-500" },
  { value: "yellow", label: "Yellow", swatch: "bg-yellow-400" },
  { value: "green", label: "Green", swatch: "bg-emerald-500" },
  { value: "blue", label: "Blue", swatch: "bg-blue-500" },
  { value: "purple", label: "Purple", swatch: "bg-violet-500" },
  { value: "gray", label: "Gray", swatch: "bg-slate-400" },
];

interface FileTagsDialogProps {
  file: TeleFile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FileTagsDialog({ file, open, onOpenChange }: FileTagsDialogProps) {
  const { updateFileAppearance } = useFileActions();
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [colorLabel, setColorLabel] = useState<FileColorLabel | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !file) return;
    setTags(Array.isArray(file.tags) ? [...file.tags] : []);
    setColorLabel(file.colorLabel);
    setDraft("");
  }, [open, file?.id, file?.tags, file?.colorLabel]);

  if (!file) return null;

  const addDraftTags = () => {
    const pieces = draft
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setTags((prev) => {
      const seen = new Set(prev.map((t) => t.toLowerCase()));
      const next = [...prev];
      for (const piece of pieces) {
        const key = piece.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(piece.slice(0, 40));
      }
      return next.slice(0, 30);
    });
    setDraft("");
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleSave = async () => {
    if (!file) return;
    const pending = draft.trim();
    let finalTags = tags;
    if (pending) {
      const pieces = pending
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const seen = new Set(tags.map((t) => t.toLowerCase()));
      finalTags = [...tags];
      for (const piece of pieces) {
        const key = piece.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        finalTags.push(piece.slice(0, 40));
      }
    }
    setSaving(true);
    try {
      await updateFileAppearance(file.id, {
        tags: finalTags,
        colorLabel: colorLabel ?? null,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md w-[94vw] rounded-2xl p-6 bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/[0.08]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            <Tag className="h-5 w-5 text-sky-500 shrink-0" />
            <span className="truncate">Labels for &ldquo;{file.name}&rdquo;</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <label className="text-xs font-medium text-[#444746] dark:text-[#c4c7c5]">
              Tags
            </label>
            <div className="flex flex-wrap gap-1.5 min-h-8">
              {tags.length === 0 && (
                <span className="text-[11px] text-[#747775] dark:text-[#8e918f] self-center">
                  No tags yet. Add a tag below.
                </span>
              )}
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-[#e8f0fe] dark:bg-[#1f2a3a] text-[#0b57d0] dark:text-[#a8c7fa] px-2.5 py-1 text-[11px] font-medium"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="hover:text-red-500 cursor-pointer"
                    aria-label={`Remove tag ${tag}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addDraftTags();
                  }
                }}
                placeholder="Add a tag and press Enter"
                maxLength={40}
                className="h-9 text-xs rounded-lg"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addDraftTags}
                disabled={!draft.trim()}
                className="h-9 px-3 rounded-lg text-xs cursor-pointer"
              >
                Add
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#444746] dark:text-[#c4c7c5]">
              <Palette className="h-3.5 w-3.5" />
              Color label
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setColorLabel(undefined)}
                className={cn(
                  "h-7 px-2.5 rounded-full border text-[11px] font-medium cursor-pointer transition-colors",
                  !colorLabel
                    ? "border-[#0b57d0] bg-[#e8f0fe] dark:bg-[#1f2a3a] text-[#0b57d0] dark:text-[#a8c7fa]"
                    : "border-slate-200 dark:border-white/10 text-[#444746] dark:text-[#c4c7c5] hover:bg-slate-50 dark:hover:bg-white/[0.05]"
                )}
              >
                None
              </button>
              {COLOR_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  onClick={() => setColorLabel(option.value)}
                  className={cn(
                    "h-7 w-7 rounded-full flex items-center justify-center cursor-pointer transition-transform",
                    option.swatch,
                    colorLabel === option.value
                      ? "ring-2 ring-offset-2 ring-[#0b57d0] dark:ring-[#a8c7fa] dark:ring-offset-[#141518] scale-105"
                      : "hover:scale-105 opacity-85"
                  )}
                >
                  {colorLabel === option.value && (
                    <Check className="h-3.5 w-3.5 text-white" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 rounded-lg text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="h-9 px-4 rounded-lg text-xs cursor-pointer"
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

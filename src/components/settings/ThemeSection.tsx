import { useRef, useState } from "react";
import { Palette, Upload, Download, RotateCcw, Sun, Moon, Monitor, Check } from "lucide-react";
import { toast } from "sonner";
import { useUIStore } from "@/stores/uiStore";
import { Button } from "@/components/ui/button";
import { applyCustomTheme, loadCustomTheme, THEME_PRESETS, type CustomThemeConfig } from "@/lib/theme/customTheme";

const DEFAULT_CFG: CustomThemeConfig = {
  name: "Custom Theme",
  primary: "#0b57d0",
  background: "#0b0d12",
  surface: "#11141c",
  card: "#161a24",
  foreground: "#f8fafc",
  border: "#262c3a",
  radius: "0.75rem",
};

export default function ThemeSection() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cfg, setCfg] = useState<CustomThemeConfig>(() => loadCustomTheme() || DEFAULT_CFG);
  const [activeName, setActiveName] = useState<string>(() => loadCustomTheme()?.name || "Aero Prism (Default)");

  const updateField = (key: keyof CustomThemeConfig, value: string) => {
    const next = { ...cfg, name: "Custom Theme", [key]: value };
    setCfg(next);
    setActiveName("Custom Theme");
    applyCustomTheme(next);
  };

  const handleUploadTheme = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith(".css")) {
        const next: CustomThemeConfig = { ...DEFAULT_CFG, name: file.name.replace(/\.css$/i, ""), rawCss: text };
        setCfg(next);
        setActiveName(next.name);
        applyCustomTheme(next);
        toast.success(`Applied CSS theme "${next.name}"`);
        return;
      }
      const parsed = JSON.parse(text) as Partial<CustomThemeConfig>;
      const next: CustomThemeConfig = {
        name: parsed.name || file.name.replace(/\.json$/i, ""),
        primary: parsed.primary || DEFAULT_CFG.primary,
        background: parsed.background || "",
        surface: parsed.surface || "",
        card: parsed.card || "",
        foreground: parsed.foreground || "",
        border: parsed.border || "",
        radius: parsed.radius || "0.75rem",
        rawCss: parsed.rawCss || "",
      };
      setCfg(next);
      setActiveName(next.name);
      applyCustomTheme(next);
      toast.success(`Uploaded & applied theme "${next.name}"`);
    } catch {
      toast.error("Invalid theme file. Upload a valid .json or .css theme file.");
    }
  };

  const handleExportTheme = () => {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(cfg.name || "teledrive-theme").toLowerCase().replace(/[^a-z0-9-_]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setCfg(DEFAULT_CFG);
    setActiveName("Aero Prism (Default)");
    applyCustomTheme(null);
    toast.success("Theme reset to default");
  };

  const colorFields: Array<{ key: keyof CustomThemeConfig; label: string }> = [
    { key: "primary", label: "Accent / Primary" },
    { key: "background", label: "App Background" },
    { key: "surface", label: "Main Surface" },
    { key: "card", label: "Cards & Modals" },
    { key: "foreground", label: "Text Color" },
    { key: "border", label: "Borders & Dividers" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-2">
            <Palette className="h-5 w-5 text-[#0B57D0] dark:text-[#8ab4f8]" />
            Theme & Customization
          </h3>
          <p className="text-xs text-[#747775] dark:text-[#9aa0a6] mt-1">
            Upload your own .json or .css theme, pick a preset, or customize every surface and accent color live.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".json,.css,application/json,text/css" onChange={handleUploadTheme} className="hidden" />
          <Button type="button" size="sm" onClick={() => fileRef.current?.click()} className="rounded-full text-xs h-8.5 px-3.5 bg-[#0B57D0] hover:bg-[#0842A0] text-white cursor-pointer">
            <Upload className="h-3.5 w-3.5 mr-1.5" /> Upload Theme
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportTheme} className="rounded-full text-xs h-8.5 px-3 cursor-pointer">
            <Download className="h-3.5 w-3.5 mr-1.5" /> Export
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={handleReset} className="rounded-full text-xs h-8.5 px-3 cursor-pointer">
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset
          </Button>
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Base Mode</div>
        <div className="grid grid-cols-3 gap-3">
          {([
            { id: "light", label: "Light", icon: Sun },
            { id: "dark", label: "Dark", icon: Moon },
            { id: "system", label: "System", icon: Monitor },
          ] as const).map((m) => {
            const Icon = m.icon;
            return (
              <button key={m.id} type="button" onClick={() => setTheme(m.id)} className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${theme === m.id ? "border-[#0B57D0] bg-[#EDF2FC] dark:bg-[#004A77]/40 text-[#0B57D0] dark:text-[#C2E7FF] font-semibold" : "border-slate-200/80 dark:border-white/[0.08] hover:bg-[#F0F4F9] dark:hover:bg-white/[0.04]"}`}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="text-xs">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Presets</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_PRESETS.map((p) => {
            const selected = activeName === p.name;
            return (
              <button key={p.name} type="button" onClick={() => { setCfg(p); setActiveName(p.name); applyCustomTheme(p.name === "Aero Prism (Default)" ? null : p); }} className={`p-3.5 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${selected ? "border-[#0B57D0] bg-[#EDF2FC]/60 dark:bg-[#004A77]/30" : "border-slate-200/70 dark:border-white/[0.06] hover:bg-[#F0F4F9] dark:hover:bg-white/[0.04]"}`}>
                <div className="flex items-center gap-3">
                  <span className="h-7 w-7 rounded-xl shrink-0 border border-white/20" style={{ background: p.primary }} />
                  <span className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">{p.name}</span>
                </div>
                {selected && <Check className="h-4 w-4 text-[#0B57D0] dark:text-sky-400" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Live Color Customizer</span>
          <span className="text-[11px] font-mono text-[#747775]">Active: {activeName}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {colorFields.map((f) => {
            const val = (cfg[f.key] as string) || "#0b57d0";
            return (
              <label key={f.key} className="p-3 rounded-xl border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">{f.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-[#747775]">{val}</span>
                  <input type="color" value={val.startsWith("#") ? val : "#0b57d0"} onChange={(e) => updateField(f.key, e.target.value)} className="h-7 w-9 rounded cursor-pointer border-0 bg-transparent" />
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

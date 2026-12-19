import { useRef, useState } from "react";
import { Palette, Upload, Download, RotateCcw, Sun, Moon, Monitor, Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useUIStore } from "@/stores/uiStore";
import { Button } from "@/components/ui/button";
import { applyCustomTheme, loadCustomTheme, THEME_PRESETS, type CustomThemeConfig } from "@/lib/theme/customTheme";

const DEFAULT_CFG: CustomThemeConfig = THEME_PRESETS[1];

export default function ThemeSection() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cfg, setCfg] = useState<CustomThemeConfig>(() => loadCustomTheme() || DEFAULT_CFG);
  const [activeName, setActiveName] = useState<string>(() => loadCustomTheme()?.name || "Aero Prism (Default)");

  const updateField = <K extends keyof CustomThemeConfig>(key: K, value: CustomThemeConfig[K]) => {
    const next: CustomThemeConfig = { ...cfg, name: "Custom HUD Theme", [key]: value };
    setCfg(next);
    setActiveName("Custom HUD Theme");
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
      const next: CustomThemeConfig = { ...DEFAULT_CFG, ...parsed, name: parsed.name || file.name.replace(/\.json$/i, "") };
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
    a.download = `${(cfg.name || "teledrive-hud-theme").toLowerCase().replace(/[^a-z0-9-_]+/g, "-")}.json`;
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
    { key: "primary", label: "Primary Arc Accent" },
    { key: "secondary", label: "Secondary Glow" },
    { key: "background", label: "Backdrop Void" },
    { key: "surface", label: "Workspace Surface" },
    { key: "card", label: "HUD Cards & Panels" },
    { key: "foreground", label: "HUD Text Color" },
    { key: "border", label: "Energy Borders" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-2">
            <Palette className="h-5 w-5 text-[#0B57D0] dark:text-[#8ab4f8]" />
            Theme & Stark HUD Studio
          </h3>
          <p className="text-xs text-[#747775] dark:text-[#9aa0a6] mt-1">
            Activate a Marvel-inspired HUD overhaul or tune every glow, glass blur, grid, and color token live.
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
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Disney & Marvel Overhaul Presets</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-500"><Sparkles className="h-3 w-3" /> Full UI Overhaul</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_PRESETS.map((p) => {
            const selected = activeName === p.name;
            return (
              <button key={p.name} type="button" onClick={() => { if (p.name === "Pixar Toybox Sky") setTheme("light"); else if (p.name !== "Aero Prism (Default)") setTheme("dark"); setCfg(p); setActiveName(p.name); applyCustomTheme(p); }} className={`p-3.5 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${selected ? "border-[#0B57D0] bg-[#EDF2FC]/60 dark:bg-[#004A77]/30" : "border-slate-200/70 dark:border-white/[0.06] hover:bg-[#F0F4F9] dark:hover:bg-white/[0.04]"}`}>
                <div className="flex items-center gap-3">
                  <span className="h-8 w-8 rounded-xl shrink-0 border border-white/20" style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.secondary})` }} />
                  <span className="text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">{p.name}</span>
                </div>
                {selected && <Check className="h-4 w-4 text-[#0B57D0] dark:text-sky-400" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#747775]">HUD Effects & Geometry</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Arc Neon Glow</span><span className="font-mono">{cfg.glowIntensity}%</span></div>
            <input type="range" min={0} max={100} value={cfg.glowIntensity} onChange={(e) => updateField("glowIntensity", Number(e.target.value))} className="w-full cursor-pointer" />
          </label>
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Hologram Glass Blur</span><span className="font-mono">{cfg.glassBlur}px</span></div>
            <input type="range" min={0} max={24} value={cfg.glassBlur} onChange={(e) => updateField("glassBlur", Number(e.target.value))} className="w-full cursor-pointer" />
          </label>
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Shadow Artwork Opacity</span><span className="font-mono">{cfg.artworkOpacity ?? 16}%</span></div>
            <input type="range" min={0} max={35} value={cfg.artworkOpacity ?? 16} onChange={(e) => updateField("artworkOpacity", Number(e.target.value))} className="w-full cursor-pointer" />
          </label>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>Theme Silhouette</span>
            <select style={{ WebkitAppearance: "none", appearance: "none", backgroundColor: "#0f172a", color: "#f8fafc", borderColor: "#334155" }}  value={cfg.artwork || "auto"} onChange={(e) => updateField("artwork", e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-transparent text-xs cursor-pointer">
              <option value="auto">Auto (Preset)</option>
              <option value="castle">Disney Castle & Star</option>
              <option value="studio">Classic Studio Emblem</option>
              <option value="frozen">Frozen Arendelle</option>
            <option value="mark85">Stark Mark LXXXV</option>
            <option value="reactor">Stark Arc Reactor HUD</option>
              <option value="none">None</option>
            </select>
          </div>
          <button type="button" onClick={() => updateField("hudGrid", !cfg.hudGrid)} className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${cfg.hudGrid ? "border-[#0B57D0] bg-sky-500/10 text-[#0B57D0] dark:text-sky-300" : "border-slate-200/70 dark:border-white/[0.06]"}`}>
            <span>Tactical HUD Grid Overlay</span><span>{cfg.hudGrid ? "ON" : "OFF"}</span>
          </button>
          <button type="button" onClick={() => updateField("starlight", !cfg.starlight)} className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${cfg.starlight ? "border-[#0B57D0] bg-sky-500/10 text-[#0B57D0] dark:text-sky-300" : "border-slate-200/70 dark:border-white/[0.06]"}`}>
            <span>Enchanted Starlight Backdrop</span><span>{cfg.starlight ? "ON" : "OFF"}</span>
          </button>
          <button type="button" onClick={() => updateField("monoFont", !cfg.monoFont)} className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${cfg.monoFont ? "border-[#0B57D0] bg-sky-500/10 text-[#0B57D0] dark:text-sky-300" : "border-slate-200/70 dark:border-white/[0.06]"}`}>
            <span>J.A.R.V.I.S. Tech Monospace</span><span>{cfg.monoFont ? "ON" : "OFF"}</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          {([
            { id: "light", label: "Light", icon: Sun },
            { id: "dark", label: "Dark", icon: Moon },
            { id: "system", label: "System", icon: Monitor },
          ] as const).map((m) => {
            const Icon = m.icon;
            return (
              <button key={m.id} type="button" onClick={() => setTheme(m.id)} className={`p-2.5 rounded-xl border text-xs flex items-center justify-center gap-2 cursor-pointer ${theme === m.id ? "border-[#0B57D0] bg-[#EDF2FC] dark:bg-[#004A77]/40 font-semibold" : "border-slate-200/70 dark:border-white/[0.06]"}`}>
                <Icon className="h-3.5 w-3.5" /> {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Deep Color Tokens</span>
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

import { Palette, Sparkles, Sun, Moon, Monitor } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

export default function ThemeSection() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const modes = [
    { id: "light" as const, label: "Light", icon: Sun },
    { id: "dark" as const, label: "Dark", icon: Moon },
    { id: "system" as const, label: "System", icon: Monitor },
  ];

  const upcomingPresets = [
    { name: "Aero Prism (Default)", swatch: "from-[#0b57d0] to-sky-400", active: true },
    { name: "Midnight Obsidian", swatch: "from-slate-900 to-indigo-600", active: false },
    { name: "Emerald Glass", swatch: "from-emerald-600 to-teal-400", active: false },
    { name: "Custom Theme Builder", swatch: "from-fuchsia-500 to-amber-400", active: false },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-2">
          <Palette className="h-5 w-5 text-[#0B57D0] dark:text-[#8ab4f8]" />
          Theme & Customization
        </h3>
        <p className="text-xs text-[#747775] dark:text-[#9aa0a6] mt-1">
          Switch base color mode now. Full custom theme designer, accent palettes, and surface glass controls will be unlocked here.
        </p>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Base Mode</div>
        <div className="grid grid-cols-3 gap-3">
          {modes.map((m) => {
            const Icon = m.icon;
            const selected = theme === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setTheme(m.id)}
                className={`p-3.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  selected
                    ? "border-[#0B57D0] bg-[#EDF2FC] dark:bg-[#004A77]/40 text-[#0B57D0] dark:text-[#C2E7FF] font-semibold"
                    : "border-slate-200/80 dark:border-white/[0.08] hover:bg-[#F0F4F9] dark:hover:bg-white/[0.04]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="text-xs">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d0f] space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#747775]">Custom Theme Studio</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-500/10 text-[#0B57D0] dark:text-sky-300">
            <Sparkles className="h-3 w-3" /> Customizable Soon
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {upcomingPresets.map((p) => (
            <div key={p.name} className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-xl bg-gradient-to-tr ${p.swatch} shrink-0`} />
                <span className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">{p.name}</span>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#747775]">
                {p.active ? "Active" : "Planned"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

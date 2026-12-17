export interface CustomThemeConfig {
  name: string;
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  card: string;
  foreground: string;
  border: string;
  radius: string;
  glowIntensity: number;
  glassBlur: number;
  hudGrid: boolean;
  monoFont: boolean;
  rawCss?: string;
}

const STORAGE_KEY = "teledrive_custom_theme_v2";
const STYLE_TAG_ID = "teledrive-custom-theme-vars";

export const THEME_PRESETS: CustomThemeConfig[] = [
  { name: "Aero Prism (Default)", primary: "#0b57d0", secondary: "#38bdf8", background: "", surface: "", card: "", foreground: "", border: "", radius: "0.75rem", glowIntensity: 0, glassBlur: 8, hudGrid: false, monoFont: false },
  { name: "Stark Mark LXXXV (Iron & Gold)", primary: "#ef4444", secondary: "#f59e0b", background: "#090507", surface: "#130a0d", card: "#1c0f14", foreground: "#fef2f2", border: "#451a1f", radius: "0.5rem", glowIntensity: 75, glassBlur: 14, hudGrid: true, monoFont: true },
  { name: "Arc Reactor HUD (Stark Cyan)", primary: "#00e5ff", secondary: "#3b82f6", background: "#040812", surface: "#081224", card: "#0d1b33", foreground: "#e0f7fa", border: "#163a5f", radius: "0.35rem", glowIntensity: 85, glassBlur: 16, hudGrid: true, monoFont: true },
  { name: "Vibranium Kinetic (Wakanda)", primary: "#a855f7", secondary: "#ec4899", background: "#070510", surface: "#100b21", card: "#181130", foreground: "#f5f3ff", border: "#3b2366", radius: "0.75rem", glowIntensity: 80, glassBlur: 14, hudGrid: true, monoFont: false },
  { name: "S.H.I.E.L.D. Helicarrier", primary: "#38bdf8", secondary: "#94a3b8", background: "#060b10", surface: "#0d1620", card: "#13202e", foreground: "#f1f5f9", border: "#1e354d", radius: "0.25rem", glowIntensity: 55, glassBlur: 12, hudGrid: true, monoFont: true },
];

export function loadCustomTheme(): CustomThemeConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CustomThemeConfig) : null;
  } catch {
    return null;
  }
}

export function applyCustomTheme(cfg: CustomThemeConfig | null): void {
  let tag = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!cfg || cfg.name === "Aero Prism (Default)") {
    localStorage.removeItem(STORAGE_KEY);
    if (tag) tag.remove();
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  if (!tag) {
    tag = document.createElement("style");
    tag.id = STYLE_TAG_ID;
    document.head.appendChild(tag);
  }
  const glow = Math.max(0, Math.min(100, cfg.glowIntensity ?? 0)) / 100;
  const blur = Math.max(0, Math.min(24, cfg.glassBlur ?? 12));
  const sec = cfg.secondary || cfg.primary;
  const vars: string[] = [
    `--primary: ${cfg.primary};`,
    `--color-brand-500: ${cfg.primary};`,
    `--ring: ${cfg.primary};`,
    `--radius: ${cfg.radius || "0.5rem"};`,
  ];
  if (cfg.background) vars.push(`--background: ${cfg.background};`);
  if (cfg.surface) vars.push(`--surface: ${cfg.surface};`);
  if (cfg.card) vars.push(`--card: ${cfg.card};`, `--popover: ${cfg.card};`);
  if (cfg.foreground) vars.push(`--foreground: ${cfg.foreground};`, `--card-foreground: ${cfg.foreground};`);
  if (cfg.border) vars.push(`--border: ${cfg.border};`, `--input: ${cfg.border};`);

  const gridCss = cfg.hudGrid
    ? `background-image: radial-gradient(${cfg.primary}26 1px, transparent 1px), linear-gradient(to right, ${cfg.primary}10 1px, transparent 1px), linear-gradient(to bottom, ${cfg.primary}10 1px, transparent 1px); background-size: 24px 24px, 48px 48px, 48px 48px;`
    : "";
  const fontCss = cfg.monoFont
    ? `--font-sans: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace; --font-heading: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace;`
    : "";
  const glowCss = glow > 0
    ? `main, header, aside nav a[aria-current="page"], [data-slot="card"], .rounded-2xl, .rounded-3xl { box-shadow: 0 0 ${Math.round(18 * glow)}px ${cfg.primary}${Math.round(45 * glow).toString(16).padStart(2, "0")}, inset 0 0 ${Math.round(10 * glow)}px ${sec}${Math.round(25 * glow).toString(16).padStart(2, "0")} !important; }`
    : "";

  tag.textContent = `:root, .dark { ${vars.join(" ")} ${fontCss} }
body, #root { ${gridCss} backdrop-filter: blur(${blur}px); }
main, header, aside { backdrop-filter: blur(${blur}px) !important; }
${glowCss}
${cfg.rawCss || ""}`;
}

export function initCustomTheme(): void {
  const saved = loadCustomTheme();
  if (saved) applyCustomTheme(saved);
}

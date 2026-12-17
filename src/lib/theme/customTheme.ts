export interface CustomThemeConfig {
  name: string;
  primary: string;
  background: string;
  surface: string;
  card: string;
  foreground: string;
  border: string;
  radius: string;
  rawCss?: string;
}

const STORAGE_KEY = "teledrive_custom_theme_v1";
const STYLE_TAG_ID = "teledrive-custom-theme-vars";

export const THEME_PRESETS: CustomThemeConfig[] = [
  { name: "Aero Prism (Default)", primary: "#0b57d0", background: "", surface: "", card: "", foreground: "", border: "", radius: "0.75rem" },
  { name: "Midnight Obsidian", primary: "#6366f1", background: "#07090f", surface: "#0d111b", card: "#121826", foreground: "#f1f5f9", border: "#1e293b", radius: "0.85rem" },
  { name: "Emerald Glass", primary: "#10b981", background: "#06110e", surface: "#0b1c17", card: "#102620", foreground: "#ecfdf5", border: "#1b3b32", radius: "1rem" },
  { name: "Sunset Copper", primary: "#f97316", background: "#140c08", surface: "#1e120c", card: "#291810", foreground: "#fff7ed", border: "#432618", radius: "0.75rem" },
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
  if (!cfg) {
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
  const vars: string[] = [];
  if (cfg.primary) {
    vars.push(`--primary: ${cfg.primary};`, `--color-brand-500: ${cfg.primary};`, `--ring: ${cfg.primary};`);
  }
  if (cfg.background) vars.push(`--background: ${cfg.background};`);
  if (cfg.surface) vars.push(`--surface: ${cfg.surface};`);
  if (cfg.card) vars.push(`--card: ${cfg.card};`, `--popover: ${cfg.card};`);
  if (cfg.foreground) vars.push(`--foreground: ${cfg.foreground};`, `--card-foreground: ${cfg.foreground};`);
  if (cfg.border) vars.push(`--border: ${cfg.border};`, `--input: ${cfg.border};`);
  if (cfg.radius) vars.push(`--radius: ${cfg.radius};`);
  tag.textContent = `:root, .dark {\n  ${vars.join("\n  ")}\n}\n${cfg.rawCss || ""}`;
}

export function initCustomTheme(): void {
  const saved = loadCustomTheme();
  if (saved) applyCustomTheme(saved);
}

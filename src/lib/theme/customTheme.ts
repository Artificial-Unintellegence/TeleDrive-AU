export type ThemeArtworkType = "auto" | "castle" | "agrabah" | "frozen" | "studio" | "mark85" | "reactor" | "shield" | "custom" | "none";
export interface CustomThemeConfig {
  name: string; primary: string; secondary: string; background: string; surface: string;
  card: string; foreground: string; border: string; radius: string; glowIntensity: number;
  glassBlur: number; hudGrid: boolean; starlight?: boolean; monoFont: boolean;
  artwork?: ThemeArtworkType; artworkOpacity?: number; customArtworkDataUrl?: string; rawCss?: string;
}
const STORAGE_KEY = "teledrive_custom_theme_v2";
const STYLE_TAG_ID = "teledrive-custom-theme-vars";
const WATERMARK_ID = "teledrive-theme-watermark";
export const THEME_PRESETS: CustomThemeConfig[] = [
  { name: "Aero Prism (Default)", primary: "#0b57d0", secondary: "#38bdf8", background: "", surface: "", card: "", foreground: "", border: "", radius: "0.75rem", glowIntensity: 0, glassBlur: 8, hudGrid: false, starlight: false, monoFont: false, artwork: "none", artworkOpacity: 24 },
  { name: "Disney Agrabah Lamp & Tiara", primary: "#06b6d4", secondary: "#fbbf24", background: "#050a18", surface: "#0a152e", card: "#102042", foreground: "#ecfeff", border: "#1e3a6e", radius: "1.2rem", glowIntensity: 80, glassBlur: 14, hudGrid: false, starlight: true, monoFont: false, artwork: "agrabah", artworkOpacity: 30 },
  { name: "Disney Castle Starlight", primary: "#3b82f6", secondary: "#fbbf24", background: "#060919", surface: "#0c132e", card: "#121c42", foreground: "#f8fafc", border: "#243673", radius: "1.15rem", glowIntensity: 75, glassBlur: 14, hudGrid: false, starlight: true, monoFont: false, artwork: "castle", artworkOpacity: 28 },
  { name: "Frozen Arendelle Ice", primary: "#38bdf8", secondary: "#a5b4fc", background: "#05111d", surface: "#0a1d30", card: "#102a45", foreground: "#f0f9ff", border: "#1e4976", radius: "1.1rem", glowIntensity: 80, glassBlur: 16, hudGrid: false, starlight: true, monoFont: false, artwork: "frozen", artworkOpacity: 28 },
  { name: "Mickey Classic Studio", primary: "#e11d48", secondary: "#facc15", background: "#0b090d", surface: "#151118", card: "#1f1924", foreground: "#fffbeb", border: "#3f2e3e", radius: "1rem", glowIntensity: 65, glassBlur: 12, hudGrid: false, starlight: true, monoFont: false, artwork: "studio", artworkOpacity: 28 },
  { name: "Stark Mark LXXXV (Armor & Reactor)", primary: "#ef4444", secondary: "#f59e0b", background: "#090507", surface: "#130a0d", card: "#1c0f14", foreground: "#fef2f2", border: "#451a1f", radius: "0.5rem", glowIntensity: 80, glassBlur: 14, hudGrid: true, starlight: false, monoFont: true, artwork: "mark85", artworkOpacity: 30 },
  { name: "Arc Reactor HUD (Stark Cyan)", primary: "#00e5ff", secondary: "#3b82f6", background: "#040812", surface: "#081224", card: "#0d1b33", foreground: "#e0f7fa", border: "#163a5f", radius: "0.35rem", glowIntensity: 85, glassBlur: 16, hudGrid: true, starlight: false, monoFont: true, artwork: "reactor", artworkOpacity: 30 },
  { name: "Vibranium Shield & Wakanda", primary: "#a855f7", secondary: "#ec4899", background: "#070510", surface: "#100b21", card: "#181130", foreground: "#f5f3ff", border: "#3b2366", radius: "0.75rem", glowIntensity: 80, glassBlur: 14, hudGrid: true, starlight: false, monoFont: false, artwork: "shield", artworkOpacity: 30 },
];
const ARTWORK_PATHS: Record<string, string> = {
  agrabah: "/themes/jasmine-agrabah.png",
  castle: "/themes/disney-castle.png",
  frozen: "/themes/frozen-arendelle.png",
  studio: "/themes/mickey-studio.png",
  mark85: "/themes/stark-mark85.png",
  reactor: "/themes/arc-reactor.png",
  shield: "/themes/wakanda-shield.png",
};
function buildArtworkHtml(kind: ThemeArtworkType, customUrl?: string): string {
  const src = kind === "custom" ? customUrl : ARTWORK_PATHS[kind];
  if (!src) return "";
  return `<div class="relative w-[440px] max-w-[46vw] max-h-[380px] td-anim-float td-theme-blend"><img src="${src}" alt="" class="w-full h-full max-h-[380px] object-contain select-none block" /><div class="td-theme-vignette"></div></div>`;
}
export function loadCustomTheme(): CustomThemeConfig | null {
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? (JSON.parse(raw) as CustomThemeConfig) : null; } catch { return null; }
}
export function applyCustomTheme(cfg: CustomThemeConfig | null): void {
  let tag = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  let wm = document.getElementById(WATERMARK_ID) as HTMLDivElement | null;
  if (!cfg || cfg.name === "Aero Prism (Default)") { localStorage.removeItem(STORAGE_KEY); tag?.remove(); wm?.remove(); return; }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  if (!tag) { tag = document.createElement("style"); tag.id = STYLE_TAG_ID; document.head.appendChild(tag); }
  const glow = Math.max(0, Math.min(100, cfg.glowIntensity ?? 0)) / 100;
  const blur = Math.max(0, Math.min(24, cfg.glassBlur ?? 12));
  const sec = cfg.secondary || cfg.primary;
  const vars: string[] = [`--primary: ${cfg.primary};`, `--color-brand-500: ${cfg.primary};`, `--ring: ${cfg.primary};`, `--radius: ${cfg.radius || "0.75rem"};`];
  if (cfg.background) vars.push(`--background: ${cfg.background};`);
  if (cfg.surface) vars.push(`--surface: ${cfg.surface};`);
  if (cfg.card) vars.push(`--card: ${cfg.card};`, `--popover: ${cfg.card};`);
  if (cfg.foreground) vars.push(`--foreground: ${cfg.foreground};`, `--card-foreground: ${cfg.foreground};`);
  if (cfg.border) vars.push(`--border: ${cfg.border};`, `--input: ${cfg.border};`);
  const backdropCss = cfg.starlight ? `background-image: radial-gradient(${sec}66 1.5px, transparent 1.5px), radial-gradient(${cfg.primary}48 1px, transparent 1px); background-size: 52px 52px, 29px 29px; animation: td-star-drift 36s linear infinite;` : cfg.hudGrid ? `background-image: radial-gradient(${cfg.primary}30 1px, transparent 1px), linear-gradient(to right, ${cfg.primary}12 1px, transparent 1px), linear-gradient(to bottom, ${cfg.primary}12 1px, transparent 1px); background-size: 24px 24px, 48px 48px, 48px 48px; animation: td-grid-scan 24s linear infinite;` : "";
  const fontCss = cfg.monoFont ? `--font-sans: 'JetBrains Mono', ui-monospace, monospace; --font-heading: 'JetBrains Mono', ui-monospace, monospace;` : "";
  const glowCss = glow > 0 ? `main, header, aside nav a[aria-current="page"], [data-slot="card"], .rounded-2xl, .rounded-3xl { box-shadow: 0 0 ${Math.round(18 * glow)}px ${cfg.primary}${Math.round(45 * glow).toString(16).padStart(2, "0")}, inset 0 0 ${Math.round(10 * glow)}px ${sec}${Math.round(25 * glow).toString(16).padStart(2, "0")} !important; }` : "";
  tag.textContent = `:root, .dark { ${vars.join(" ")} ${fontCss} } body, #root { ${backdropCss} backdrop-filter: blur(${blur}px); } main, header, aside { backdrop-filter: blur(${blur}px) !important; } ${glowCss} .td-theme-blend { mix-blend-mode: lighten; -webkit-mask-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 74%); mask-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 74%); } .td-theme-vignette { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 50%, transparent 44%, var(--background, #050a18) 76%); } @keyframes td-float { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-8px) scale(1.015); } } @keyframes td-star-drift { 0% { background-position: 0 0, 14px 18px; } 100% { background-position: 52px 52px, -15px 47px; } } @keyframes td-grid-scan { 0% { background-position: 0 0, 0 0, 0 0; } 100% { background-position: 0 48px, 0 48px, 0 48px; } } .td-anim-float { animation: td-float 4.6s ease-in-out infinite; } ${cfg.rawCss || ""}`;
  const resolvedArt: ThemeArtworkType = cfg.artwork && cfg.artwork !== "auto" ? cfg.artwork : cfg.starlight ? "castle" : cfg.hudGrid ? "reactor" : "none";
  const artOpacity = Math.max(0, Math.min(50, cfg.artworkOpacity ?? 28)) / 100;
  const html = buildArtworkHtml(resolvedArt, cfg.customArtworkDataUrl);
  if (!html || artOpacity <= 0) { wm?.remove(); } else {
    if (!wm) { wm = document.createElement("div"); wm.id = WATERMARK_ID; wm.style.cssText = "position:fixed;right:20px;bottom:14px;pointer-events:none;z-index:20;transition:opacity 0.25s ease;"; document.body.appendChild(wm); }
    wm.style.opacity = String(artOpacity);
    wm.innerHTML = html;
  }
}
export function initCustomTheme(): void { const saved = loadCustomTheme(); if (saved) applyCustomTheme(saved); }

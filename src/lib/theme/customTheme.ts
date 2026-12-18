export type ThemeArtworkType = "auto" | "castle" | "agrabah" | "frozen" | "studio" | "mark85" | "reactor" | "shield" | "custom" | "none";
export type ThemePackId = "default" | "disney-agrabah" | "disney-castle" | "disney-frozen" | "disney-studio" | "marvel-mark85" | "marvel-reactor" | "marvel-wakanda" | "custom-hud";

export interface CustomThemeConfig {
  name: string; packId?: ThemePackId; primary: string; secondary: string;
  background: string; surface: string; card: string; foreground: string; border: string;
  radius: string; glowIntensity: number; glassBlur: number; hudGrid: boolean;
  starlight?: boolean; monoFont: boolean; artwork?: ThemeArtworkType;
  artworkOpacity?: number; customArtworkDataUrl?: string; rawCss?: string;
}

const STORAGE_KEY = "teledrive_custom_theme_v2";
const STYLE_TAG_ID = "teledrive-custom-theme-vars";
const WATERMARK_ID = "teledrive-theme-watermark";
const BACKDROP_ID = "teledrive-theme-backdrop";
const SWEEP_ID = "teledrive-pack-transition";
const AURA_ID = "teledrive-theme-aura";

export const THEME_PRESETS: CustomThemeConfig[] = [
  { name: "Aero Prism (Default)", packId: "default", primary: "#0b57d0", secondary: "#38bdf8", background: "", surface: "", card: "", foreground: "", border: "", radius: "0.75rem", glowIntensity: 0, glassBlur: 8, hudGrid: false, starlight: false, monoFont: false, artwork: "none", artworkOpacity: 24 },
  { name: "Disney Agrabah Lamp & Tiara", packId: "disney-agrabah", primary: "#06b6d4", secondary: "#fbbf24", background: "#0a2240", surface: "#10325c", card: "#164075", foreground: "#ecfeff", border: "#1e3a6e", radius: "1.25rem", glowIntensity: 85, glassBlur: 16, hudGrid: false, starlight: false, monoFont: false, artwork: "agrabah", artworkOpacity: 32 },
  { name: "Disney Castle Starlight", packId: "disney-castle", primary: "#3b82f6", secondary: "#fbbf24", background: "#0e1d4d", surface: "#152b6e", card: "#1c388c", foreground: "#f8fafc", border: "#243673", radius: "1.2rem", glowIntensity: 80, glassBlur: 16, hudGrid: false, starlight: false, monoFont: false, artwork: "castle", artworkOpacity: 30 },
  { name: "Frozen Arendelle Ice", packId: "disney-frozen", primary: "#38bdf8", secondary: "#a5b4fc", background: "#0b2c4a", surface: "#123d66", card: "#194f82", foreground: "#f0f9ff", border: "#1e4976", radius: "1.15rem", glowIntensity: 85, glassBlur: 18, hudGrid: false, starlight: false, monoFont: false, artwork: "frozen", artworkOpacity: 30 },
  { name: "Mickey Classic Studio", packId: "disney-studio", primary: "#e11d48", secondary: "#facc15", background: "#290d18", surface: "#3b1323", card: "#4d192e", foreground: "#fffbeb", border: "#3f2e3e", radius: "1.1rem", glowIntensity: 75, glassBlur: 14, hudGrid: false, starlight: false, monoFont: false, artwork: "studio", artworkOpacity: 30 },
  { name: "Stark Mark LXXXV (Armor & Reactor)", packId: "marvel-mark85", primary: "#ef4444", secondary: "#f59e0b", background: "#2b0b0e", surface: "#3d1015", card: "#52161c", foreground: "#fef2f2", border: "#581c24", radius: "0.35rem", glowIntensity: 90, glassBlur: 14, hudGrid: false, starlight: false, monoFont: true, artwork: "mark85", artworkOpacity: 32 },
  { name: "Arc Reactor HUD (Stark Cyan)", packId: "marvel-reactor", primary: "#00e5ff", secondary: "#3b82f6", background: "#07263b", surface: "#0d3854", card: "#134b70", foreground: "#e0f7fa", border: "#164e7a", radius: "0.25rem", glowIntensity: 92, glassBlur: 16, hudGrid: false, starlight: false, monoFont: true, artwork: "reactor", artworkOpacity: 32 },
  { name: "Vibranium Shield & Wakanda", packId: "marvel-wakanda", primary: "#a855f7", secondary: "#ec4899", background: "#1f0e3d", surface: "#2d1557", card: "#3b1c70", foreground: "#f5f3ff", border: "#4c1d95", radius: "0.5rem", glowIntensity: 88, glassBlur: 15, hudGrid: false, starlight: false, monoFont: false, artwork: "shield", artworkOpacity: 32 },
];

export function resolveThemePackId(cfg: CustomThemeConfig | null): ThemePackId {
  if (!cfg || cfg.name === "Aero Prism (Default)") return "default";
  if (cfg.packId) return cfg.packId;
  const map: Record<string, ThemePackId> = {
    agrabah: "disney-agrabah", castle: "disney-castle", frozen: "disney-frozen",
    studio: "disney-studio", mark85: "marvel-mark85", reactor: "marvel-reactor", shield: "marvel-wakanda",
  };
  return map[cfg.artwork || ""] || (cfg.hudGrid ? "marvel-reactor" : cfg.starlight ? "disney-castle" : "custom-hud");
}

export function getActiveThemePack(): ThemePackId {
  if (typeof document === "undefined") return "default";
  return (document.documentElement.getAttribute("data-td-pack") as ThemePackId) || "default";
}

const ARTWORK_PATHS: Record<string, string> = {
  agrabah: "/themes/jasmine-agrabah.png", castle: "/themes/disney-castle.png",
  frozen: "/themes/frozen-arendelle.png", studio: "/themes/mickey-studio.png",
  mark85: "/themes/stark-mark85.png", reactor: "/themes/arc-reactor.png", shield: "/themes/wakanda-shield.png",
};

function buildArtworkHtml(kind: ThemeArtworkType, customUrl?: string): string {
  const src = kind === "custom" ? customUrl : ARTWORK_PATHS[kind];
  if (!src) return "";
  return `<div class="relative w-[400px] h-[400px] max-w-[42vw] max-h-[42vw] aspect-square rounded-full overflow-hidden td-anim-float td-theme-blend"><img src="${src}" alt="" class="w-full h-full object-cover scale-105 select-none block" /></div>`;
}

function triggerSweep(primary: string, secondary: string): void {
  if (typeof document === "undefined") return;
  document.getElementById(SWEEP_ID)?.remove();
  const el = document.createElement("div");
  el.id = SWEEP_ID;
  el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:99998;background:radial-gradient(circle at 50% 50%,${primary}40 0%,${secondary}22 42%,transparent 75%);animation:td-pack-morph-sweep 0.65s cubic-bezier(0.16,1,0.3,1) forwards;`;
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 700);
}

export function loadCustomTheme(): CustomThemeConfig | null {
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? (JSON.parse(raw) as CustomThemeConfig) : null; } catch { return null; }
}

export function applyCustomTheme(cfg: CustomThemeConfig | null, animate = true): void {
  let tag = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  let wm = document.getElementById(WATERMARK_ID) as HTMLDivElement | null;
  let bd = document.getElementById(BACKDROP_ID) as HTMLDivElement | null;
  let aura = document.getElementById(AURA_ID) as HTMLDivElement | null;
  const packId = resolveThemePackId(cfg);

  if (!cfg || packId === "default") {
    localStorage.removeItem(STORAGE_KEY);
    document.documentElement.removeAttribute("data-td-pack"); document.documentElement.removeAttribute("style");
    tag?.remove(); wm?.remove(); bd?.remove(); aura?.remove();
    window.dispatchEvent(new CustomEvent("teledrive-theme-changed", { detail: { packId: "default" } }));
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...cfg, packId }));
  const rootEl = document.documentElement;
  rootEl.setAttribute("data-td-pack", packId);
  rootEl.style.setProperty("--primary", cfg.primary);
  rootEl.style.setProperty("--color-primary", cfg.primary);
  rootEl.style.setProperty("--color-brand-500", cfg.primary);
  rootEl.style.setProperty("--ring", cfg.primary);
  rootEl.style.setProperty("--color-ring", cfg.primary);
  if (cfg.background) {
    rootEl.style.setProperty("--background", cfg.background);
    rootEl.style.setProperty("--color-background", cfg.background);
    rootEl.style.setProperty("--sidebar", cfg.background);
    rootEl.style.setProperty("--color-sidebar", cfg.background);
  }
  if (cfg.surface) {
    rootEl.style.setProperty("--surface", cfg.surface);
    rootEl.style.setProperty("--color-surface", cfg.surface);
  }
  if (cfg.card) {
    rootEl.style.setProperty("--card", cfg.card);
    rootEl.style.setProperty("--color-card", cfg.card);
    rootEl.style.setProperty("--popover", cfg.card);
    rootEl.style.setProperty("--color-popover", cfg.card);
  }
  if (cfg.foreground) {
    rootEl.style.setProperty("--foreground", cfg.foreground);
    rootEl.style.setProperty("--color-foreground", cfg.foreground);
  }
  if (cfg.border) {
    rootEl.style.setProperty("--border", cfg.border);
    rootEl.style.setProperty("--color-border", cfg.border);
  }
  if (animate) triggerSweep(cfg.primary, cfg.secondary || cfg.primary);

  if (!tag) { tag = document.createElement("style"); tag.id = STYLE_TAG_ID; document.head.appendChild(tag); }

  const glow = Math.max(0, Math.min(100, cfg.glowIntensity ?? 0)) / 100;
  const blur = Math.max(0, Math.min(24, cfg.glassBlur ?? 14));
  const sec = cfg.secondary || cfg.primary;
  const isMarvel = packId.startsWith("marvel-");
  const isDisney = packId.startsWith("disney-");

  const vars: string[] = [
    `--primary: ${cfg.primary};`, `--color-primary: ${cfg.primary};`, `--color-brand-500: ${cfg.primary};`,
    `--ring: ${cfg.primary};`, `--color-ring: ${cfg.primary};`,
    `--radius: ${cfg.radius || "0.75rem"};`, `--td-pack-primary: ${cfg.primary};`, `--td-pack-secondary: ${sec};`,
  ];
  if (cfg.background) vars.push(`--background: ${cfg.background};`, `--color-background: ${cfg.background};`, `--sidebar: ${cfg.background};`, `--color-sidebar: ${cfg.background};`);
  if (cfg.surface) vars.push(`--surface: ${cfg.surface};`, `--color-surface: ${cfg.surface};`);
  if (cfg.card) vars.push(`--card: ${cfg.card};`, `--color-card: ${cfg.card};`, `--popover: ${cfg.card};`, `--color-popover: ${cfg.card};`);
  if (cfg.foreground) vars.push(`--foreground: ${cfg.foreground};`, `--color-foreground: ${cfg.foreground};`, `--card-foreground: ${cfg.foreground};`, `--color-card-foreground: ${cfg.foreground};`, `--sidebar-foreground: ${cfg.foreground};`, `--color-sidebar-foreground: ${cfg.foreground};`);
  if (cfg.border) vars.push(`--border: ${cfg.border};`, `--color-border: ${cfg.border};`, `--input: ${cfg.border};`, `--color-input: ${cfg.border};`);

  const backdropCss = "";

  const fontCss = cfg.monoFont ? `--font-sans: 'JetBrains Mono', ui-monospace, monospace; --font-heading: 'JetBrains Mono', ui-monospace, monospace;` : "";

  const shellCss = isMarvel
    ? `header{border-bottom:1px solid ${cfg.primary}66!important;box-shadow:0 4px 24px -4px ${cfg.primary}33,inset 0 -1px 0 ${sec}55!important;background:linear-gradient(90deg,${cfg.background}f2 0%,${cfg.surface}eb 50%,${cfg.background}f2 100%)!important;} aside{border-right:1px solid ${cfg.primary}44!important;background:linear-gradient(180deg,${cfg.background}f5 0%,${cfg.surface}ee 100%)!important;} aside nav a{border-radius:6px!important;border:1px solid transparent!important;letter-spacing:.03em!important;text-transform:uppercase!important;font-size:11.5px!important;} aside nav a[aria-current="page"]{background:linear-gradient(90deg,${cfg.primary}35 0%,${sec}18 100%)!important;border-color:${cfg.primary}88!important;border-left:3px solid ${cfg.primary}!important;color:${cfg.foreground}!important;} main{border-radius:10px!important;border:1px solid ${cfg.primary}55!important;background:linear-gradient(160deg,${cfg.surface}f2 0%,${cfg.background}f7 100%)!important;} [data-folder-id],[class*="contain-intrinsic-size"]{border-radius:6px!important;border:1px solid ${cfg.border}!important;background:linear-gradient(145deg,${cfg.card}ee 0%,${cfg.surface}f5 100%)!important;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px));} [data-folder-id]:hover,[class*="contain-intrinsic-size"]:hover{border-color:${cfg.primary}!important;box-shadow:0 0 20px ${cfg.primary}44,inset 0 0 12px ${sec}22!important;} button[class*="rounded-full"]{border-radius:6px!important;}`
    : isDisney
    ? `header{border-bottom:1px solid ${sec}55!important;box-shadow:0 6px 28px -6px ${cfg.primary}44,inset 0 -1px 0 ${sec}66!important;background:linear-gradient(90deg,${cfg.background}f2 0%,${cfg.surface}e8 50%,${cfg.background}f2 100%)!important;} aside{border-right:1px solid ${sec}33!important;background:linear-gradient(180deg,${cfg.background}f5 0%,${cfg.surface}eb 100%)!important;} aside nav a{border-radius:9999px!important;border:1px solid transparent!important;} aside nav a[aria-current="page"]{background:linear-gradient(90deg,${cfg.primary}40 0%,${sec}28 100%)!important;border:1px solid ${sec}77!important;color:${cfg.foreground}!important;box-shadow:0 0 16px ${sec}33!important;} main{border-radius:26px!important;border:1px solid ${sec}44!important;background:linear-gradient(160deg,${cfg.surface}f0 0%,${cfg.background}f6 100%)!important;} [data-folder-id],[class*="contain-intrinsic-size"]{border-radius:18px!important;border:1px solid ${cfg.border}!important;background:linear-gradient(145deg,${cfg.card}eb 0%,${cfg.surface}f2 100%)!important;} [data-folder-id]:hover,[class*="contain-intrinsic-size"]:hover{border-color:${sec}aa!important;box-shadow:0 8px 26px ${cfg.primary}44,0 0 14px ${sec}33!important;}`
    : "";

  const glowCss = glow > 0
    ? `main,header,[data-slot="card"],.rounded-2xl,.rounded-3xl{box-shadow:0 0 ${Math.round(20 * glow)}px ${cfg.primary}${Math.round(48 * glow).toString(16).padStart(2, "0")},inset 0 0 ${Math.round(10 * glow)}px ${sec}${Math.round(28 * glow).toString(16).padStart(2, "0")}!important;}`
    : "";

  tag.textContent = `html,html.dark,:root,.dark{${vars.join(" ")}${fontCss}} html,body,#root{background-color:${cfg.background || "#0a2240"}!important;background-image:radial-gradient(ellipse 100% 90% at 85% 15%,${cfg.primary}55 0%,transparent 65%),radial-gradient(ellipse 90% 80% at 10% 85%,${sec}40 0%,transparent 65%)!important;color:${cfg.foreground || "#f8fafc"}!important;} #root>div{background:transparent!important;} main,header,aside,[data-folder-id],[class*="contain-intrinsic-size"]{backdrop-filter:blur(${blur}px)!important;transition:all .35s cubic-bezier(.16,1,.3,1)!important;} ::-webkit-scrollbar-thumb{background:linear-gradient(180deg,${cfg.primary}99,${sec}99)!important;} ::selection{background:${cfg.primary}55!important;color:${cfg.foreground}!important;} ${shellCss} ${glowCss} .td-theme-blend{mix-blend-mode:lighten;-webkit-mask-image:radial-gradient(circle at 50% 50%,rgba(0,0,0,1) 36%,rgba(0,0,0,0.65) 54%,rgba(0,0,0,0) 71%);mask-image:radial-gradient(circle at 50% 50%,rgba(0,0,0,1) 36%,rgba(0,0,0,0.65) 54%,rgba(0,0,0,0) 71%);} html.dark .bg-background,html.dark [class*="bg-[#000000]"],html.dark [class*="bg-[#0a0a0a]"]{background-color:var(--background)!important;} html.dark .bg-surface,html.dark [class*="bg-[#0c0d0f]"],html.dark [class*="bg-[#111214]"]{background-color:color-mix(in srgb,var(--surface) 74%,transparent)!important;backdrop-filter:blur(18px)!important;} html.dark .bg-card,html.dark [class*="bg-[#060709]"],html.dark [class*="bg-[#141414]"],html.dark [class*="bg-[#161719]"]{background-color:color-mix(in srgb,var(--card) 68%,transparent)!important;backdrop-filter:blur(16px)!important;} main,header,aside{position:relative;z-index:2;} @keyframes td-aura-breathe{0%{opacity:.85;transform:scale(1)}100%{opacity:1;transform:scale(1.06)}} @keyframes td-float{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-8px) scale(1.015)}} @keyframes td-star-drift{0%{background-position:0 0,14px 18px,0 0}100%{background-position:52px 52px,-15px 47px,0 0}} @keyframes td-grid-scan{0%{background-position:0 0,0 0,0 0,0 0}100%{background-position:0 48px,0 48px,0 48px,0 0}} @keyframes td-pack-morph-sweep{0%{opacity:0;transform:scale(.96)}35%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.03)}} .td-anim-float{animation:td-float 4.6s ease-in-out infinite;} ${cfg.rawCss || ""}`;

  if (!bd) {
    bd = document.createElement("div");
    bd.id = BACKDROP_ID;
    document.body.prepend(bd);
  }
  bd.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:0;${backdropCss}`;
  if (!aura) {
    aura = document.createElement("div");
    aura.id = AURA_ID;
    document.body.prepend(aura);
  }
  aura.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:1;background:radial-gradient(circle at 78% 24%,${cfg.primary}4d 0%,${sec}26 34%,transparent 66%),radial-gradient(circle at 18% 82%,${sec}38 0%,${cfg.primary}1a 38%,transparent 68%);animation:td-aura-breathe 8s ease-in-out infinite alternate;`;
  const resolvedArt: ThemeArtworkType = cfg.artwork && cfg.artwork !== "auto" ? cfg.artwork : cfg.starlight ? "castle" : cfg.hudGrid ? "reactor" : "none";
  const artOpacity = Math.max(0, Math.min(50, cfg.artworkOpacity ?? 30)) / 100;
  const html = buildArtworkHtml(resolvedArt, cfg.customArtworkDataUrl);
  if (!html || artOpacity <= 0) {
    wm?.remove();
  } else {
    if (!wm) {
      wm = document.createElement("div");
      wm.id = WATERMARK_ID;
      wm.style.cssText = "position:fixed;right:20px;bottom:14px;pointer-events:none;z-index:20;transition:opacity 0.35s ease;";
      document.body.appendChild(wm);
    }
    wm.style.opacity = String(artOpacity);
    wm.innerHTML = html;
  }

  window.dispatchEvent(new CustomEvent("teledrive-theme-changed", { detail: { packId } }));
}

export function initCustomTheme(): void {
  const saved = loadCustomTheme();
  if (saved) applyCustomTheme(saved, false);
}

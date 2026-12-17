export type ThemeArtworkType = "auto" | "castle" | "agrabah" | "studio" | "reactor" | "shield" | "custom" | "none";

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
  starlight?: boolean;
  monoFont: boolean;
  artwork?: ThemeArtworkType;
  artworkOpacity?: number;
  customArtworkDataUrl?: string;
  rawCss?: string;
}

const STORAGE_KEY = "teledrive_custom_theme_v2";
const STYLE_TAG_ID = "teledrive-custom-theme-vars";
const WATERMARK_ID = "teledrive-theme-watermark";

export const THEME_PRESETS: CustomThemeConfig[] = [
  { name: "Aero Prism (Default)", primary: "#0b57d0", secondary: "#38bdf8", background: "", surface: "", card: "", foreground: "", border: "", radius: "0.75rem", glowIntensity: 0, glassBlur: 8, hudGrid: false, starlight: false, monoFont: false, artwork: "none", artworkOpacity: 16 },
  { name: "Disney Agrabah Lamp & Tiara", primary: "#06b6d4", secondary: "#fbbf24", background: "#050a18", surface: "#0a152e", card: "#102042", foreground: "#ecfeff", border: "#1e3a6e", radius: "1.2rem", glowIntensity: 80, glassBlur: 14, hudGrid: false, starlight: true, monoFont: false, artwork: "agrabah", artworkOpacity: 20 },
  { name: "Disney Castle Starlight", primary: "#3b82f6", secondary: "#fbbf24", background: "#060919", surface: "#0c132e", card: "#121c42", foreground: "#f8fafc", border: "#243673", radius: "1.15rem", glowIntensity: 75, glassBlur: 14, hudGrid: false, starlight: true, monoFont: false, artwork: "castle", artworkOpacity: 18 },
  { name: "Frozen Arendelle Ice", primary: "#38bdf8", secondary: "#a5b4fc", background: "#05111d", surface: "#0a1d30", card: "#102a45", foreground: "#f0f9ff", border: "#1e4976", radius: "1.1rem", glowIntensity: 80, glassBlur: 16, hudGrid: false, starlight: true, monoFont: false, artwork: "castle", artworkOpacity: 18 },
  { name: "Mickey Classic Studio", primary: "#e11d48", secondary: "#facc15", background: "#0b090d", surface: "#151118", card: "#1f1924", foreground: "#fffbeb", border: "#3f2e3e", radius: "1rem", glowIntensity: 65, glassBlur: 12, hudGrid: false, starlight: true, monoFont: false, artwork: "studio", artworkOpacity: 18 },
  { name: "Stark Mark LXXXV (Armor & Reactor)", primary: "#ef4444", secondary: "#f59e0b", background: "#090507", surface: "#130a0d", card: "#1c0f14", foreground: "#fef2f2", border: "#451a1f", radius: "0.5rem", glowIntensity: 80, glassBlur: 14, hudGrid: true, starlight: false, monoFont: true, artwork: "reactor", artworkOpacity: 20 },
  { name: "Arc Reactor HUD (Stark Cyan)", primary: "#00e5ff", secondary: "#3b82f6", background: "#040812", surface: "#081224", card: "#0d1b33", foreground: "#e0f7fa", border: "#163a5f", radius: "0.35rem", glowIntensity: 85, glassBlur: 16, hudGrid: true, starlight: false, monoFont: true, artwork: "reactor", artworkOpacity: 22 },
  { name: "Vibranium Shield & Wakanda", primary: "#a855f7", secondary: "#ec4899", background: "#070510", surface: "#100b21", card: "#181130", foreground: "#f5f3ff", border: "#3b2366", radius: "0.75rem", glowIntensity: 80, glassBlur: 14, hudGrid: true, starlight: false, monoFont: false, artwork: "shield", artworkOpacity: 20 },
];

function buildArtworkSvg(kind: ThemeArtworkType, p: string, s: string): string {
  if (kind === "agrabah") {
    return `<svg viewBox="0 0 460 360" fill="none" xmlns="http://w3.org" class="w-[430px] h-[340px]">
      <path d="M55 110 A42 42 0 1 0 102 162 A34 34 0 1 1 55 110 Z" fill="${s}" opacity="0.85"/>
      <path d="M165 130 L185 95 L205 122 L230 78 L255 122 L275 95 L295 130 Z" stroke="${s}" stroke-width="3" fill="${p}33"/>
      <polygon points="230,96 238,112 230,126 222,112" fill="${s}"/>
      <path d="M270 215 C245 180, 315 155, 290 115 C270 85, 335 65, 320 35" stroke="${p}" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 6"/>
      <path d="M140 285 C115 285, 95 262, 85 245 C105 248, 122 258, 142 262 C165 242, 225 242, 255 262 L315 232 C328 226, 336 236, 324 248 L275 282 C265 296, 240 304, 210 304 H175 L155 322 H245 L232 304" fill="${s}" stroke="${p}" stroke-width="2.5"/>
      <circle cx="360" cy="115" r="3" fill="${s}"/><circle cx="135" cy="70" r="3.5" fill="${s}"/><circle cx="385" cy="185" r="2.5" fill="${p}"/>
    </svg>`;
  }
  if (kind === "castle") {
    return `<svg viewBox="0 0 420 340" fill="none" xmlns="http://w3.org" class="w-[400px] h-[320px]">
      <path d="M40 245 C120 115, 290 115, 385 235" stroke="${s}" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.9"/>
      <polygon points="385,225 389,235 400,235 391,241 394,251 385,245 376,251 379,241 370,235 381,235" fill="${s}"/>
      <path d="M125 320 V220 H145 V185 L155 155 L165 185 V220 H185 V150 L210 95 L235 150 V220 H255 V185 L265 155 L275 185 V220 H295 V320 Z" fill="${p}"/>
      <path d="M196 320 V268 A14 14 0 0 1 224 268 V320 Z" fill="#050814"/>
      <circle cx="95" cy="140" r="3" fill="${s}"/><circle cx="325" cy="125" r="3.5" fill="${s}"/><circle cx="210" cy="65" r="4" fill="${s}"/>
    </svg>`;
  }
  if (kind === "studio") {
    return `<svg viewBox="0 0 380 340" fill="none" xmlns="http://w3.org" class="w-[350px] h-[310px]">
      <circle cx="190" cy="205" r="82" fill="${p}"/>
      <circle cx="118" cy="118" r="48" fill="${p}"/>
      <circle cx="262" cy="118" r="48" fill="${p}"/>
      <circle cx="190" cy="205" r="96" stroke="${s}" stroke-width="2" stroke-dasharray="8 6"/>
    </svg>`;
  }
  if (kind === "shield") {
    return `<svg viewBox="0 0 400 360" fill="none" xmlns="http://w3.org" class="w-[380px] h-[340px]">
      <circle cx="200" cy="185" r="140" stroke="${p}" stroke-width="14"/>
      <circle cx="200" cy="185" r="110" stroke="${s}" stroke-width="12"/>
      <circle cx="200" cy="185" r="80" stroke="${p}" stroke-width="12"/>
      <circle cx="200" cy="185" r="52" fill="${p}44"/>
      <polygon points="200,136 213,172 251,172 220,194 232,230 200,208 168,230 180,194 149,172 187,172" fill="${s}"/>
    </svg>`;
  }
  if (kind === "reactor") {
    return `<svg viewBox="0 0 460 360" fill="none" xmlns="http://w3.org" class="w-[430px] h-[340px]">
      <path d="M85 85 L125 55 L165 85 L158 175 L125 205 L92 175 Z" stroke="${s}" stroke-width="3" fill="${p}33"/>
      <polygon points="98,125 118,132 115,142 96,136" fill="${s}"/>
      <polygon points="152,125 132,132 135,142 154,136" fill="${s}"/>
      <path d="M102 168 H148" stroke="${s}" stroke-width="3"/>
      <circle cx="305" cy="195" r="125" stroke="${p}" stroke-width="2" stroke-dasharray="14 8"/>
      <circle cx="305" cy="195" r="95" stroke="${s}" stroke-width="3" stroke-dasharray="32 12"/>
      <circle cx="305" cy="195" r="66" stroke="${p}" stroke-width="4"/>
      <polygon points="305,138 355,225 255,225" stroke="${s}" stroke-width="3" fill="${p}28"/>
      <circle cx="305" cy="192" r="22" fill="${p}" opacity="0.85"/>
    </svg>`;
  }
  return "";
}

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
  let wm = document.getElementById(WATERMARK_ID) as HTMLDivElement | null;
  if (!cfg || cfg.name === "Aero Prism (Default)") {
    localStorage.removeItem(STORAGE_KEY);
    if (tag) tag.remove();
    if (wm) wm.remove();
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
    `--radius: ${cfg.radius || "0.75rem"};`,
  ];
  if (cfg.background) vars.push(`--background: ${cfg.background};`);
  if (cfg.surface) vars.push(`--surface: ${cfg.surface};`);
  if (cfg.card) vars.push(`--card: ${cfg.card};`, `--popover: ${cfg.card};`);
  if (cfg.foreground) vars.push(`--foreground: ${cfg.foreground};`, `--card-foreground: ${cfg.foreground};`);
  if (cfg.border) vars.push(`--border: ${cfg.border};`, `--input: ${cfg.border};`);

  const backdropCss = cfg.starlight
    ? `background-image: radial-gradient(${sec}55 1.5px, transparent 1.5px), radial-gradient(${cfg.primary}40 1px, transparent 1px), radial-gradient(circle at 50% 0%, ${cfg.primary}22 0%, transparent 65%); background-size: 52px 52px, 29px 29px, 100% 100%; background-position: 0 0, 14px 18px, 0 0;`
    : cfg.hudGrid
    ? `background-image: radial-gradient(${cfg.primary}26 1px, transparent 1px), linear-gradient(to right, ${cfg.primary}10 1px, transparent 1px), linear-gradient(to bottom, ${cfg.primary}10 1px, transparent 1px); background-size: 24px 24px, 48px 48px, 48px 48px;`
    : "";
  const fontCss = cfg.monoFont
    ? `--font-sans: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace; --font-heading: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace;`
    : "";
  const glowCss = glow > 0
    ? `main, header, aside nav a[aria-current="page"], [data-slot="card"], .rounded-2xl, .rounded-3xl { box-shadow: 0 0 ${Math.round(18 * glow)}px ${cfg.primary}${Math.round(45 * glow).toString(16).padStart(2, "0")}, inset 0 0 ${Math.round(10 * glow)}px ${sec}${Math.round(25 * glow).toString(16).padStart(2, "0")} !important; }`
    : "";

  tag.textContent = `:root, .dark { ${vars.join(" ")} ${fontCss} }
body, #root { ${backdropCss} backdrop-filter: blur(${blur}px); }
main, header, aside { backdrop-filter: blur(${blur}px) !important; }
${glowCss}
${cfg.rawCss || ""}`;

  const resolvedArt: ThemeArtworkType =
    cfg.artwork && cfg.artwork !== "auto"
      ? cfg.artwork
      : cfg.starlight
      ? "castle"
      : cfg.hudGrid
      ? "reactor"
      : "none";
  const artOpacity = Math.max(0, Math.min(40, cfg.artworkOpacity ?? 18)) / 100;
  const html =
    resolvedArt === "custom" && cfg.customArtworkDataUrl
      ? `<img src="${cfg.customArtworkDataUrl}" alt="" class="max-w-[380px] max-h-[340px] object-contain select-none" />`
      : buildArtworkSvg(resolvedArt, cfg.primary, sec);

  if (!html || artOpacity <= 0) {
    if (wm) wm.remove();
  } else {
    if (!wm) {
      wm = document.createElement("div");
      wm.id = WATERMARK_ID;
      wm.style.cssText = "position:fixed;right:20px;bottom:16px;pointer-events:none;z-index:20;transition:opacity 0.25s ease;";
      document.body.appendChild(wm);
    }
    wm.style.opacity = String(artOpacity);
    wm.innerHTML = html;
  }
}

export function initCustomTheme(): void {
  const saved = loadCustomTheme();
  if (saved) applyCustomTheme(saved);
}


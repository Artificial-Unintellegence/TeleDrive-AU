import { TeleFile } from "@/lib/types";

export interface CinemaItem {
  file: TeleFile;
  title: string;
  year?: string;
  quality?: string;
  season?: number;
  episode?: number;
  kind: "movie" | "series";
  subtitleFiles: TeleFile[];
  posterGradient: string;
  progressPct: number;
  resumeSeconds: number;
}

const VIDEO_RE = /\.(mp4|mkv|webm|mov|avi|m4v|ts|m2ts)$/i;
const SUB_RE = /\.(srt|vtt)$/i;
const GRADIENTS = [
  "from-indigo-950 via-slate-900 to-cyan-950",
  "from-violet-950 via-slate-900 to-fuchsia-950",
  "from-sky-950 via-slate-900 to-emerald-950",
  "from-amber-950 via-slate-900 to-rose-950",
];

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function parseMediaFilename(name: string) {
  const stem = name.replace(/\.[^.]+$/, "");
  const norm = stem.replace(/[._]+/g, " ").trim();
  const qm = norm.match(/(2160p|4K|1080p|720p|480p|HDR10?|DV|BluRay|WEB-DL|WEBRip)/i);
  const sem = norm.match(/S(\d{1,2})\s*E(\d{1,3})/i);
  const ym = norm.match(/(19\d{2}|20\d{2})/);
  let title = norm;
  if (sem && sem.index && sem.index > 1) title = norm.slice(0, sem.index);
  else if (ym && ym.index && ym.index > 1) title = norm.slice(0, ym.index);
  else if (qm && qm.index && qm.index > 1) title = norm.slice(0, qm.index);
  title = title.replace(/[\[(].*?[\])]/g, "").replace(/[-–]+$/, "").trim() || stem;
  return {
    title,
    year: ym ? ym[1] : undefined,
    quality: qm ? qm[1].toUpperCase() : undefined,
    season: sem ? parseInt(sem[1], 10) : undefined,
    episode: sem ? parseInt(sem[2], 10) : undefined,
    kind: (sem ? "series" : "movie") as "movie" | "series",
  };
}

const WATCH_KEY = "teleflix.watchProgress.v1";
export function getWatchProgressMap(): Record<string, { position: number; duration: number }> {
  try { return JSON.parse(localStorage.getItem(WATCH_KEY) || "{}"); } catch { return {}; }
}
export function saveWatchProgress(fileId: string, position: number, duration: number): void {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
  try {
    const map = getWatchProgressMap();
    map[fileId] = { position, duration };
    localStorage.setItem(WATCH_KEY, JSON.stringify(map));
  } catch {}
}
export function buildCinemaCatalog(files: TeleFile[]): CinemaItem[] {
  const active = files.filter((f) => !f.trashed && !f.archived);
  const subsByFolder = new Map<string, TeleFile[]>();
  for (const f of active) {
    if (SUB_RE.test(f.name)) {
      const k = f.folderPath || "/";
      subsByFolder.set(k, [...(subsByFolder.get(k) || []), f]);
    }
  }
  const wpMap = getWatchProgressMap();
  return active
    .filter((f) => VIDEO_RE.test(f.name) || (f.mime || "").startsWith("video/"))
    .map((f) => {
      const parsed = parseMediaFilename(f.name);
      const stem = f.name.replace(/\.[^.]+$/, "").toLowerCase();
      const fSubs = subsByFolder.get(f.folderPath || "/") || [];
      const mSubs = fSubs.filter((s) => s.name.toLowerCase().startsWith(stem));
      const wp = wpMap[f.id];
      const pct = wp && wp.duration > 0 ? Math.min(100, Math.round((wp.position / wp.duration) * 100)) : 0;
      return {
        file: f,
        ...parsed,
        subtitleFiles: mSubs.length > 0 ? mSubs : fSubs.slice(0, 3),
        posterGradient: GRADIENTS[hashStr(f.id) % GRADIENTS.length],
        progressPct: pct,
        resumeSeconds: wp && pct < 95 ? wp.position : 0,
      };
    })
    .sort((a, b) => (b.file.uploadedAt || 0) - (a.file.uploadedAt || 0));
}

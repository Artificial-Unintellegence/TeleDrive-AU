import { useMemo, useState } from "react";
import { Film, Play, Sparkles, Search, Subtitles } from "lucide-react";
import { useFileStore } from "@/stores/fileStore";
import { buildCinemaCatalog, CinemaItem } from "@/lib/media/cinemaLibrary";
import { CinemaPlayerModal } from "@/components/cinema/CinemaPlayerModal";
import { useTvEnvironment, useTvSpatialNavigation } from "@/lib/media/tvPlatform";
function formatFileSize(b: number): string { if (!b) return "0 B"; const u = ["B","KB","MB","GB","TB"]; const i = Math.min(4, Math.floor(Math.log(b)/Math.log(1024))); return (b/Math.pow(1024,i)).toFixed(i>1?1:0)+" "+u[i]; }

export default function CinemaPage() {
  const files = useFileStore((s) => s.files);
  const catalog = useMemo(() => buildCinemaCatalog(files), [files]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "movie" | "series">("all");
  const [activeItem, setActiveItem] = useState<CinemaItem | null>(null);
  const tv = useTvEnvironment();
  useTvSpatialNavigation(!activeItem);

  const filtered = useMemo(() => catalog.filter((it) => {
    if (filter !== "all" && it.kind !== filter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return it.title.toLowerCase().includes(q) || it.file.name.toLowerCase().includes(q);
    }
    return true;
  }), [catalog, filter, query]);

  const cw = useMemo(() => catalog.filter((it) => it.progressPct > 2 && it.progressPct < 95), [catalog]);
  const featured = filtered[0] || catalog[0] || null;

  return (
    <div className="min-h-full bg-[#070B14] text-slate-100 pb-16 select-none">
      {/* TeleFlix Brand Banner Header */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-[#070B14]/95 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-3.5">
          <img src="/logo.png" alt="TeleFlix" className="h-10 w-10 object-contain drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl font-black tracking-tight bg-gradient-to-r from-white via-sky-200 to-cyan-400 bg-clip-text text-transparent">
                TeleFlix
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-400/30">
                {tv.label}
              </span>
            </div>
            <span className="text-[11px] font-medium tracking-wide text-slate-400">
              By Artificial-Unintellegence
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "movie", "series"] as const).map((tab) => (
            <button key={tab} type="button" data-tv-focus="true" onClick={() => setFilter(tab)}
              className={`px-4 py-2 rounded-full text-xs font-semibold capitalize transition focus:ring-4 focus:ring-sky-400 outline-none ${filter === tab ? "bg-sky-500 text-slate-950" : "bg-white/10 text-slate-300 hover:bg-white/15"}`}>
              {tab === "all" ? "All Media" : tab === "movie" ? "Movies" : "TV Shows"}
            </button>
          ))}
          <div className="relative ml-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search TeleFlix..."
              className="pl-9 pr-4 py-2 rounded-full bg-white/10 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 w-44 sm:w-56" />
          </div>
        </div>
      </div>

      {featured && (
        <div className="px-6 pt-6">
          <div className={`relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r ${featured.posterGradient} p-6 sm:p-10 shadow-2xl`}>
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-300">
                <Sparkles className="h-4 w-4" /><span>FEATURED ON TELEFLIX</span>
                {featured.quality && <span className="px-2 py-0.5 rounded bg-black/40 border border-white/15 text-white">{featured.quality}</span>}
                {featured.year && <span>• {featured.year}</span>}
              </div>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">{featured.title}</h2>
              <p className="text-xs text-slate-300 truncate">{featured.file.name} • {formatFileSize(featured.file.size)}</p>
              <div className="pt-2">
                <button type="button" data-tv-focus="true" onClick={() => setActiveItem(featured)}
                  className="flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-white text-slate-950 hover:bg-sky-100 font-bold text-sm shadow-lg focus:ring-4 focus:ring-sky-400 outline-none transition focus:scale-105">
                  <Play className="h-5 w-5 fill-current" /><span>{featured.progressPct > 2 ? "Resume Movie" : "Play Now"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {cw.length > 0 && (
        <section className="px-6 pt-8 space-y-4">
          <h3 className="text-lg font-bold text-white">Continue Watching</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {cw.map((it) => <PosterCard key={it.file.id} item={it} onSelect={setActiveItem} />)}
          </div>
        </section>
      )}
      <section className="px-6 pt-8 space-y-4">
        <h3 className="text-lg font-bold text-white">{filter === "movie" ? "Movies" : filter === "series" ? "TV Series" : "Media Library"}</h3>
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center space-y-3">
            <Film className="h-10 w-10 text-sky-400 mx-auto" />
            <h4 className="text-base font-semibold">No video files in your TeleDrive yet</h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto">Upload MP4, MKV, WebM, or MOV files to your Telegram channel to stream them here with remote D-Pad controls.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filtered.map((it) => <PosterCard key={it.file.id} item={it} onSelect={setActiveItem} />)}
          </div>
        )}
      </section>
      <CinemaPlayerModal item={activeItem} onClose={() => setActiveItem(null)} />
    </div>
  );
}

function PosterCard({ item, onSelect }: { item: CinemaItem; onSelect: (it: CinemaItem) => void }) {
  return (
    <button type="button" data-tv-focus="true" onClick={() => onSelect(item)}
      className="group relative flex flex-col text-left rounded-2xl overflow-hidden bg-slate-900/90 border border-white/10 focus:border-sky-400 focus:ring-4 focus:ring-sky-400 outline-none transition-all focus:scale-[1.03] hover:scale-[1.02]">
      <div className={`relative aspect-[2/3] w-full bg-gradient-to-br ${item.posterGradient} p-4 flex flex-col justify-between`}>
        <div className="flex items-center justify-between gap-1">
          {item.quality ? <span className="px-2 py-0.5 rounded-md bg-black/60 text-[10px] font-bold text-sky-300 border border-white/10">{item.quality}</span> : <span />}
          {item.subtitleFiles.length > 0 && <span className="px-1.5 py-0.5 rounded-md bg-black/60 text-[10px] text-slate-200 flex items-center gap-1"><Subtitles className="h-3 w-3" /> CC</span>}
        </div>
        <div className="my-auto flex items-center justify-center">
          <div className="h-12 w-12 rounded-full bg-white/15 group-focus:bg-sky-500 group-focus:text-slate-950 flex items-center justify-center transition"><Play className="h-5 w-5 fill-current ml-0.5" /></div>
        </div>
        <div>
          <p className="text-sm font-bold text-white line-clamp-2">{item.title}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{item.season !== undefined && item.episode !== undefined ? `S${String(item.season).padStart(2, "0")}E${String(item.episode).padStart(2, "0")}` : item.year || formatFileSize(item.file.size)}</p>
        </div>
        {item.progressPct > 0 && <div className="absolute bottom-0 inset-x-0 h-1.5 bg-black/60"><div className="h-full bg-sky-400" style={{ width: `${item.progressPct}%` }} /></div>}
      </div>
    </button>
  );
}

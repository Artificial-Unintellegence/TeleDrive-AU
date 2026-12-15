import { bootstrapTeleDrive } from "@/lib/telegram/bootstrap";
import { useEffect, useMemo, useState } from "react";
import { Film, Play, Sparkles, Search, Subtitles } from "lucide-react";
import { useFileStore } from "@/stores/fileStore";
import { buildCinemaCatalog, CinemaItem, MediaRegion } from "@/lib/media/cinemaLibrary";
import { CinemaPlayerModal } from "@/components/cinema/CinemaPlayerModal";
import { TeleFlixBrandBanner } from "@/components/cinema/TeleFlixBrandBanner";
import { useTvEnvironment, useTvSpatialNavigation } from "@/lib/media/tvPlatform";

function formatFileSize(b: number): string { if (!b) return "0 B"; const u = ["B","KB","MB","GB","TB"]; const i = Math.min(4, Math.floor(Math.log(b)/Math.log(1024))); return (b/Math.pow(1024,i)).toFixed(i>1?1:0)+" "+u[i]; }
const REGIONS: Array<"All" | MediaRegion> = ["All", "Bollywood", "Hollywood", "Korean", "South Indian", "Anime", "World"];

export default function CinemaPage() {
  const files = useFileStore((s) => s.files);
  const catalog = useMemo(() => buildCinemaCatalog(files), [files]);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "movie" | "series">("all");
  const [regionFilter, setRegionFilter] = useState<"All" | MediaRegion>("All");
  const [activeItem, setActiveItem] = useState<CinemaItem | null>(null);
  const tv = useTvEnvironment();
  useTvSpatialNavigation(!activeItem);
  useEffect(() => {
    const id = window.setInterval(() => { void bootstrapTeleDrive().catch(() => {}); }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const filtered = useMemo(() => catalog.filter((it) => {
    if (kindFilter !== "all" && it.kind !== kindFilter) return false;
    if (regionFilter !== "All" && it.region !== regionFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return it.title.toLowerCase().includes(q) || it.file.name.toLowerCase().includes(q);
    }
    return true;
  }), [catalog, kindFilter, regionFilter, query]);

  const cw = useMemo(() => catalog.filter((it) => it.progressPct > 2 && it.progressPct < 95), [catalog]);
  const featured = filtered[0] || catalog[0] || null;
  const activeRegions = useMemo(() => REGIONS.slice(1).filter((r) => filtered.some((it) => it.region === r)), [filtered]);

  return (
    <div className="min-h-full bg-[#060911] text-slate-100 pb-16 select-none">
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-[#060911]/95 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-3.5">
          <img src="/logo.png" alt="TeleFlix" className="h-9 w-9 object-contain" />
          <TeleFlixBrandBanner size="sm" />
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#E5A00D]/20 text-[#E5A00D] border border-[#E5A00D]/40">{tv.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "movie", "series"] as const).map((tab) => (
            <button key={tab} type="button" data-tv-focus="true" onClick={() => setKindFilter(tab)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition focus:ring-4 focus:ring-[#E5A00D] outline-none ${kindFilter === tab ? "bg-[#E5A00D] text-slate-950" : "bg-white/10 text-slate-300 hover:bg-white/15"}`}>
              {tab === "all" ? "All" : tab === "movie" ? "Movies" : "Web Series"}
            </button>
          ))}
          <div className="relative ml-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search TeleFlix..."
              className="pl-9 pr-4 py-2 rounded-full bg-white/10 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E5A00D] w-44 sm:w-56" />
          </div>
        </div>
      </div>
      <div className="px-6 pt-4 flex items-center gap-2 overflow-x-auto pb-1">
        {REGIONS.map((reg) => (
          <button key={reg} type="button" data-tv-focus="true" onClick={() => setRegionFilter(reg)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition focus:ring-4 focus:ring-[#E5A00D] outline-none ${regionFilter === reg ? "bg-white text-slate-950" : "bg-white/10 text-slate-300 hover:bg-white/15"}`}>
            {reg}
          </button>
        ))}
      </div>

      {featured && (
        <div className="px-6 pt-5">
          <div className={`relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r ${featured.posterGradient} p-6 sm:p-10 shadow-2xl`}>
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#E5A00D]">
                <Sparkles className="h-4 w-4" /><span>{featured.region.toUpperCase()} • {featured.kind === "series" ? "WEB SERIES" : "MOVIE"}</span>
                {featured.quality && <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15 text-white">{featured.quality}</span>}
                {featured.year && <span>• {featured.year}</span>}
              </div>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">{featured.title}</h2>
              <p className="text-xs text-slate-300 truncate">{featured.file.name} • {formatFileSize(featured.file.size)}</p>
              <div className="pt-2">
                <button type="button" data-tv-focus="true" onClick={() => setActiveItem(featured)}
                  className="flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#E5A00D] text-slate-950 hover:bg-amber-400 font-extrabold text-sm shadow-lg focus:ring-4 focus:ring-white outline-none transition focus:scale-105">
                  <Play className="h-5 w-5 fill-current" /><span>{featured.progressPct > 2 ? "Resume" : "Play Now"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {cw.length > 0 && (
        <section className="px-6 pt-8 space-y-3"><h3 className="text-lg font-bold text-white">Continue Watching</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">{cw.map((it) => <PosterCard key={it.file.id} item={it} onSelect={setActiveItem} />)}</div>
        </section>
      )}
      {filtered.length === 0 ? (
        <div className="mx-6 mt-8 rounded-2xl border border-white/10 bg-white/5 p-12 text-center space-y-3">
          <Film className="h-10 w-10 text-[#E5A00D] mx-auto" /><h4 className="text-base font-semibold">No matching titles found</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">Upload movies or web series to your Telegram channels—TeleFlix sorts them automatically into Movies, Web Series, Bollywood, Hollywood, Korean, and more.</p>
        </div>
      ) : regionFilter === "All" && activeRegions.length > 1 ? (
        activeRegions.map((reg) => (
          <section key={reg} className="px-6 pt-8 space-y-3">
            <h3 className="text-lg font-bold text-white">{reg} {kindFilter === "series" ? "Web Series" : kindFilter === "movie" ? "Movies" : ""}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filtered.filter((it) => it.region === reg).map((it) => <PosterCard key={it.file.id} item={it} onSelect={setActiveItem} />)}
            </div>
          </section>
        ))
      ) : (
        <section className="px-6 pt-8 space-y-3">
          <h3 className="text-lg font-bold text-white">{regionFilter === "All" ? (kindFilter === "series" ? "Web Series" : kindFilter === "movie" ? "Movies" : "All Media") : regionFilter}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">{filtered.map((it) => <PosterCard key={it.file.id} item={it} onSelect={setActiveItem} />)}</div>
        </section>
      )}
      <CinemaPlayerModal item={activeItem} onClose={() => setActiveItem(null)} />
    </div>
  );
}

function PosterCard({ item, onSelect }: { item: CinemaItem; onSelect: (it: CinemaItem) => void }) {
  return (
    <button type="button" data-tv-focus="true" onClick={() => onSelect(item)}
      className="group relative flex flex-col text-left rounded-2xl overflow-hidden bg-slate-900/90 border border-white/10 focus:border-[#E5A00D] focus:ring-4 focus:ring-[#E5A00D] outline-none transition-all focus:scale-[1.03] hover:scale-[1.02]">
      <div className={`relative aspect-[2/3] w-full bg-gradient-to-br ${item.posterGradient} p-4 flex flex-col justify-between`}>
        <div className="flex items-center justify-between gap-1">
          <span className="px-2 py-0.5 rounded-md bg-black/60 text-[10px] font-bold text-[#E5A00D] border border-white/10">{item.region}</span>
          {item.subtitleFiles.length > 0 && <span className="px-1.5 py-0.5 rounded-md bg-black/60 text-[10px] text-slate-200 flex items-center gap-1"><Subtitles className="h-3 w-3" /> CC</span>}
        </div>
        <div className="my-auto flex items-center justify-center"><div className="h-12 w-12 rounded-full bg-white/15 group-focus:bg-[#E5A00D] group-focus:text-slate-950 flex items-center justify-center transition"><Play className="h-5 w-5 fill-current ml-0.5" /></div></div>
        <div>
          <p className="text-sm font-bold text-white line-clamp-2">{item.title}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{item.season !== undefined && item.episode !== undefined ? `S${String(item.season).padStart(2, "0")}E${String(item.episode).padStart(2, "0")}` : item.year || formatFileSize(item.file.size)}</p>
        </div>
        {item.progressPct > 0 && <div className="absolute bottom-0 inset-x-0 h-1.5 bg-black/60"><div className="h-full bg-[#E5A00D]" style={{ width: `${item.progressPct}%` }} /></div>}
      </div>
    </button>
  );
}

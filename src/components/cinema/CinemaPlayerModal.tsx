import { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause, RotateCcw, RotateCw, Volume2, VolumeX, Maximize, Subtitles, Cast, ArrowLeft, Loader2 } from "lucide-react";
import { CinemaItem, saveWatchProgress } from "@/lib/media/cinemaLibrary";
import { createCinemaPlayableUrl, loadSubtitleTrackUrl } from "@/lib/media/cinemaStreamer";
import { useTvEnvironment, useTvSpatialNavigation } from "@/lib/media/tvPlatform";
function formatFileSize(b: number): string { if (!b) return "0 B"; const u = ["B","KB","MB","GB","TB"]; const i = Math.min(4, Math.floor(Math.log(b)/Math.log(1024))); return (b/Math.pow(1024,i)).toFixed(i>1?1:0)+" "+u[i]; }

function fmtClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

export function CinemaPlayerModal({ item, onClose }: { item: CinemaItem | null; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [subUrl, setSubUrl] = useState<string | null>(null);
  const [subOn, setSubOn] = useState(true);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("Connecting TeleFlix...");
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [osd, setOsd] = useState(true);
  const timerRef = useRef<number | null>(null);
  const tv = useTvEnvironment();

  const bumpOsd = useCallback(() => {
    setOsd(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setOsd(false);
    }, 4500);
  }, []);
  useTvSpatialNavigation(Boolean(item), onClose);

  useEffect(() => {
    if (!item) return;
    const ac = new AbortController();
    let vUrl: string | null = null, sUrl: string | null = null;
    setUrl(null); setSubUrl(null); setErr(null); setPct(5);
    (async () => {
      try {
        if (item.subtitleFiles[0]) {
          sUrl = await loadSubtitleTrackUrl(item.subtitleFiles[0]).catch(() => null);
          if (!ac.signal.aborted && sUrl) setSubUrl(sUrl);
        }
        vUrl = await createCinemaPlayableUrl(item.file, (p, l) => {
          if (!ac.signal.aborted) { setPct(p); setStatus(l); }
        }, ac.signal);
        if (!ac.signal.aborted) setUrl(vUrl);
      } catch (e: any) { if (!ac.signal.aborted) setErr(e?.message || "Stream error"); }
    })();
    return () => { ac.abort(); if (vUrl) URL.revokeObjectURL(vUrl); if (sUrl) URL.revokeObjectURL(sUrl); };
  }, [item]);

  if (!item) return null;
  return (
    <div ref={boxRef} onMouseMove={bumpOsd} onClick={bumpOsd} className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between select-none">
      <div className={`relative z-20 flex items-center justify-between px-6 py-5 bg-gradient-to-b from-black/90 to-transparent transition-opacity ${osd || !url ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
        <div className="flex items-center gap-4">
          <button type="button" data-tv-focus="true" onClick={onClose} className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 focus:ring-4 focus:ring-sky-400 outline-none text-sm font-semibold">
            <ArrowLeft className="h-5 w-5" /><span>Back</span>
          </button>
          <div>
            <h2 className="text-xl font-bold">{item.title}</h2>
            <p className="text-xs text-slate-300">{[item.year, item.quality, formatFileSize(item.file.size), tv.label].filter(Boolean).join(" • ")}</p>
          </div>
        </div>
        {(tv.supportsAirPlay || tv.supportsRemotePlayback) && (
          <button type="button" data-tv-focus="true" onClick={() => {
            const v = videoRef.current as any;
            if (v?.webkitShowPlaybackTargetPicker) v.webkitShowPlaybackTargetPicker();
            else if (v?.remote?.prompt) v.remote.prompt().catch(() => {});
          }} className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-sky-500/20 border border-sky-400/40 focus:ring-4 focus:ring-sky-400 outline-none text-sm font-semibold text-sky-200">
            <Cast className="h-4 w-4" /><span>Cast / AirPlay</span>
          </button>
        )}
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        {!url && !err && (
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-sky-400" />
            <div className="text-lg font-semibold">{status}</div>
            <div className="w-72 h-2 rounded-full bg-white/15 overflow-hidden"><div className="h-full bg-sky-400 transition-all" style={{ width: `${Math.max(8, pct)}%` }} /></div>
          </div>
        )}
        {err && <div className="text-center space-y-4"><p className="text-rose-400 font-semibold">{err}</p><button type="button" data-tv-focus="true" onClick={onClose} className="px-5 py-2 rounded-full bg-white/15 focus:ring-4 focus:ring-sky-400 outline-none">Close</button></div>}
        {url && (
          <video ref={videoRef} src={url} autoPlay playsInline className="w-full h-full object-contain"
            onLoadedMetadata={(e) => { const v = e.currentTarget; setDur(v.duration || 0); if (item.resumeSeconds > 5 && item.resumeSeconds < (v.duration || 0) - 10) v.currentTime = item.resumeSeconds; }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => { const v = e.currentTarget; setCur(v.currentTime); if (Math.floor(v.currentTime) % 5 === 0) saveWatchProgress(item.file.id, v.currentTime, v.duration); }}>
            {subUrl && subOn && <track kind="subtitles" src={subUrl} srcLang="en" label="Subtitles" default />}
          </video>
        )}
      </div>
      {url && (
        <div className={`relative z-20 px-6 pb-6 pt-10 bg-gradient-to-t from-black/95 to-transparent transition-opacity ${osd ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-xs font-mono text-slate-300 w-14 text-right">{fmtClock(cur)}</span>
            <input type="range" min={0} max={dur || 100} step={1} value={cur} onChange={(e) => { const t = Number(e.target.value); if (videoRef.current) videoRef.current.currentTime = t; setCur(t); }} className="flex-1 accent-sky-400 h-2 bg-white/20 rounded-lg cursor-pointer" />
            <span className="text-xs font-mono text-slate-300 w-14">{fmtClock(dur)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button type="button" data-tv-focus="true" onClick={() => { const v = videoRef.current; if (v) v.paused ? void v.play() : v.pause(); }} className="flex items-center gap-2 px-5 py-3 rounded-full bg-sky-500 text-slate-950 font-bold focus:ring-4 focus:ring-white outline-none">
                {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}<span>{playing ? "Pause" : "Play"}</span>
              </button>
              <button type="button" data-tv-focus="true" onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 15); }} className="p-3 rounded-full bg-white/10 focus:ring-4 focus:ring-sky-400 outline-none"><RotateCcw className="h-5 w-5" /></button>
              <button type="button" data-tv-focus="true" onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.min(dur, videoRef.current.currentTime + 30); }} className="p-3 rounded-full bg-white/10 focus:ring-4 focus:ring-sky-400 outline-none"><RotateCw className="h-5 w-5" /></button>
              <button type="button" data-tv-focus="true" onClick={() => { if (videoRef.current) { videoRef.current.muted = !videoRef.current.muted; setMuted(videoRef.current.muted); } }} className="p-3 rounded-full bg-white/10 focus:ring-4 focus:ring-sky-400 outline-none">{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</button>
            </div>
            <div className="flex items-center gap-3">
              {subUrl && <button type="button" data-tv-focus="true" onClick={() => setSubOn((v) => !v)} className="flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold bg-white/10 focus:ring-4 focus:ring-sky-400 outline-none"><Subtitles className="h-4 w-4" /><span>{subOn ? "CC On" : "CC Off"}</span></button>}
              <button type="button" data-tv-focus="true" onClick={() => document.fullscreenElement ? void document.exitFullscreen() : void boxRef.current?.requestFullscreen()} className="p-3 rounded-full bg-white/10 focus:ring-4 focus:ring-sky-400 outline-none"><Maximize className="h-5 w-5" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

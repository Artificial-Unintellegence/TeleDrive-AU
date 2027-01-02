import { useEffect, useState } from "react";

export type TvOsKind =
  | "android-tv" | "google-tv" | "fire-tv"
  | "webos" | "tizen" | "vidaa" | "tvos" | "roku" | "standard";

export interface TvEnvironment {
  isTv: boolean;
  os: TvOsKind;
  label: string;
  supportsAirPlay: boolean;
  supportsRemotePlayback: boolean;
}

export function detectTvEnvironment(): TvEnvironment {
  if (typeof navigator === "undefined") {
    return { isTv: false, os: "standard", label: "TeleFlix", supportsAirPlay: false, supportsRemotePlayback: false };
  }
  const ua = navigator.userAgent || "";
  const w = window as any;
  let os: TvOsKind = "standard";
  if (w.webOS || /Web0S|webOS|NetCast/i.test(ua)) os = "webos";
  else if (w.tizen || /Tizen/i.test(ua)) os = "tizen";
  else if (/VIDAA|Hisense/i.test(ua)) os = "vidaa";
  else if (/AFT[A-Z0-9]+|FireTV/i.test(ua)) os = "fire-tv";
  else if (/GoogleTV/i.test(ua)) os = "google-tv";
  else if (/Android TV|BRAVIA|MIBOX|SHIELD|SmartTV|TV/i.test(ua)) os = "android-tv";
  else if (/AppleTV|tvOS/i.test(ua)) os = "tvos";
  else if (/Roku/i.test(ua)) os = "roku";
  const labels: Record<TvOsKind, string> = {
    "android-tv": "Android TV", "google-tv": "Google TV",
    "fire-tv": "Amazon Fire TV", webos: "LG webOS",
    tizen: "Samsung Tizen", vidaa: "Hisense VIDAA",
    tvos: "Apple tvOS", roku: "Roku OS", standard: "Cinema Mode",
  };
  return {
    isTv: os !== "standard",
    os,
    label: labels[os],
    supportsAirPlay: typeof w.WebKitPlaybackTargetAvailabilityEvent !== "undefined",
    supportsRemotePlayback: typeof HTMLVideoElement !== "undefined" && "remote" in HTMLVideoElement.prototype,
  };
}

export function useTvEnvironment(): TvEnvironment {
  const [env] = useState<TvEnvironment>(() => detectTvEnvironment());
  return env;
}

export function moveSpatialFocus(dir: "up" | "down" | "left" | "right"): boolean {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-tv-focus="true"]'))
    .filter((el) => el.offsetParent !== null && !(el as HTMLButtonElement).disabled);
  if (nodes.length === 0) return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active || !nodes.includes(active)) {
    nodes[0].focus();
    nodes[0].scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    return true;
  }
  const cur = active.getBoundingClientRect();
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of nodes) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;
    if ((dir === "left" && dx >= -8) || (dir === "right" && dx <= 8)) continue;
    if ((dir === "up" && dy >= -8) || (dir === "down" && dy <= 8)) continue;
    const primary = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy);
    const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
    const score = primary + cross * 2.4;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    return true;
  }
  return false;
}

export function useTvSpatialNavigation(enabled: boolean, onBack?: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape" || e.key === "BrowserBack" || e.keyCode === 461 || e.keyCode === 10009) {
        if (onBack) { e.preventDefault(); onBack(); }
        return;
      }
      if (e.key === "ArrowUp" && moveSpatialFocus("up")) e.preventDefault();
      else if (e.key === "ArrowDown" && moveSpatialFocus("down")) e.preventDefault();
      else if (e.key === "ArrowLeft" && moveSpatialFocus("left")) e.preventDefault();
      else if (e.key === "ArrowRight" && moveSpatialFocus("right")) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, onBack]);
}

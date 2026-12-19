import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getActiveThemePack, type ThemePackId } from "@/lib/theme/customTheme";

interface FolderIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function FolderIcon({ className, size = "md", ...props }: FolderIconProps) {
  const [pack, setPack] = useState<ThemePackId>(() => getActiveThemePack());

  useEffect(() => {
    const onChange = () => setPack(getActiveThemePack());
    window.addEventListener("teledrive-theme-changed", onChange);
    return () => window.removeEventListener("teledrive-theme-changed", onChange);
  }, []);

  const sizeClasses = { sm: "h-4.5 w-4.5", md: "h-5 w-5", lg: "h-8 w-8" };

  if (pack === "marvel-mark85" || pack === "marvel-reactor") {
    const c1 = pack === "marvel-mark85" ? "#ef4444" : "#00e5ff";
    const c2 = pack === "marvel-mark85" ? "#f59e0b" : "#3b82f6";
    return (
      <svg className={cn("shrink-0 transition-transform duration-200 group-hover:scale-105", sizeClasses[size], className)} viewBox="0 0 24 24" fill="none" {...props}>
        <path d="M3 6.5L5.5 4H10.5L12.5 6H19.5L21 7.5V18.5L19.5 20H4.5L3 18.5V6.5Z" fill={c1} fillOpacity="0.22" stroke={c1} strokeWidth="1.6" />
        <polygon points="12,9.5 14.8,14.5 9.2,14.5" fill={c2} fillOpacity="0.45" stroke={c2} strokeWidth="1.2" />
        <circle cx="12" cy="13" r="1.4" fill="#ffffff" />
      </svg>
    );
  }

  if (pack === "marvel-wakanda") {
    return (
      <svg className={cn("shrink-0 transition-transform duration-200 group-hover:scale-105", sizeClasses[size], className)} viewBox="0 0 24 24" fill="none" {...props}>
        <path d="M3 6L6 4H10L12 6H19L21 8V18L19 20H5L3 18V6Z" fill="#a855f7" fillOpacity="0.24" stroke="#a855f7" strokeWidth="1.6" />
        <path d="M9 11L12 15L15 11M8 13.5L12 18L16 13.5" stroke="#ec4899" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (pack.startsWith("disney-")) {
    const c1 = pack === "disney-agrabah" ? "#06b6d4" : pack === "disney-frozen" ? "#38bdf8" : pack === "disney-studio" ? "#e11d48" : "#3b82f6";
    const gold = pack === "disney-frozen" ? "#e0f2fe" : "#fbbf24";
    return (
      <svg className={cn("shrink-0 transition-transform duration-200 group-hover:scale-105", sizeClasses[size], className)} viewBox="0 0 24 24" fill="none" {...props}>
        <path d="M10 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V8C22 6.9 21.1 6 20 6H12L10 4Z" fill={c1} fillOpacity="0.3" stroke={gold} strokeWidth="1.5" />
        <path d="M12 10L12.8 12.2L15 13L12.8 13.8L12 16L11.2 13.8L9 13L11.2 12.2L12 10Z" fill={gold} />
      </svg>
    );
  }

  return (
    <svg className={cn("text-[#444746] dark:text-[#c4c7c5] fill-current shrink-0 transition-transform duration-200 group-hover:scale-105", sizeClasses[size], className)} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
    </svg>
  );
}

export function TeleFlixBrandBanner({ size = "lg" }: { size?: "sm" | "lg" }) {
  const isLg = size === "lg";
  return (
    <div className="flex flex-col items-center select-none">
      <style>{`
        @keyframes teleflixPop {
          0% { opacity: 0; transform: scale(0.76); filter: blur(8px); }
          65% { opacity: 1; transform: scale(1.05); filter: blur(0px); }
          100% { opacity: 1; transform: scale(1); filter: blur(0px); }
        }
        @keyframes teleflixSub {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <div
        style={{ animation: "teleflixPop 0.85s cubic-bezier(0.22, 1, 0.36, 1) both" }}
        className="flex items-center gap-1.5"
      >
        <span className={`${isLg ? "text-4xl sm:text-5xl" : "text-2xl"} font-black tracking-tight text-white`}>
          Tele<span className="text-[#E5A00D] drop-shadow-[0_0_18px_rgba(229,160,13,0.55)]">Flix</span>
        </span>
        <svg viewBox="0 0 24 24" className={`${isLg ? "h-9 w-9" : "h-6 w-6"} text-[#E5A00D] drop-shadow-[0_0_14px_rgba(229,160,13,0.65)]`} fill="currentColor">
          <path d="M5 3l14 9-14 9 4.5-9L5 3z" />
        </svg>
      </div>
      <span
        style={{ animation: "teleflixSub 0.7s ease-out 0.35s both" }}
        className={`${isLg ? "text-xs mt-1.5" : "text-[10px] mt-0.5"} font-medium tracking-[0.18em] uppercase text-slate-400`}
      >
        By Artificial-Unintellegence
      </span>
    </div>
  );
}

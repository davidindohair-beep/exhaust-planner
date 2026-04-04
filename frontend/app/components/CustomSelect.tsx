"use client";

import { useState, useRef, useEffect } from "react";

type CustomSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  size?: "sm" | "md";
};

export default function CustomSelect({ value, onChange, options, className = "", size = "md" }: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 260);
    }
    setOpen(!open);
  };

  const selected = options.find((o) => o.value === value);
  const py = size === "sm" ? "py-2" : "py-2.5";
  const text = size === "sm" ? "text-xs" : "text-sm";

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className={`w-full flex items-center justify-between rounded-lg border border-zinc-700 bg-zinc-800 pl-3 sm:pl-4 pr-3 ${py} ${text} text-zinc-100 outline-none focus:border-orange-500 cursor-pointer transition text-left`}
      >
        <span className="truncate">{selected?.label || value}</span>
        <svg
          className={`shrink-0 ml-2 text-zinc-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          width={size === "sm" ? 12 : 14} height={size === "sm" ? 12 : 14}
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className={`absolute z-50 ${dropUp ? "bottom-full mb-1" : "top-full mt-1"} left-0 min-w-full w-max max-w-[280px] rounded-lg border border-zinc-700 bg-zinc-800 shadow-xl shadow-black/40 overflow-hidden max-h-60 overflow-y-auto`}>
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full text-left px-3 sm:px-4 ${py} ${text} transition-colors flex items-center gap-2 whitespace-nowrap ${
                opt.value === value
                  ? "bg-orange-500/15 text-orange-400"
                  : "text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100"
              }`}
            >
              {opt.value === value && (
                <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
              <span className={opt.value === value ? "" : "ml-5"}>{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

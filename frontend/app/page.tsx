"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "./lib/api";
import { useAuth } from "./components/AuthProvider";
import { useWebSocket } from "./hooks/useWebSocket";
import { ThemeToggle } from "./components/ThemeProvider";

type Equipment = {
  id: number;
  name: string;
  desc: string;
  checked: boolean;
  priority: "Wajib" | "Penting" | "Opsional";
};

type Task = { id: number; text: string; done: boolean };
type Plant = { id: number; name: string; icon: string; tasks: Task[] };
type FlowStep = { step: string; title: string; desc: string };

type Stats = {
  overall_progress: number;
  equipment_progress: number;
  plant_progress: number;
  equipment_done: number;
  equipment_total: number;
  tasks_done: number;
  tasks_total: number;
  total_done: number;
  total_items: number;
};

const priorityColor: Record<string, { border: string; text: string; bg: string }> = {
  Wajib: { border: "border-red-500", text: "text-red-400", bg: "bg-red-500/10" },
  Penting: { border: "border-amber-500", text: "text-amber-400", bg: "bg-amber-500/10" },
  Opsional: { border: "border-emerald-500", text: "text-emerald-400", bg: "bg-emerald-500/10" },
};

// ============ COMPONENTS ============

function ProgressRing({
  percent,
  size = 72,
  stroke = 5,
  color,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percent / 100) * circ;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--ring-track)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-700 ease-out"
      />
      <text
        x={size / 2}
        y={size / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--ring-text)"
        fontSize={size * 0.22}
        fontWeight="700"
        className="rotate-90 origin-center"
      >
        {percent}%
      </text>
    </svg>
  );
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ChevronDown({ open }: { open: boolean }) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

// ============ MAIN ============

export default function Home() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [flow, setFlow] = useState<FlowStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "equipment" | "plants">("overview");
  const [expandedPlant, setExpandedPlant] = useState<number | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [dataRes, statsRes] = await Promise.all([
        apiFetch("/api/data"),
        apiFetch("/api/stats"),
      ]);
      if (!dataRes.ok || !statsRes.ok) throw new Error("API error");
      const d = await dataRes.json();
      const s = await statsRes.json();
      setEquipment(d.equipment);
      setPlants(d.plants);
      setFlow(d.flow);
      setStats(s);
    } catch {
      setError("Tidak bisa terhubung ke API. Pastikan backend berjalan di port 8000.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.resource === "planner") fetchAll();
  });

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }
    if (user) fetchAll();
  }, [authLoading, user, router, fetchAll]);

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" />
      </div>
    );
  }

  const toggleEquip = async (id: number) => {
    await apiFetch(`/api/equipment/${id}/toggle`, { method: "PATCH" });
    fetchAll();
  };

  const toggleTask = async (plantId: number, taskId: number) => {
    await apiFetch(`/api/plants/${plantId}/tasks/${taskId}/toggle`, { method: "PATCH" });
    fetchAll();
  };

  const resetAll = async () => {
    if (!confirm("Reset semua progress? Data akan kembali ke awal.")) return;
    await apiFetch("/api/reset", { method: "POST" });
    fetchAll();
  };

  const tabs = [
    { id: "overview" as const, label: "Overview", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1" },
    { id: "equipment" as const, label: "Peralatan", icon: "M11.42 15.17l-4.655-5.163a2.693 2.693 0 010-3.662c.97-1.076 2.544-1.076 3.514 0l1.141 1.266 1.141-1.266a2.442 2.442 0 013.514 0 2.693 2.693 0 010 3.662l-4.655 5.163z" },
    { id: "plants" as const, label: "Area Kerja", icon: "M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" },
  ];

  return (
    <div className="flex flex-col min-h-full">
      {/* HEADER */}
      <header className="border-b-2 border-orange-500" style={{ background: "var(--header-bg)" }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 sm:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="text-2xl sm:text-4xl shrink-0">🔥</div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-orange-500 leading-none truncate">
                  EXHAUST PRODUCTION
                </h1>
                <p className="mt-1 text-[10px] sm:text-[11px] tracking-[2px] sm:tracking-[3px] uppercase text-zinc-500">
                  Manufacturing Plan & Checklist
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button
                onClick={logout}
                className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs font-semibold text-red-400 hover:border-red-500 transition"
                title={`Logout (${user.username})`}
              >
                Keluar
              </button>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1 scrollbar-none">
            <Link href="/opname" className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Stok Opname</Link>
            <Link href="/belanja" className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Daftar Belanja</Link>
            <Link href="/inventaris" className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Inventaris</Link>
            <Link href="/keuangan" className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Keuangan</Link>
          </div>
        </div>
      </header>

      {/* TABS */}
      <nav className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-900/95 backdrop-blur-sm">
        <div className="mx-auto max-w-4xl flex">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-3.5 text-sm font-semibold transition-all ${
                activeTab === t.id
                  ? "bg-orange-500 text-black"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d={t.icon} />
              </svg>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {/* CONTENT */}
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-red-400">
              {error}
            </div>
          )}

          {!loading && !error && stats && (
            <>
              {/* ========== OVERVIEW ========== */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  {/* Progress Rings */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    {[
                      { label: "Overall", pct: stats.overall_progress, color: "#f97316", sub: `${stats.total_done}/${stats.total_items} item` },
                      { label: "Peralatan", pct: stats.equipment_progress, color: "#3b82f6", sub: `${stats.equipment_done}/${stats.equipment_total}` },
                      { label: "Area Kerja", pct: stats.plant_progress, color: "#22c55e", sub: `${stats.tasks_done}/${stats.tasks_total}` },
                    ].map((c) => (
                      <div
                        key={c.label}
                        className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 flex flex-col items-center"
                      >
                        <ProgressRing percent={c.pct} color={c.color} />
                        <div className="mt-3 text-sm font-bold" style={{ color: c.color }}>
                          {c.label}
                        </div>
                        <div className="text-[11px] text-zinc-600 mt-0.5">{c.sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* Flow Chart */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
                    <h2 className="text-base font-bold text-orange-500 mb-5 flex items-center gap-2">
                      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      ALUR PRODUKSI KNALPOT
                    </h2>
                    <div className="flex flex-col">
                      {flow.map((s, i) => (
                        <div key={s.step}>
                          <div className="flex items-center gap-4">
                            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-orange-500 to-orange-700 flex items-center justify-center text-sm font-extrabold text-black shrink-0">
                              {s.step}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-zinc-100">{s.title}</div>
                              <div className="text-[11px] text-zinc-500 mt-0.5">{s.desc}</div>
                            </div>
                          </div>
                          {i < flow.length - 1 && (
                            <div className="w-0.5 h-5 bg-zinc-800 ml-[21px]" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Reset */}
                  <button
                    onClick={resetAll}
                    className="w-full py-3 rounded-lg border border-red-900/50 bg-red-950/30 text-red-400 text-xs font-semibold hover:bg-red-950/50 transition-colors"
                  >
                    Reset Semua Progress
                  </button>
                </div>
              )}

              {/* ========== EQUIPMENT ========== */}
              {activeTab === "equipment" && (
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-bold text-blue-400">Daftar Peralatan</h2>
                    <span className="text-xs text-zinc-600">
                      {stats.equipment_done}/{stats.equipment_total} terpenuhi
                    </span>
                  </div>

                  {/* Legend */}
                  <div className="flex gap-5 mb-5">
                    {Object.entries(priorityColor).map(([label, cfg]) => (
                      <div key={label} className="flex items-center gap-2 text-[11px]">
                        <div className={`w-2.5 h-2.5 rounded-full ${cfg.border.replace("border", "bg")}`} />
                        <span className="text-zinc-500">{label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    {equipment.map((eq) => {
                      const pc = priorityColor[eq.priority];
                      return (
                        <button
                          key={eq.id}
                          onClick={() => toggleEquip(eq.id)}
                          className={`w-full text-left flex items-center gap-4 rounded-lg border-l-4 px-4 py-3.5 transition-all ${
                            eq.checked
                              ? "bg-emerald-950/30 border-l-emerald-500 border border-emerald-500/20"
                              : `bg-zinc-900 ${pc.border} border border-zinc-800`
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-all ${
                              eq.checked
                                ? "border-emerald-500 bg-emerald-500 text-black"
                                : "border-zinc-600"
                            }`}
                          >
                            {eq.checked && <CheckIcon />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div
                              className={`text-[13px] font-bold transition-all ${
                                eq.checked ? "text-emerald-400 line-through" : "text-zinc-200"
                              }`}
                            >
                              {eq.name}
                            </div>
                            <div className="text-[11px] text-zinc-600 mt-0.5">{eq.desc}</div>
                          </div>
                          <span
                            className={`text-[9px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${pc.text} ${pc.bg}`}
                          >
                            {eq.priority}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ========== PLANTS ========== */}
              {activeTab === "plants" && (
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-bold text-emerald-400">Area Kerja / Plant</h2>
                    <span className="text-xs text-zinc-600">
                      {stats.tasks_done}/{stats.tasks_total} selesai
                    </span>
                  </div>

                  <div className="space-y-3">
                    {plants.map((plant) => {
                      const pDone = plant.tasks.filter((t) => t.done).length;
                      const pPct = Math.round((pDone / plant.tasks.length) * 100);
                      const isExpanded = expandedPlant === plant.id;
                      const isDone = pPct === 100;
                      return (
                        <div
                          key={plant.id}
                          className={`rounded-xl border overflow-hidden ${
                            isDone ? "border-emerald-500/30" : "border-zinc-800"
                          } bg-zinc-900`}
                        >
                          <button
                            onClick={() => setExpandedPlant(isExpanded ? null : plant.id)}
                            className="w-full flex items-center gap-4 px-5 py-4 text-left"
                          >
                            <span className="text-2xl">{
                              plant.icon === "scissors" ? "✂️" :
                              plant.icon === "wrench" ? "🔧" :
                              plant.icon === "zap" ? "⚡" :
                              plant.icon === "settings" ? "⚙️" :
                              plant.icon === "palette" ? "🎨" :
                              plant.icon === "search" ? "🔍" :
                              plant.icon === "package" ? "📦" :
                              plant.icon === "building" ? "🏗️" : "📋"
                            }</span>
                            <div className="flex-1">
                              <div className={`text-sm font-bold ${isDone ? "text-emerald-400" : "text-zinc-100"}`}>
                                {plant.name}
                              </div>
                              <div className="mt-1.5 h-1 rounded-full bg-zinc-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isDone ? "bg-emerald-500" : "bg-orange-500"
                                  }`}
                                  style={{ width: `${pPct}%` }}
                                />
                              </div>
                              <div className="text-[10px] text-zinc-600 mt-1">
                                {pDone}/{plant.tasks.length} task selesai
                              </div>
                            </div>
                            <span className="text-zinc-600">
                              <ChevronDown open={isExpanded} />
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="border-t border-zinc-800 px-5 py-3">
                              {plant.tasks.map((task) => (
                                <button
                                  key={task.id}
                                  onClick={() => toggleTask(plant.id, task.id)}
                                  className="w-full flex items-center gap-3 py-2.5 border-b border-zinc-800/50 last:border-0 text-left"
                                >
                                  <div
                                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                                      task.done
                                        ? "border-emerald-500 bg-emerald-500 text-black"
                                        : "border-zinc-700"
                                    }`}
                                  >
                                    {task.done && <CheckIcon size={11} />}
                                  </div>
                                  <span
                                    className={`text-xs transition-all ${
                                      task.done ? "text-emerald-400 line-through" : "text-zinc-300"
                                    }`}
                                  >
                                    {task.text}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-zinc-800">
        <div className="mx-auto max-w-4xl px-6 py-5 flex items-center justify-between text-[11px] text-zinc-700">
          <span>Knalpot Production Planner &middot; {user.nama || user.username}</span>
          <span className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-emerald-500" : "bg-red-500"}`} />
            {isConnected ? "Live" : "Offline"}
          </span>
        </div>
      </footer>
    </div>
  );
}

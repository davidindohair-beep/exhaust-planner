"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";
import { useAuth } from "../components/AuthProvider";
import { useWebSocket } from "../hooks/useWebSocket";
import CustomSelect from "../components/CustomSelect";
import { ThemeToggle } from "../components/ThemeProvider";

type OpnameItem = {
  alat_id: number;
  nama: string;
  kode_alat: string;
  merk: string;
  model: string;
  kategori: string;
  lokasi: string;
  jumlah_sistem: number;
  kondisi_sistem: string;
  jumlah_fisik: number | null;
  kondisi_aktual: string | null;
  sudah_dicek: boolean;
  catatan: string;
};

type Sesi = {
  id: number;
  tanggal_mulai: string;
  tanggal_selesai: string | null;
  status: string;
  items: OpnameItem[];
};

type Riwayat = Sesi;

const KONDISI = ["Baik", "Perlu Service", "Rusak"];

const kondisiColor: Record<string, string> = {
  Baik: "text-emerald-400",
  "Perlu Service": "text-amber-400",
  Rusak: "text-red-400",
};

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

// ============ CEK FORM INLINE ============

function CekForm({
  item,
  onSubmit,
  onCancel,
}: {
  item: OpnameItem;
  onSubmit: (alatId: number, jumlah: number, kondisi: string, catatan: string) => void;
  onCancel: () => void;
}) {
  const [jumlah, setJumlah] = useState(item.jumlah_fisik ?? item.jumlah_sistem);
  const [kondisi, setKondisi] = useState(item.kondisi_aktual ?? item.kondisi_sistem);
  const [catatan, setCatatan] = useState(item.catatan);

  return (
    <div className="mt-3 rounded-lg border border-orange-500/30 bg-zinc-800/50 p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-semibold text-zinc-500 mb-1">Jumlah Fisik</label>
          <input type="number" min={0} value={jumlah} onChange={(e) => setJumlah(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-orange-500" />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-zinc-500 mb-1">Kondisi Aktual</label>
          <CustomSelect value={kondisi} onChange={setKondisi}
            options={KONDISI.map((k) => ({ value: k, label: k }))} />
        </div>
      </div>
      <div>
        <label className="block text-[10px] font-semibold text-zinc-500 mb-1">Catatan Opname</label>
        <input type="text" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan tambahan..."
          className="w-full rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500" />
      </div>
      <div className="flex gap-2">
        <button onClick={() => onSubmit(item.alat_id, jumlah, kondisi, catatan)}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-zinc-100 hover:bg-emerald-500 transition">
          Tandai Sudah Dicek
        </button>
        <button onClick={onCancel} className="rounded-lg border border-zinc-600 px-4 py-2 text-xs text-zinc-400 hover:text-zinc-100 transition">Batal</button>
      </div>
    </div>
  );
}

// ============ EXPORT HELPER ============

async function downloadExport(path: string, filename: string) {
  const res = await apiFetch(path);
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ============ MAIN ============

export default function OpnamePage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const [sesi, setSesi] = useState<Sesi | null>(null);
  const [riwayat, setRiwayat] = useState<Riwayat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cekItemId, setCekItemId] = useState<number | null>(null);
  const [showRiwayat, setShowRiwayat] = useState(false);
  const [expandedRiwayat, setExpandedRiwayat] = useState<number | null>(null);
  const [filter, setFilter] = useState<"semua" | "belum" | "sudah" | "selisih">("semua");

  const fetchData = useCallback(async () => {
    try {
      const [aktifRes, riwayatRes] = await Promise.all([
        apiFetch("/api/opname/aktif"),
        apiFetch("/api/opname/riwayat"),
      ]);
      if (!aktifRes.ok || !riwayatRes.ok) throw new Error("API error");
      const aktif = await aktifRes.json();
      const riw = await riwayatRes.json();
      setSesi(aktif);
      setRiwayat(riw);
    } catch {
      setError("Tidak bisa terhubung ke API.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.resource === "opname") fetchData();
  });

  useEffect(() => {
    if (!authLoading && !user) { router.push("/login"); return; }
    if (user) fetchData();
  }, [authLoading, user, router, fetchData]);

  if (authLoading || !user) {
    return <div className="flex items-center justify-center min-h-screen"><div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" /></div>;
  }

  const mulaiOpname = async () => {
    const res = await apiFetch("/api/opname/mulai", { method: "POST" });
    if (!res.ok) { const d = await res.json(); alert(d.detail); return; }
    fetchData();
  };

  const handleCek = async (alatId: number, jumlah: number, kondisi: string, catatan: string) => {
    await apiFetch(`/api/opname/cek/${alatId}`, {
      method: "PATCH",
      body: JSON.stringify({ jumlah_fisik: jumlah, kondisi_aktual: kondisi, catatan }),
    });
    setCekItemId(null);
    fetchData();
  };

  const handleUncek = async (alatId: number) => {
    await apiFetch(`/api/opname/uncek/${alatId}`, { method: "PATCH" });
    fetchData();
  };

  const selesaiOpname = async () => {
    if (!confirm("Selesaikan stok opname? Data inventaris akan diupdate sesuai hasil opname.")) return;
    await apiFetch("/api/opname/selesai", { method: "POST" });
    fetchData();
  };

  const batalOpname = async () => {
    if (!confirm("Batalkan sesi opname ini? Semua data pengecekan akan hilang.")) return;
    await apiFetch("/api/opname/batal", { method: "POST" });
    fetchData();
  };

  const addToBelanja = async (item: OpnameItem) => {
    const selisih = item.jumlah_sistem - (item.jumlah_fisik ?? 0);
    await apiFetch("/api/belanja", {
      method: "POST",
      body: JSON.stringify({
        nama: `${item.nama}${item.merk ? ` (${item.merk})` : ""}`,
        kategori: item.kategori,
        jumlah: Math.max(selisih, 1),
        prioritas: "Urgent",
        catatan: `Dari opname: ${item.catatan || "kurang/rusak"}`,
      }),
    });
    alert(`"${item.nama}" ditambahkan ke daftar belanja`);
  };

  const items = sesi?.items || [];
  const dicek = items.filter((i) => i.sudah_dicek).length;
  const total = items.length;
  const pct = total > 0 ? Math.round((dicek / total) * 100) : 0;

  const filteredItems = items.filter((i) => {
    if (filter === "belum") return !i.sudah_dicek;
    if (filter === "sudah") return i.sudah_dicek;
    if (filter === "selisih") return i.sudah_dicek && i.jumlah_fisik !== i.jumlah_sistem;
    return true;
  });

  return (
    <div className="flex flex-col min-h-full">
      {/* HEADER */}
      <header className="border-b-2 border-orange-500" style={{ background: "var(--header-bg)" }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 sm:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="text-2xl sm:text-4xl shrink-0">📋</div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-orange-500 leading-none truncate">STOK OPNAME</h1>
                <p className="mt-1 text-[10px] sm:text-[11px] tracking-[2px] sm:tracking-[3px] uppercase text-zinc-500">Pengecekan Fisik Inventaris Alat</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-red-400 hover:border-red-500 transition">Keluar</button>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            <Link href="/belanja" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Daftar Belanja</Link>
            <Link href="/inventaris" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Inventaris</Link>
            <Link href="/" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Beranda</Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {loading && (
            <div className="flex items-center justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" /></div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-red-400">{error}</div>
          )}

          {!loading && !error && (
            <>
              {/* NO ACTIVE SESSION */}
              {!sesi && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 py-16 text-center">
                    <div className="text-5xl mb-4">📦</div>
                    <p className="text-sm text-zinc-400 mb-2">Belum ada sesi stok opname aktif</p>
                    <p className="text-[11px] text-zinc-600 mb-6 max-w-sm mx-auto">
                      Mulai stok opname untuk mengecek semua alat di inventaris satu per satu.
                      Pastikan data inventaris sudah diisi terlebih dahulu.
                    </p>
                    <button onClick={mulaiOpname}
                      className="rounded-lg bg-orange-500 px-8 py-3 text-sm font-bold text-black hover:bg-orange-400 transition">
                      Mulai Stok Opname
                    </button>
                  </div>

                  {/* RIWAYAT */}
                  {riwayat.length > 0 && (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
                      <button onClick={() => setShowRiwayat(!showRiwayat)}
                        className="w-full flex items-center justify-between px-6 py-4 text-left">
                        <span className="text-sm font-bold text-zinc-300">Riwayat Opname ({riwayat.length})</span>
                        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`text-zinc-500 transition-transform ${showRiwayat ? "rotate-180" : ""}`}>
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </button>
                      {showRiwayat && (
                        <div className="border-t border-zinc-800 divide-y divide-zinc-800">
                          {riwayat.map((r) => {
                            const rDicek = r.items.filter((i) => i.sudah_dicek).length;
                            const rSelisih = r.items.filter((i) => i.sudah_dicek && i.jumlah_fisik !== i.jumlah_sistem).length;
                            const isExp = expandedRiwayat === r.id;
                            return (
                              <div key={r.id}>
                                <div className="flex items-center gap-4 px-6 py-3 hover:bg-zinc-800/50 transition">
                                  <button onClick={() => setExpandedRiwayat(isExp ? null : r.id)} className="flex-1 text-left">
                                    <div className="text-xs font-bold text-zinc-100">Opname #{r.id} — {r.tanggal_mulai}</div>
                                    <div className="text-[10px] text-zinc-500 mt-0.5">Dicek: {rDicek}/{r.items.length} | Selisih: {rSelisih} item</div>
                                  </button>
                                  <button onClick={() => downloadExport(`/api/opname/riwayat/${r.id}/export?format=csv`, `opname_${r.id}.csv`)}
                                    className="rounded border border-zinc-700 px-2 py-1 text-[9px] text-zinc-500 hover:text-emerald-400 hover:border-emerald-500 transition">CSV</button>
                                  <button onClick={() => downloadExport(`/api/opname/riwayat/${r.id}/export?format=pdf`, `opname_${r.id}.pdf`)}
                                    className="rounded border border-zinc-700 px-2 py-1 text-[9px] text-zinc-500 hover:text-blue-400 hover:border-blue-500 transition">PDF</button>
                                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`text-zinc-600 transition-transform ${isExp ? "rotate-180" : ""}`}>
                                    <polyline points="6 9 12 15 18 9" />
                                  </svg>
                                </div>
                                {isExp && (
                                  <div className="px-6 pb-4 space-y-1">
                                    {r.items.map((item) => {
                                      const selisih = item.sudah_dicek ? (item.jumlah_fisik ?? 0) - item.jumlah_sistem : 0;
                                      return (
                                        <div key={item.alat_id} className="flex items-center gap-3 text-[11px] py-1.5 border-b border-zinc-800/50 last:border-0">
                                          <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${item.sudah_dicek ? "bg-emerald-500/20 text-emerald-400" : "bg-zinc-800 text-zinc-600"}`}>
                                            {item.sudah_dicek && <CheckIcon size={9} />}
                                          </span>
                                          <span className="flex-1 text-zinc-300">{item.nama}</span>
                                          {item.sudah_dicek && (
                                            <>
                                              <span className="text-zinc-500">{item.jumlah_sistem} &rarr; {item.jumlah_fisik}</span>
                                              {selisih !== 0 && (
                                                <span className={`font-bold ${selisih < 0 ? "text-red-400" : "text-emerald-400"}`}>
                                                  {selisih > 0 ? "+" : ""}{selisih}
                                                </span>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ACTIVE SESSION */}
              {sesi && (
                <div className="space-y-5">
                  {/* Progress Bar */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <span className="text-sm font-bold text-orange-400">Sesi Opname #{sesi.id}</span>
                        <span className="text-[10px] text-zinc-600 ml-3">{sesi.tanggal_mulai}</span>
                      </div>
                      <span className="text-sm font-extrabold text-zinc-100">{pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between mt-2 text-[10px] text-zinc-500">
                      <span>{dicek} dari {total} alat sudah dicek</span>
                      <span>{items.filter((i) => i.sudah_dicek && i.jumlah_fisik !== i.jumlah_sistem).length} selisih</span>
                    </div>
                  </div>

                  {/* Filter & Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {(["semua", "belum", "sudah", "selisih"] as const).map((f) => (
                      <button key={f} onClick={() => setFilter(f)}
                        className={`rounded-full px-4 py-1.5 text-[11px] font-semibold transition ${filter === f ? "bg-orange-500 text-black" : "bg-zinc-800 text-zinc-400 hover:text-zinc-100"}`}>
                        {f === "semua" ? "Semua" : f === "belum" ? "Belum Dicek" : f === "sudah" ? "Sudah Dicek" : "Ada Selisih"}
                        {f === "belum" && ` (${items.filter((i) => !i.sudah_dicek).length})`}
                        {f === "selisih" && ` (${items.filter((i) => i.sudah_dicek && i.jumlah_fisik !== i.jumlah_sistem).length})`}
                      </button>
                    ))}
                    <div className="flex-1" />
                    <button onClick={batalOpname}
                      className="rounded-lg border border-red-900/50 px-4 py-1.5 text-[11px] font-semibold text-red-400 hover:bg-red-950/30 transition">
                      Batalkan
                    </button>
                    {dicek > 0 && (
                      <button onClick={selesaiOpname}
                        className="rounded-lg bg-emerald-600 px-5 py-1.5 text-[11px] font-bold text-zinc-100 hover:bg-emerald-500 transition">
                        Selesaikan Opname
                      </button>
                    )}
                  </div>

                  {/* ITEMS LIST */}
                  <div className="space-y-2">
                    {filteredItems.length === 0 && (
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 py-12 text-center text-sm text-zinc-500">Tidak ada item sesuai filter.</div>
                    )}
                    {filteredItems.map((item) => {
                      const selisih = item.sudah_dicek ? (item.jumlah_fisik ?? 0) - item.jumlah_sistem : null;
                      const hasSelisih = selisih !== null && selisih !== 0;
                      const kondisiChanged = item.sudah_dicek && item.kondisi_aktual !== item.kondisi_sistem;
                      return (
                        <div key={item.alat_id}
                          className={`rounded-xl border overflow-hidden transition ${
                            item.sudah_dicek ? (hasSelisih ? "border-amber-500/30 bg-amber-950/10" : "border-emerald-500/20 bg-emerald-950/10") : "border-zinc-800 bg-zinc-900"
                          }`}>
                          <div className="flex items-start gap-4 px-5 py-4">
                            <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${
                              item.sudah_dicek ? (hasSelisih ? "border-amber-500 bg-amber-500 text-black" : "border-emerald-500 bg-emerald-500 text-black") : "border-zinc-700"
                            }`}>
                              {item.sudah_dicek && <CheckIcon size={13} />}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {item.kode_alat && (
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-800 text-orange-400 border border-zinc-700">{item.kode_alat}</span>
                                )}
                                <span className={`text-sm font-bold ${item.sudah_dicek ? "text-zinc-400" : "text-zinc-100"}`}>{item.nama}</span>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1.5 text-[10px] text-zinc-500">
                                {item.merk && <span>Merk: {item.merk} {item.model}</span>}
                                <span>Kategori: {item.kategori}</span>
                                {item.lokasi && <span>Lokasi: {item.lokasi}</span>}
                              </div>

                              <div className="flex items-center gap-4 mt-2 text-[11px]">
                                <span className="text-zinc-500">
                                  Sistem: <span className="font-bold text-zinc-300">{item.jumlah_sistem} unit</span> ({item.kondisi_sistem})
                                </span>
                                {item.sudah_dicek && (
                                  <>
                                    <span className="text-zinc-700">&rarr;</span>
                                    <span className="text-zinc-300">
                                      Fisik: <span className="font-bold">{item.jumlah_fisik} unit</span>{" "}
                                      (<span className={kondisiColor[item.kondisi_aktual || "Baik"]}>{item.kondisi_aktual}</span>)
                                    </span>
                                    {hasSelisih && (
                                      <span className={`font-extrabold ${selisih! < 0 ? "text-red-400" : "text-emerald-400"}`}>
                                        {selisih! > 0 ? "+" : ""}{selisih}
                                      </span>
                                    )}
                                    {kondisiChanged && <span className="text-amber-400 font-semibold">Kondisi berubah</span>}
                                  </>
                                )}
                              </div>

                              {item.catatan && item.sudah_dicek && (
                                <p className="mt-1 text-[10px] text-zinc-600 italic">Catatan: {item.catatan}</p>
                              )}

                              {cekItemId === item.alat_id && (
                                <CekForm item={item} onSubmit={handleCek} onCancel={() => setCekItemId(null)} />
                              )}
                            </div>

                            <div className="flex gap-1 shrink-0">
                              {!item.sudah_dicek ? (
                                <button onClick={() => setCekItemId(cekItemId === item.alat_id ? null : item.alat_id)}
                                  className="rounded-lg bg-orange-500/10 border border-orange-500/30 px-3 py-1.5 text-[10px] font-bold text-orange-400 hover:bg-orange-500/20 transition">
                                  Cek
                                </button>
                              ) : (
                                <div className="flex gap-1">
                                  {(hasSelisih || item.kondisi_aktual === "Rusak") && (
                                    <button onClick={() => addToBelanja(item)}
                                      className="rounded-lg bg-blue-500/10 border border-blue-500/30 px-2 py-1.5 text-[10px] font-bold text-blue-400 hover:bg-blue-500/20 transition"
                                      title="Tambah ke daftar belanja">+ Beli</button>
                                  )}
                                  <button onClick={() => handleUncek(item.alat_id)}
                                    className="rounded-lg border border-zinc-700 px-2 py-1.5 text-[10px] text-zinc-500 hover:text-zinc-100 transition" title="Batalkan cek">Ulang</button>
                                </div>
                              )}
                            </div>
                          </div>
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

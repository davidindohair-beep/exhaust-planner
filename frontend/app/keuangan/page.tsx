"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";
import { useAuth } from "../components/AuthProvider";
import { useWebSocket } from "../hooks/useWebSocket";
import CustomSelect from "../components/CustomSelect";
import { ThemeToggle } from "../components/ThemeProvider";

type Transaksi = {
  id: number;
  tipe: string;
  jumlah: number;
  sumber: string;
  keterangan: string;
  kategori: string;
  tanggal: string;
  created_by: string;
};

type KeuanganStats = {
  total_masuk: number;
  total_keluar: number;
  saldo: number;
  jumlah_transaksi: number;
  per_sumber: Record<string, number>;
};

const PARTNER = ["Adi", "Vero"];
const KATEGORI_MASUK = ["Modal", "Penjualan", "Piutang", "Lainnya"];
const KATEGORI_KELUAR = ["Bahan Baku", "Operasional", "Gaji", "Sewa", "Lainnya"];

function formatRupiah(n: number): string {
  return "Rp " + n.toLocaleString("id-ID");
}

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

async function shareWhatsApp() {
  const res = await apiFetch("/api/keuangan/whatsapp-text");
  if (!res.ok) return;
  const { text } = await res.json();
  const encoded = encodeURIComponent(text);
  window.open(`https://wa.me/?text=${encoded}`, "_blank");
}

// ============ FORM ============

function TransaksiForm({
  onSubmit,
  onCancel,
  initial,
}: {
  onSubmit: (data: Omit<Transaksi, "id" | "created_by">) => void;
  onCancel: () => void;
  initial?: Transaksi;
}) {
  const [tipe, setTipe] = useState(initial?.tipe || "masuk");
  const [jumlah, setJumlah] = useState(initial ? String(initial.jumlah) : "");
  const [sumber, setSumber] = useState(initial?.sumber || PARTNER[0]);
  const [keterangan, setKeterangan] = useState(initial?.keterangan || "");
  const [kategori, setKategori] = useState(initial?.kategori || "Modal");
  const [tanggal, setTanggal] = useState(initial?.tanggal || new Date().toISOString().slice(0, 10));

  const kategoriList = tipe === "masuk" ? KATEGORI_MASUK : KATEGORI_KELUAR;

  useEffect(() => {
    if (!initial) setKategori(kategoriList[0]);
  }, [tipe]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nominal = parseInt(jumlah.replace(/\D/g, ""), 10);
    if (!nominal || nominal <= 0) return;
    onSubmit({ tipe, jumlah: nominal, sumber, keterangan: keterangan.trim(), kategori, tanggal });
  };

  const handleJumlahChange = (val: string) => {
    setJumlah(val.replace(/\D/g, ""));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Tipe */}
      <div className="flex gap-2">
        <button type="button" onClick={() => setTipe("masuk")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition ${tipe === "masuk" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40" : "bg-zinc-800 text-zinc-500 border border-zinc-700 hover:border-zinc-600"}`}>
          Uang Masuk
        </button>
        <button type="button" onClick={() => setTipe("keluar")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition ${tipe === "keluar" ? "bg-red-500/20 text-red-400 border border-red-500/40" : "bg-zinc-800 text-zinc-500 border border-zinc-700 hover:border-zinc-600"}`}>
          Uang Keluar
        </button>
      </div>

      {/* Jumlah & Tanggal */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Jumlah (Rp) *</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-sm">Rp</span>
            <input type="text" inputMode="numeric" value={jumlah ? parseInt(jumlah).toLocaleString("id-ID") : ""}
              onChange={(e) => handleJumlahChange(e.target.value)} required
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 pl-10 pr-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition font-mono"
              placeholder="0" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Tanggal</label>
          <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-orange-500 transition" />
        </div>
      </div>

      {/* Sumber & Kategori */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Partner / Sumber</label>
          <CustomSelect value={sumber} onChange={setSumber}
            options={PARTNER.map((p) => ({ value: p, label: p }))} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kategori</label>
          <CustomSelect value={kategori} onChange={setKategori}
            options={kategoriList.map((k) => ({ value: k, label: k }))} />
        </div>
      </div>

      {/* Keterangan */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Keterangan</label>
        <input type="text" value={keterangan} onChange={(e) => setKeterangan(e.target.value)}
          placeholder="Contoh: Modal awal untuk beli bahan baku"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition" />
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-2">
        <button type="submit" className="flex-1 rounded-lg bg-orange-500 py-2.5 text-sm font-bold text-black hover:bg-orange-400 transition">
          {initial ? "Simpan Perubahan" : "Simpan Transaksi"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm text-zinc-400 hover:border-zinc-500 hover:text-zinc-100 transition">
          Batal
        </button>
      </div>
    </form>
  );
}

// ============ DETAIL MODAL ============

function DetailModal({ t, onClose }: { t: Transaksi; onClose: () => void }) {
  const isMasuk = t.tipe === "masuk";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0 backdrop-blur-sm" style={{ background: "var(--overlay-bg, rgba(0,0,0,0.6))" }} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-bold text-zinc-100">Detail Transaksi</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-100 transition">
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>

        <div className={`text-center py-4 rounded-xl mb-5 ${isMasuk ? "bg-emerald-500/10 border border-emerald-500/20" : "bg-red-500/10 border border-red-500/20"}`}>
          <div className={`text-2xl font-bold font-mono ${isMasuk ? "text-emerald-400" : "text-red-400"}`}>
            {isMasuk ? "+" : "-"}{formatRupiah(t.jumlah)}
          </div>
          <div className={`text-xs mt-1 ${isMasuk ? "text-emerald-500/60" : "text-red-500/60"}`}>
            {isMasuk ? "Uang Masuk" : "Uang Keluar"}
          </div>
        </div>

        <div className="space-y-3">
          {[
            ["Tanggal", t.tanggal],
            ["Partner", t.sumber || "-"],
            ["Kategori", t.kategori || "-"],
            ["Keterangan", t.keterangan || "-"],
            ["Dicatat oleh", t.created_by || "-"],
            ["ID Transaksi", `#${t.id}`],
          ].map(([label, val]) => (
            <div key={label} className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">{label}</span>
              <span className="text-zinc-100 font-medium">{val}</span>
            </div>
          ))}
        </div>

        <button onClick={onClose} className="w-full mt-6 py-2.5 rounded-lg border border-zinc-700 text-sm text-zinc-400 hover:border-zinc-500 hover:text-zinc-100 transition">
          Tutup
        </button>
      </div>
    </div>
  );
}

// ============ MAIN ============

export default function KeuanganPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Transaksi[]>([]);
  const [stats, setStats] = useState<KeuanganStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<Transaksi | null>(null);
  const [detailItem, setDetailItem] = useState<Transaksi | null>(null);
  const [filterTipe, setFilterTipe] = useState("Semua");
  const [filterSumber, setFilterSumber] = useState("Semua");

  const fetchData = useCallback(async () => {
    try {
      const [listRes, statsRes] = await Promise.all([
        apiFetch("/api/keuangan"),
        apiFetch("/api/keuangan/stats"),
      ]);
      if (!listRes.ok || !statsRes.ok) throw new Error("API error");
      setItems(await listRes.json());
      setStats(await statsRes.json());
    } catch {
      setError("Tidak bisa terhubung ke API.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.resource === "keuangan") fetchData();
  });

  useEffect(() => {
    if (!authLoading && !user) { router.push("/login"); return; }
    if (user) fetchData();
  }, [authLoading, user, router, fetchData]);

  if (authLoading || !user) {
    return <div className="flex items-center justify-center min-h-screen"><div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" /></div>;
  }

  const handleAdd = async (data: Omit<Transaksi, "id" | "created_by">) => {
    await apiFetch("/api/keuangan", { method: "POST", body: JSON.stringify(data) });
    setShowForm(false);
    fetchData();
  };

  const handleEdit = async (data: Omit<Transaksi, "id" | "created_by">) => {
    if (!editItem) return;
    await apiFetch(`/api/keuangan/${editItem.id}`, { method: "PATCH", body: JSON.stringify(data) });
    setEditItem(null);
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus transaksi ini?")) return;
    await apiFetch(`/api/keuangan/${id}`, { method: "DELETE" });
    fetchData();
  };

  const filtered = items.filter((t) => {
    if (filterTipe !== "Semua" && t.tipe !== filterTipe) return false;
    if (filterSumber !== "Semua" && t.sumber !== filterSumber) return false;
    return true;
  });

  return (
    <div className="flex flex-col min-h-full">
      {/* Detail Modal */}
      {detailItem && <DetailModal t={detailItem} onClose={() => setDetailItem(null)} />}

      {/* HEADER */}
      <header className="border-b-2 border-orange-500" style={{ background: "var(--header-bg)" }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 sm:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="text-2xl sm:text-4xl shrink-0">💰</div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-orange-500 leading-none truncate">KEUANGAN</h1>
                <p className="mt-1 text-[10px] sm:text-[11px] tracking-[2px] sm:tracking-[3px] uppercase text-zinc-500">Pencatatan Uang Masuk & Keluar</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-red-400 hover:border-red-500 transition">Keluar</button>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            <Link href="/" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Beranda</Link>
            <Link href="/inventaris" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Inventaris</Link>
            <Link href="/belanja" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Daftar Belanja</Link>
            <Link href="/opname" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Stok Opname</Link>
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
              {/* STATS */}
              {stats && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono">{formatRupiah(stats.total_masuk)}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Total Masuk</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-xl sm:text-2xl font-bold text-red-400 font-mono">{formatRupiah(stats.total_keluar)}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Total Keluar</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className={`text-xl sm:text-2xl font-bold font-mono ${stats.saldo >= 0 ? "text-orange-400" : "text-red-400"}`}>{formatRupiah(stats.saldo)}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Saldo</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-xl sm:text-2xl font-bold text-zinc-100">{stats.jumlah_transaksi}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Transaksi</div>
                  </div>
                </div>
              )}

              {/* Per Partner */}
              {stats && Object.keys(stats.per_sumber).length > 0 && (
                <div className="grid grid-cols-2 gap-3 mb-6">
                  {Object.entries(stats.per_sumber).map(([name, amount]) => (
                    <div key={name} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs text-zinc-500">Modal dari</div>
                        <div className="text-sm font-bold text-zinc-100 mt-0.5">{name}</div>
                      </div>
                      <div className="text-sm font-bold text-emerald-400 font-mono">{formatRupiah(amount)}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* TOOLBAR */}
              <div className="flex flex-wrap items-center gap-3 mb-5">
                <button
                  onClick={() => { setEditItem(null); setShowForm(true); }}
                  className="rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-orange-400 transition flex items-center gap-2"
                >
                  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  Catat Transaksi
                </button>

                <button onClick={() => downloadExport("/api/keuangan/export?format=csv", "keuangan.csv")}
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-emerald-500 hover:text-emerald-400 transition flex items-center gap-1.5">
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  CSV
                </button>
                <button onClick={() => downloadExport("/api/keuangan/export?format=pdf", "keuangan.pdf")}
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-blue-500 hover:text-blue-400 transition flex items-center gap-1.5">
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
                  </svg>
                  PDF
                </button>
                <button onClick={shareWhatsApp}
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-green-500 hover:text-green-400 transition flex items-center gap-1.5">
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                  </svg>
                  WhatsApp
                </button>

                <div className="flex-1" />

                <CustomSelect value={filterTipe} onChange={setFilterTipe} size="sm"
                  options={[{ value: "Semua", label: "Semua Tipe" }, { value: "masuk", label: "Uang Masuk" }, { value: "keluar", label: "Uang Keluar" }]} />

                <CustomSelect value={filterSumber} onChange={setFilterSumber} size="sm"
                  options={[{ value: "Semua", label: "Semua Partner" }, ...PARTNER.map((p) => ({ value: p, label: p }))]} />
              </div>

              {/* ADD/EDIT FORM */}
              {(showForm || editItem) && (
                <div className="rounded-xl border border-orange-500/30 bg-zinc-900 p-6 mb-6">
                  <h3 className="text-sm font-bold text-orange-400 mb-4">
                    {editItem ? `Edit Transaksi #${editItem.id}` : "Catat Transaksi Baru"}
                  </h3>
                  <TransaksiForm
                    initial={editItem || undefined}
                    onSubmit={editItem ? handleEdit : handleAdd}
                    onCancel={() => { setShowForm(false); setEditItem(null); }}
                  />
                </div>
              )}

              {/* LIST */}
              {filtered.length === 0 && !showForm && !editItem && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900 py-16 text-center">
                  <div className="text-4xl mb-3">💰</div>
                  <p className="text-sm text-zinc-500">
                    {items.length === 0 ? 'Belum ada transaksi. Klik "Catat Transaksi" untuk mulai.' : "Tidak ada transaksi sesuai filter."}
                  </p>
                </div>
              )}

              {filtered.length > 0 && (
                <div className="space-y-2">
                  {filtered.map((t) => {
                    const isMasuk = t.tipe === "masuk";
                    return (
                      <div key={t.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 hover:border-zinc-700 transition">
                        <div className="flex items-center gap-3 sm:gap-4">
                          {/* Icon */}
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${isMasuk ? "bg-emerald-500/15" : "bg-red-500/15"}`}>
                            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
                              className={isMasuk ? "text-emerald-400" : "text-red-400"}>
                              {isMasuk ? (
                                <><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></>
                              ) : (
                                <><line x1="12" y1="5" x2="12" y2="19" /><polyline points="19 12 12 19 5 12" /></>
                              )}
                            </svg>
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${isMasuk ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-400" : "bg-red-500/15 border-red-500/25 text-red-400"}`}>
                                {isMasuk ? "MASUK" : "KELUAR"}
                              </span>
                              <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{t.kategori}</span>
                              {t.sumber && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20">{t.sumber}</span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-[11px] text-zinc-500">
                              {t.keterangan && <span>{t.keterangan}</span>}
                              <span>{t.tanggal}</span>
                            </div>
                          </div>

                          {/* Amount */}
                          <div className={`text-sm sm:text-base font-bold font-mono shrink-0 ${isMasuk ? "text-emerald-400" : "text-red-400"}`}>
                            {isMasuk ? "+" : "-"}{formatRupiah(t.jumlah)}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-2 mt-3 pt-3 border-t border-zinc-800">
                          <button onClick={() => setDetailItem(t)}
                            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold text-zinc-400 hover:border-blue-500 hover:text-blue-400 transition">
                            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                            </svg>
                            Detail
                          </button>
                          <button onClick={() => { setShowForm(false); setEditItem(t); }}
                            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition">
                            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                            Edit
                          </button>
                          <button onClick={() => handleDelete(t.id)}
                            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold text-zinc-400 hover:border-red-500 hover:text-red-400 transition">
                            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                            </svg>
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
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

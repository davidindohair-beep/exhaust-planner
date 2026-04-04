"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";
import { useAuth } from "../components/AuthProvider";
import { useWebSocket } from "../hooks/useWebSocket";
import CustomSelect from "../components/CustomSelect";
import { ThemeToggle } from "../components/ThemeProvider";
import PrintPreview from "../components/PrintPreview";

type BelanjaItem = {
  id: number;
  nama: string;
  kategori: string;
  jumlah: number;
  prioritas: string;
  estimasi_harga: number;
  catatan: string;
  sudah_beli: boolean;
  tanggal_ditambah: string;
};

type BelanjaStats = {
  total: number;
  sudah_beli: number;
  belum_beli: number;
  total_estimasi: number;
  urgent: number;
};

const KATEGORI = ["Mesin", "Alat Tangan", "Alat Ukur", "Keselamatan", "Pendukung", "Komponen", "Full Exhaust System", "Lainnya"];
const PRIORITAS = ["Urgent", "Normal", "Nanti"];

const prioStyle: Record<string, { bg: string; text: string; border: string }> = {
  Urgent: { bg: "bg-red-500/15", text: "text-red-400", border: "border-red-500/30" },
  Normal: { bg: "bg-blue-500/15", text: "text-blue-400", border: "border-blue-500/30" },
  Nanti: { bg: "bg-zinc-500/15", text: "text-zinc-400", border: "border-zinc-500/30" },
};

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function formatRupiah(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
}


// ============ FORM ============

function BelanjaForm({
  onSubmit,
  onCancel,
  initial,
}: {
  onSubmit: (data: Omit<BelanjaItem, "id" | "sudah_beli" | "tanggal_ditambah">) => void;
  onCancel: () => void;
  initial?: BelanjaItem;
}) {
  const [nama, setNama] = useState(initial?.nama || "");
  const [kategori, setKategori] = useState(initial?.kategori || KATEGORI[0]);
  const [jumlah, setJumlah] = useState(initial?.jumlah || 1);
  const [prioritas, setPrioritas] = useState(initial?.prioritas || "Normal");
  const [harga, setHarga] = useState(initial?.estimasi_harga || 0);
  const [catatan, setCatatan] = useState(initial?.catatan || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    onSubmit({ nama: nama.trim(), kategori, jumlah, prioritas, estimasi_harga: harga, catatan: catatan.trim() });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Nama Barang *</label>
        <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Mesin Gerinda Bosch GWS 750" required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kategori</label>
          <CustomSelect value={kategori} onChange={setKategori}
            options={KATEGORI.map((k) => ({ value: k, label: k }))} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Jumlah</label>
          <input type="number" min={1} value={jumlah} onChange={(e) => setJumlah(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-orange-500" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Prioritas</label>
          <CustomSelect value={prioritas} onChange={setPrioritas}
            options={PRIORITAS.map((p) => ({ value: p, label: p }))} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Estimasi Harga (per unit)</label>
          <input type="number" min={0} step={1000} value={harga} onChange={(e) => setHarga(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-orange-500" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Catatan</label>
          <input type="text" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan tambahan..."
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500" />
        </div>
      </div>

      <div className="flex gap-3 pt-1">
        <button type="submit" className="flex-1 rounded-lg bg-orange-500 py-2.5 text-sm font-bold text-black hover:bg-orange-400 transition">
          {initial ? "Simpan" : "Tambah ke Daftar"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm text-zinc-400 hover:text-zinc-100 transition">Batal</button>
      </div>
    </form>
  );
}

// ============ MAIN ============

export default function BelanjaPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<BelanjaItem[]>([]);
  const [stats, setStats] = useState<BelanjaStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<BelanjaItem | null>(null);
  const [filter, setFilter] = useState<"semua" | "belum" | "sudah">("semua");
  const [showPrint, setShowPrint] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [itemsRes, statsRes] = await Promise.all([
        apiFetch("/api/belanja"),
        apiFetch("/api/belanja/stats"),
      ]);
      if (!itemsRes.ok || !statsRes.ok) throw new Error("API error");
      setItems(await itemsRes.json());
      setStats(await statsRes.json());
    } catch {
      setError("Tidak bisa terhubung ke API.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.resource === "belanja") fetchData();
  });

  useEffect(() => {
    if (!authLoading && !user) { router.push("/login"); return; }
    if (user) fetchData();
  }, [authLoading, user, router, fetchData]);

  if (authLoading || !user) {
    return <div className="flex items-center justify-center min-h-screen"><div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" /></div>;
  }

  const handleAdd = async (data: Omit<BelanjaItem, "id" | "sudah_beli" | "tanggal_ditambah">) => {
    await apiFetch("/api/belanja", { method: "POST", body: JSON.stringify(data) });
    setShowForm(false);
    fetchData();
  };

  const handleEdit = async (data: Omit<BelanjaItem, "id" | "sudah_beli" | "tanggal_ditambah">) => {
    if (!editItem) return;
    await apiFetch(`/api/belanja/${editItem.id}`, { method: "PATCH", body: JSON.stringify(data) });
    setEditItem(null);
    fetchData();
  };

  const handleToggle = async (id: number) => {
    await apiFetch(`/api/belanja/${id}/toggle`, { method: "PATCH" });
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus item ini dari daftar belanja?")) return;
    await apiFetch(`/api/belanja/${id}`, { method: "DELETE" });
    fetchData();
  };

  const prioOrder: Record<string, number> = { Urgent: 0, Normal: 1, Nanti: 2 };
  const sorted = [...items].sort((a, b) => {
    if (a.sudah_beli !== b.sudah_beli) return a.sudah_beli ? 1 : -1;
    return (prioOrder[a.prioritas] ?? 1) - (prioOrder[b.prioritas] ?? 1);
  });

  const filtered = sorted.filter((i) => {
    if (filter === "belum") return !i.sudah_beli;
    if (filter === "sudah") return i.sudah_beli;
    return true;
  });

  return (
    <div className="flex flex-col min-h-full">
      {/* Print Preview */}
      {showPrint && (
        <PrintPreview
          title="Daftar Belanja"
          headers={["ID", "Nama", "Kategori", "Jumlah", "Prioritas", "Estimasi Harga", "Status", "Tanggal"]}
          rows={items.map((b) => [b.id, b.nama, b.kategori, b.jumlah, b.prioritas, formatRupiah(b.estimasi_harga), b.sudah_beli ? "Sudah Beli" : "Belum", b.tanggal_ditambah])}
          summary={stats ? [
            { label: "Total Item", value: String(stats.total) },
            { label: "Sudah Beli", value: String(stats.sudah_beli) },
            { label: "Belum Beli", value: String(stats.belum_beli) },
            { label: "Estimasi Total", value: formatRupiah(stats.total_estimasi) },
          ] : []}
          exportPath="/api/belanja/export"
          onClose={() => setShowPrint(false)}
        />
      )}

      {/* HEADER */}
      <header className="border-b-2 border-orange-500" style={{ background: "var(--header-bg)" }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 sm:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="text-2xl sm:text-4xl shrink-0">🛒</div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-orange-500 leading-none truncate">DAFTAR BELANJA</h1>
                <p className="mt-1 text-[10px] sm:text-[11px] tracking-[2px] sm:tracking-[3px] uppercase text-zinc-500">Alat & Material yang Harus Dibeli</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-red-400 hover:border-red-500 transition">Keluar</button>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            <Link href="/opname" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Stok Opname</Link>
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
              {/* STATS */}
              {stats && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-zinc-100">{stats.belum_beli}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Belum Beli</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-red-400">{stats.urgent}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Urgent</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-emerald-400">{stats.sudah_beli}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Sudah Beli</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-lg font-bold text-orange-400">{formatRupiah(stats.total_estimasi)}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Estimasi Total</div>
                  </div>
                </div>
              )}

              {/* TOOLBAR */}
              <div className="flex flex-wrap items-center gap-2 mb-5">
                <button onClick={() => { setEditItem(null); setShowForm(true); }}
                  className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-bold text-black hover:bg-orange-400 transition flex items-center gap-2">
                  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  Tambah Item
                </button>

                <button onClick={() => setShowPrint(true)}
                  className="rounded-lg border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition flex items-center gap-2">
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" /><rect x="6" y="14" width="12" height="8" />
                  </svg>
                  Cetak
                </button>

                <div className="flex-1" />
                {(["semua", "belum", "sudah"] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)}
                    className={`rounded-full px-4 py-1.5 text-[11px] font-semibold transition ${filter === f ? "bg-orange-500 text-black" : "bg-zinc-800 text-zinc-400 hover:text-zinc-100"}`}>
                    {f === "semua" ? "Semua" : f === "belum" ? "Belum Beli" : "Sudah Beli"}
                  </button>
                ))}
              </div>

              {/* FORM */}
              {(showForm || editItem) && (
                <div className="rounded-xl border border-orange-500/30 bg-zinc-900 p-6 mb-6">
                  <h3 className="text-sm font-bold text-orange-400 mb-4">
                    {editItem ? `Edit: ${editItem.nama}` : "Tambah Item Baru"}
                  </h3>
                  <BelanjaForm initial={editItem || undefined} onSubmit={editItem ? handleEdit : handleAdd} onCancel={() => { setShowForm(false); setEditItem(null); }} />
                </div>
              )}

              {/* LIST */}
              {filtered.length === 0 && !showForm && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900 py-16 text-center">
                  <div className="text-4xl mb-3">🛒</div>
                  <p className="text-sm text-zinc-500">
                    {items.length === 0 ? "Daftar belanja kosong. Tambahkan item yang perlu dibeli." : "Tidak ada item sesuai filter."}
                  </p>
                </div>
              )}

              {filtered.length > 0 && (
                <div className="space-y-2">
                  {filtered.map((item) => {
                    const ps = prioStyle[item.prioritas] || prioStyle["Normal"];
                    return (
                      <div key={item.id}
                        className={`rounded-xl border overflow-hidden transition group ${
                          item.sudah_beli ? "border-emerald-500/20 bg-emerald-950/10" : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                        }`}>
                        <div className="flex items-start gap-4 px-5 py-4">
                          <button onClick={() => handleToggle(item.id)}
                            className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${
                              item.sudah_beli ? "border-emerald-500 bg-emerald-500 text-black" : "border-zinc-600 hover:border-orange-500"
                            }`}>
                            {item.sudah_beli && <CheckIcon />}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-sm font-bold transition ${item.sudah_beli ? "text-zinc-500 line-through" : "text-zinc-100"}`}>{item.nama}</span>
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${ps.bg} ${ps.text} ${ps.border}`}>{item.prioritas}</span>
                              <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{item.kategori}</span>
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-0.5 mt-1.5 text-[11px] text-zinc-500">
                              <span>Jumlah: <span className="font-bold text-orange-400">{item.jumlah}</span></span>
                              {item.estimasi_harga > 0 && (
                                <span>Harga: <span className="font-bold text-zinc-300">{formatRupiah(item.estimasi_harga)}</span>
                                  {item.jumlah > 1 && <span className="text-zinc-600"> (total: {formatRupiah(item.estimasi_harga * item.jumlah)})</span>}
                                </span>
                              )}
                              <span className="text-zinc-600">Ditambah: {item.tanggal_ditambah}</span>
                            </div>
                            {item.catatan && <p className="mt-1 text-[10px] text-zinc-600 italic">{item.catatan}</p>}
                          </div>

                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition shrink-0">
                            <button onClick={() => { setShowForm(false); setEditItem(item); }}
                              className="rounded-md p-2 text-zinc-500 hover:bg-zinc-800 hover:text-orange-400 transition" title="Edit">
                              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>
                            <button onClick={() => handleDelete(item.id)}
                              className="rounded-md p-2 text-zinc-500 hover:bg-zinc-800 hover:text-red-400 transition" title="Hapus">
                              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                              </svg>
                            </button>
                          </div>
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

"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, API_BASE } from "../lib/api";
import { useAuth } from "../components/AuthProvider";
import { useWebSocket } from "../hooks/useWebSocket";
import CustomSelect from "../components/CustomSelect";
import { ThemeToggle } from "../components/ThemeProvider";
import PrintPreview from "../components/PrintPreview";

type Alat = {
  id: number;
  nama: string;
  kategori: string;
  jumlah: number;
  kondisi: string;
  lokasi: string;
  catatan: string;
  tanggal_beli: string | null;
  kode_alat: string;
  merk: string;
  model: string;
  foto: string | null;
  pemilik: string;
};

type InvStats = {
  total_alat: number;
  total_unit: number;
  baik: number;
  perlu_service: number;
  rusak: number;
  per_kategori: Record<string, number>;
};

const KATEGORI = ["Mesin", "Alat Tangan", "Alat Ukur", "Keselamatan", "Pendukung", "Komponen", "Full Exhaust System"];
const KONDISI = ["Baik", "Perlu Service", "Rusak"];
const PEMILIK = ["Adi", "Vero"];

const kondisiStyle: Record<string, { bg: string; text: string }> = {
  Baik: { bg: "bg-emerald-500/15 border-emerald-500/25", text: "text-emerald-400" },
  "Perlu Service": { bg: "bg-amber-500/15 border-amber-500/25", text: "text-amber-400" },
  Rusak: { bg: "bg-red-500/15 border-red-500/25", text: "text-red-400" },
};

const kategoriIcon: Record<string, string> = {
  Mesin: "⚙️",
  "Alat Tangan": "🔧",
  "Alat Ukur": "📏",
  Keselamatan: "🛡️",
  Pendukung: "🔩",
  Komponen: "🔗",
  "Full Exhaust System": "💨",
};

// ============ FORM ============

function AlatForm({
  onSubmit,
  onCancel,
  initial,
}: {
  onSubmit: (data: Omit<Alat, "id">) => void;
  onCancel: () => void;
  initial?: Alat;
}) {
  const [nama, setNama] = useState(initial?.nama || "");
  const [kodeAlat, setKodeAlat] = useState(initial?.kode_alat || "");
  const [merk, setMerk] = useState(initial?.merk || "");
  const [model, setModel] = useState(initial?.model || "");
  const [kategori, setKategori] = useState(initial?.kategori || KATEGORI[0]);
  const [jumlah, setJumlah] = useState(initial?.jumlah || 1);
  const [kondisi, setKondisi] = useState(initial?.kondisi || "Baik");
  const [lokasi, setLokasi] = useState(initial?.lokasi || "");
  const [catatan, setCatatan] = useState(initial?.catatan || "");
  const [tanggalBeli, setTanggalBeli] = useState(initial?.tanggal_beli || "");
  const [pemilik, setPemilik] = useState(initial?.pemilik || "");
  const [foto, setFoto] = useState<string | null>(initial?.foto || null);
  const [uploading, setUploading] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    const res = await apiFetch("/api/upload", { method: "POST", body: formData });
    if (res.ok) {
      const data = await res.json();
      setFoto(data.filename);
    }
    setUploading(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    onSubmit({
      nama: nama.trim(),
      kategori,
      jumlah,
      kondisi,
      lokasi: lokasi.trim(),
      catatan: catatan.trim(),
      tanggal_beli: tanggalBeli || null,
      kode_alat: kodeAlat.trim(),
      merk: merk.trim(),
      model: model.trim(),
      foto,
      pemilik,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Nama */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
          Nama Alat *
        </label>
        <input
          type="text"
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          placeholder="Contoh: Mesin Las TIG Miller"
          required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition"
        />
      </div>

      {/* Kode, Merk, Model */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kode Alat</label>
          <input type="text" value={kodeAlat} onChange={(e) => setKodeAlat(e.target.value)} placeholder="MLS-001"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition font-mono" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Merk</label>
          <input type="text" value={merk} onChange={(e) => setMerk(e.target.value)} placeholder="Contoh: Miller, Bosch"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Model</label>
          <input type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Contoh: GWS 750-100"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition" />
        </div>
      </div>

      {/* Pemilik, Kategori & Jumlah */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Pemilik</label>
          <CustomSelect value={pemilik} onChange={setPemilik}
            options={[{ value: "", label: "-- Pilih --" }, ...PEMILIK.map((p) => ({ value: p, label: p }))]} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kategori</label>
          <CustomSelect value={kategori} onChange={setKategori}
            options={KATEGORI.map((k) => ({ value: k, label: `${kategoriIcon[k]} ${k}` }))} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Jumlah Unit</label>
          <input type="number" min={1} value={jumlah} onChange={(e) => setJumlah(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-orange-500 transition" />
        </div>
      </div>

      {/* Kondisi & Tanggal Beli */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kondisi</label>
          <CustomSelect value={kondisi} onChange={setKondisi}
            options={KONDISI.map((k) => ({ value: k, label: k }))} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Tanggal Beli</label>
          <input type="date" value={tanggalBeli} onChange={(e) => setTanggalBeli(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-orange-500 transition" />
        </div>
      </div>

      {/* Lokasi */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Lokasi Penempatan</label>
        <input type="text" value={lokasi} onChange={(e) => setLokasi(e.target.value)} placeholder="Contoh: Area Welding Station"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition" />
      </div>

      {/* Foto */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Foto Alat</label>
        <div className="flex items-center gap-3">
          <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-400 hover:border-orange-500 transition">
            {uploading ? "Mengupload..." : "Pilih File"}
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" disabled={uploading} />
          </label>
          {foto && (
            <div className="flex items-center gap-2">
              <img src={`${API_BASE}/api/uploads/${foto}`} alt="preview" className="h-10 w-10 rounded-md object-cover border border-zinc-700" />
              <button type="button" onClick={() => setFoto(null)} className="text-xs text-red-400 hover:text-red-300">Hapus</button>
            </div>
          )}
        </div>
      </div>

      {/* Catatan */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Catatan</label>
        <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} placeholder="Catatan tambahan..."
          className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-orange-500 transition resize-none" />
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-2">
        <button type="submit" className="flex-1 rounded-lg bg-orange-500 py-2.5 text-sm font-bold text-black hover:bg-orange-400 transition">
          {initial ? "Simpan Perubahan" : "Tambah Alat"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm text-zinc-400 hover:border-zinc-500 hover:text-zinc-100 transition">
          Batal
        </button>
      </div>
    </form>
  );
}


// ============ MAIN ============

export default function InventarisPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Alat[]>([]);
  const [stats, setStats] = useState<InvStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<Alat | null>(null);
  const [filterKategori, setFilterKategori] = useState("Semua");
  const [filterKondisi, setFilterKondisi] = useState("Semua");
  const [filterPemilik, setFilterPemilik] = useState("Semua");
  const [showPrint, setShowPrint] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [invRes, statsRes] = await Promise.all([
        apiFetch("/api/inventaris"),
        apiFetch("/api/inventaris/stats"),
      ]);
      if (!invRes.ok || !statsRes.ok) throw new Error("API error");
      setItems(await invRes.json());
      setStats(await statsRes.json());
    } catch {
      setError("Tidak bisa terhubung ke API. Pastikan backend berjalan di port 8000.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.resource === "inventaris") fetchData();
  });

  useEffect(() => {
    if (!authLoading && !user) { router.push("/login"); return; }
    if (user) fetchData();
  }, [authLoading, user, router, fetchData]);

  if (authLoading || !user) {
    return <div className="flex items-center justify-center min-h-screen"><div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-800 border-t-orange-500" /></div>;
  }

  const handleAdd = async (data: Omit<Alat, "id">) => {
    await apiFetch("/api/inventaris", { method: "POST", body: JSON.stringify(data) });
    setShowForm(false);
    fetchData();
  };

  const handleEdit = async (data: Omit<Alat, "id">) => {
    if (!editItem) return;
    await apiFetch(`/api/inventaris/${editItem.id}`, { method: "PATCH", body: JSON.stringify(data) });
    setEditItem(null);
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus alat ini dari inventaris?")) return;
    await apiFetch(`/api/inventaris/${id}`, { method: "DELETE" });
    fetchData();
  };

  const filtered = items.filter((a) => {
    if (filterKategori !== "Semua" && a.kategori !== filterKategori) return false;
    if (filterKondisi !== "Semua" && a.kondisi !== filterKondisi) return false;
    if (filterPemilik !== "Semua" && a.pemilik !== filterPemilik) return false;
    return true;
  });

  const groupedByPemilik: Record<string, typeof filtered> = {};
  for (const a of filtered) {
    const owner = a.pemilik || "Belum Ditentukan";
    if (!groupedByPemilik[owner]) groupedByPemilik[owner] = [];
    groupedByPemilik[owner].push(a);
  }
  // Sort: Adi first, Vero second, unassigned last
  const ownerOrder = ["Adi", "Vero", "Belum Ditentukan"];
  const sortedOwners = Object.keys(groupedByPemilik).sort((a, b) => {
    const ia = ownerOrder.indexOf(a), ib = ownerOrder.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return (
    <div className="flex flex-col min-h-full">
      {/* Print Preview */}
      {showPrint && (
        <PrintPreview
          title="Laporan Inventaris Alat"
          headers={["Kode", "Nama", "Kategori", "Pemilik", "Jumlah", "Kondisi", "Lokasi", "Merk/Model"]}
          rows={filtered.map((a) => [a.kode_alat, a.nama, a.kategori, a.pemilik || "-", a.jumlah, a.kondisi, a.lokasi, `${a.merk} ${a.model}`.trim()])}
          summary={stats ? [
            { label: "Jenis Alat", value: String(stats.total_alat) },
            { label: "Total Unit", value: String(stats.total_unit) },
            { label: "Baik", value: String(stats.baik) },
            { label: "Perlu Service", value: String(stats.perlu_service) },
            { label: "Rusak", value: String(stats.rusak) },
          ] : []}
          exportPath="/api/inventaris/export"
          onClose={() => setShowPrint(false)}
        />
      )}

      {/* HEADER */}
      <header className="border-b-2 border-orange-500" style={{ background: "var(--header-bg)" }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 sm:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="text-2xl sm:text-4xl shrink-0">📋</div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-orange-500 leading-none truncate">INVENTARIS ALAT</h1>
                <p className="mt-1 text-[10px] sm:text-[11px] tracking-[2px] sm:tracking-[3px] uppercase text-zinc-500">Daftar Peralatan yang Sudah Dimiliki</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-red-400 hover:border-red-500 transition">Keluar</button>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            <Link href="/opname" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Stok Opname</Link>
            <Link href="/belanja" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Daftar Belanja</Link>
            <Link href="/keuangan" className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition whitespace-nowrap shrink-0">Keuangan</Link>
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 mb-6">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-zinc-100">{stats.total_alat}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Jenis Alat</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-orange-400">{stats.total_unit}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Total Unit</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-emerald-400">{stats.baik}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Baik</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-amber-400">{stats.perlu_service}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Perlu Service</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                    <div className="text-2xl font-bold text-red-400">{stats.rusak}</div>
                    <div className="text-[10px] text-zinc-500 mt-1">Rusak</div>
                  </div>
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
                  Tambah Alat
                </button>

                <button onClick={() => setShowPrint(true)}
                  className="rounded-lg border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:border-orange-500 hover:text-orange-400 transition flex items-center gap-2">
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" /><rect x="6" y="14" width="12" height="8" />
                  </svg>
                  Cetak
                </button>

                <div className="flex-1" />

                <CustomSelect value={filterPemilik} onChange={setFilterPemilik} size="sm"
                  options={[{ value: "Semua", label: "Semua Pemilik" }, ...PEMILIK.map((p) => ({ value: p, label: p })), { value: "", label: "Belum Ditentukan" }]} />

                <CustomSelect value={filterKategori} onChange={setFilterKategori} size="sm"
                  options={[{ value: "Semua", label: "Semua Kategori" }, ...KATEGORI.map((k) => ({ value: k, label: k }))]} />

                <CustomSelect value={filterKondisi} onChange={setFilterKondisi} size="sm"
                  options={[{ value: "Semua", label: "Semua Kondisi" }, ...KONDISI.map((k) => ({ value: k, label: k }))]} />
              </div>

              {/* ADD/EDIT FORM */}
              {(showForm || editItem) && (
                <div className="rounded-xl border border-orange-500/30 bg-zinc-900 p-6 mb-6">
                  <h3 className="text-sm font-bold text-orange-400 mb-4">
                    {editItem ? `Edit: ${editItem.nama}` : "Tambah Alat Baru"}
                  </h3>
                  <AlatForm
                    initial={editItem || undefined}
                    onSubmit={editItem ? handleEdit : handleAdd}
                    onCancel={() => { setShowForm(false); setEditItem(null); }}
                  />
                </div>
              )}

              {/* LIST - Grouped by Pemilik */}
              {filtered.length === 0 && !showForm && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900 py-16 text-center">
                  <div className="text-4xl mb-3">🔧</div>
                  <p className="text-sm text-zinc-500">
                    {items.length === 0 ? 'Belum ada alat. Klik "Tambah Alat" untuk mulai.' : "Tidak ada alat sesuai filter."}
                  </p>
                </div>
              )}

              {filtered.length > 0 && sortedOwners.map((owner) => {
                const alatList = groupedByPemilik[owner];
                const colorMap: Record<string, string> = {
                  Adi: "bg-blue-500/15 text-blue-400 border border-blue-500/25",
                  Vero: "bg-purple-500/15 text-purple-400 border border-purple-500/25",
                };
                const badgeClass = colorMap[owner] || "bg-zinc-700/30 text-zinc-400 border border-zinc-600";
                return (
                <div key={owner} className="mb-6">
                  {/* Group Header */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${badgeClass}`}>
                      {owner === "Belum Ditentukan" ? "?" : owner[0]}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-zinc-100">Inventaris {owner}</h3>
                      <p className="text-[10px] text-zinc-500">{alatList.length} jenis &middot; {alatList.reduce((s, a) => s + a.jumlah, 0)} unit total</p>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="space-y-2">
                    {alatList.map((alat) => {
                      const ks = kondisiStyle[alat.kondisi] || kondisiStyle["Baik"];
                      return (
                        <div key={alat.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 hover:border-zinc-700 transition group">
                          <div className="flex items-start gap-4">
                            {/* Icon / Foto */}
                            {alat.foto ? (
                              <img src={`${API_BASE}/api/uploads/${alat.foto}`} alt={alat.nama} className="w-12 h-12 rounded-lg object-cover border border-zinc-700 shrink-0" />
                            ) : (
                              <div className="text-2xl mt-0.5">{kategoriIcon[alat.kategori] || "🔩"}</div>
                            )}

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {alat.kode_alat && (
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-800 text-orange-400 border border-zinc-700">{alat.kode_alat}</span>
                                )}
                                <span className="text-sm font-bold text-zinc-100">{alat.nama}</span>
                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${ks.bg} ${ks.text}`}>{alat.kondisi}</span>
                                <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{alat.kategori}</span>
                              </div>

                              <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-[11px] text-zinc-500">
                                {(alat.merk || alat.model) && (
                                  <span><span className="text-zinc-600">Merk:</span> {alat.merk} {alat.model}</span>
                                )}
                                <span><span className="text-zinc-600">Jumlah:</span> <span className="text-orange-400 font-bold">{alat.jumlah} unit</span></span>
                                {alat.lokasi && (<span><span className="text-zinc-600">Lokasi:</span> {alat.lokasi}</span>)}
                                {alat.tanggal_beli && (<span><span className="text-zinc-600">Beli:</span> {alat.tanggal_beli}</span>)}
                              </div>

                              {alat.catatan && (<p className="mt-1.5 text-[11px] text-zinc-600 italic">{alat.catatan}</p>)}
                            </div>

                            {/* Actions */}
                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition shrink-0">
                              <button onClick={() => { setShowForm(false); setEditItem(alat); }}
                                className="rounded-md p-2 text-zinc-500 hover:bg-zinc-800 hover:text-orange-400 transition" title="Edit">
                                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>
                              <button onClick={() => handleDelete(alat.id)}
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
                </div>
                );
              })}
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

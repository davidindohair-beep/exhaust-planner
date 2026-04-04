"use client";

import { apiFetch } from "../lib/api";

type PrintPreviewProps = {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
  exportPath: string;
  whatsappPath?: string;
  onClose: () => void;
};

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

async function shareWhatsApp(whatsappPath: string, pdfPath: string, pdfFilename: string) {
  // Download PDF first
  await downloadExport(pdfPath, pdfFilename);
  // Then open WhatsApp with text
  const res = await apiFetch(whatsappPath);
  if (!res.ok) return;
  const { text } = await res.json();
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
}

export default function PrintPreview({ title, headers, rows, summary, exportPath, whatsappPath, onClose }: PrintPreviewProps) {
  const now = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  const fname = title.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0 backdrop-blur-sm" style={{ background: "var(--overlay-bg, rgba(0,0,0,0.6))" }} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <h3 className="text-sm font-bold text-zinc-100">Preview Cetak</h3>
            <p className="text-[10px] text-zinc-500 mt-0.5">{title} &mdash; {now}</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-100 transition">
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>

        {/* Preview Table */}
        <div className="flex-1 overflow-auto px-6 py-4">
          {/* Summary */}
          {summary && summary.length > 0 && (
            <div className="flex flex-wrap gap-4 mb-4 pb-4 border-b border-zinc-800">
              {summary.map((s) => (
                <div key={s.label} className="text-xs">
                  <span className="text-zinc-500">{s.label}: </span>
                  <span className="text-zinc-100 font-bold font-mono">{s.value}</span>
                </div>
              ))}
            </div>
          )}

          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-zinc-800">
                {headers.map((h) => (
                  <th key={h} className="text-left py-2 px-2 text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-b border-zinc-800/50 hover:bg-zinc-800/30">
                  {row.map((cell, j) => (
                    <td key={j} className="py-2 px-2 text-zinc-300 whitespace-nowrap">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {rows.length === 0 && (
            <div className="py-10 text-center text-zinc-500 text-xs">Tidak ada data untuk dicetak.</div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-zinc-800">
          <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Cetak sebagai:</span>

          <button onClick={() => { downloadExport(`${exportPath}?format=pdf`, `${fname}.pdf`); }}
            className="rounded-lg bg-blue-500/15 border border-blue-500/30 px-4 py-2 text-xs font-bold text-blue-400 hover:bg-blue-500/25 transition flex items-center gap-2">
            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
            </svg>
            Download PDF
          </button>

          <button onClick={() => { downloadExport(`${exportPath}?format=csv`, `${fname}.csv`); }}
            className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-4 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 transition flex items-center gap-2">
            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download CSV
          </button>

          {whatsappPath && (
            <button onClick={() => shareWhatsApp(whatsappPath, `${exportPath}?format=pdf`, `${fname}.pdf`)}
              className="rounded-lg bg-green-500/15 border border-green-500/30 px-4 py-2 text-xs font-bold text-green-400 hover:bg-green-500/25 transition flex items-center gap-2">
              <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Kirim WhatsApp + PDF
            </button>
          )}

          <div className="flex-1" />

          <button onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-xs text-zinc-400 hover:border-zinc-500 hover:text-zinc-100 transition">
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

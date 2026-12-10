import { STATUS_META } from "@/lib/status";
import type { Property } from "@/types/property";

const HEADERS = ["estado", "condado", "parcel_id", "acres", "custo total", "valor de mercado", "impostos", "status", "favorito", "link da fonte", "link de compra", "notas"];

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function propertiesToCsv(rows: Property[]): string {
  const lines = rows.map((p) =>
    [
      p.state,
      p.county ?? p.county_name,
      p.parcel_id,
      p.acreage,
      p.total_cost,
      p.assessed_market_value,
      p.taxes_owed,
      STATUS_META[p.status]?.label ?? p.status,
      p.favorite ? "sim" : "não",
      p.source_detail_url,
      p.direct_buy_url ?? p.portal_buy_url,
      p.notes,
    ].map(cell).join(","),
  );
  return [HEADERS.join(","), ...lines].join("\r\n");
}

export function exportCsv(rows: Property[]) {
  const blob = new Blob(["\uFEFF" + propertiesToCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `landradar-lotes-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import {
  CHECKLIST_KEYS,
  EMPTY_CHECKLIST,
  type ChecklistItem,
  type ChecklistKey,
  type ChecklistState,
  type DueDiligenceChecklist,
} from "@/types/property";

export const STATE_LABEL: Record<ChecklistState, string> = {
  ok: "OK",
  alert: "Alerta",
  fail: "Reprovado",
  unchecked: "Não verificado",
};

export const BUDGET_LIMIT = 1000;

/** Aceita o formato antigo (true/false/null) e o novo ({state, note}). */
export function normalizeChecklist(raw: unknown): DueDiligenceChecklist {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...EMPTY_CHECKLIST };
  for (const k of CHECKLIST_KEYS) {
    const v = src[k];
    let item: ChecklistItem = { state: "unchecked", note: null };
    if (v === true) item = { state: "ok", note: null };
    else if (v === false) item = { state: "fail", note: null };
    else if (v && typeof v === "object") {
      const o = v as { state?: unknown; note?: unknown };
      const st = o.state;
      item = {
        state: st === "ok" || st === "alert" || st === "fail" ? st : "unchecked",
        note: typeof o.note === "string" && o.note ? o.note : null,
      };
    }
    out[k] = item;
  }
  return out;
}

/** budget_ok automático: fail se custo > 1000; ok se custo <= 1000 e margem > 0; alert se margem nula ou <= 0. */
export function budgetState(total_cost: number | null, est_margin: number | null): ChecklistState {
  if (total_cost == null) return "unchecked";
  if (total_cost > BUDGET_LIMIT) return "fail";
  return est_margin != null && est_margin > 0 ? "ok" : "alert";
}

/** FEMA: Reprovado vira só Alerta. */
export function effectiveState(key: ChecklistKey, s: ChecklistState): ChecklistState {
  return key === "flood_zone" && s === "fail" ? "alert" : s;
}

/** Checklist com budget_ok calculado e flood_zone sem reprovação. */
export function resolveChecklist(
  raw: unknown,
  p: { total_cost: number | null; est_margin: number | null },
): DueDiligenceChecklist {
  const c = normalizeChecklist(raw);
  c.flood_zone = { ...c.flood_zone, state: effectiveState("flood_zone", c.flood_zone.state) };
  c.budget_ok = { ...c.budget_ok, state: budgetState(p.total_cost, p.est_margin) };
  return c;
}

export const verifiedCount = (c: DueDiligenceChecklist) =>
  CHECKLIST_KEYS.filter((k) => c[k].state !== "unchecked").length;

export const isReadyToBuy = (c: DueDiligenceChecklist) =>
  CHECKLIST_KEYS.every((k) => c[k].state !== "fail" && c[k].state !== "unchecked");

export function femaUrl(p: { latitude: number | null; longitude: number | null; county: string | null; county_name: string | null; state: string | null }) {
  const q =
    p.latitude != null && p.longitude != null
      ? `${p.latitude},${p.longitude}`
      : `${p.county ?? p.county_name ?? ""} County, ${p.state ?? ""}`;
  return `https://msc.fema.gov/portal/search?AddressQuery=${encodeURIComponent(q)}`;
}

export const WETLANDS_URL = "https://fwsprimary.wim.usgs.gov/wetlands/apps/wetlands-mapper/";

import { describe, expect, it } from "vitest";
import { budgetState, isReadyToBuy, normalizeChecklist, resolveChecklist, verifiedCount } from "@/lib/checklist";
import { CHECKLIST_KEYS, EMPTY_CHECKLIST } from "@/types/property";

describe("checklist de 11 itens", () => {
  it("converte formato antigo: true→ok, false→fail, null→unchecked; novos itens unchecked", () => {
    const c = normalizeChecklist({ road_access: true, flood_zone: false, zoning: null });
    expect(c.road_access.state).toBe("ok");
    expect(c.flood_zone.state).toBe("fail");
    expect(c.zoning.state).toBe("unchecked");
    expect(c.wetland.state).toBe("unchecked");
    expect(Object.keys(c)).toHaveLength(11);
  });
  it("budget_ok: fail acima de 1000, ok com margem positiva, alert com margem nula", () => {
    expect(budgetState(1001, 500)).toBe("fail");
    expect(budgetState(1000, 1)).toBe("ok");
    expect(budgetState(800, null)).toBe("alert");
  });
  it("FEMA reprovado vira alerta", () => {
    const c = resolveChecklist({ flood_zone: { state: "fail", note: null } }, { total_cost: 500, est_margin: 100 });
    expect(c.flood_zone.state).toBe("alert");
  });
  it("pronto p/ comprar só sem fail e sem unchecked; conta verificados", () => {
    const all = { ...EMPTY_CHECKLIST };
    for (const k of CHECKLIST_KEYS) all[k] = { state: "ok", note: null };
    expect(isReadyToBuy(all)).toBe(true);
    expect(verifiedCount(all)).toBe(11);
    expect(isReadyToBuy({ ...all, hoa: { state: "alert", note: null } })).toBe(true);
    expect(isReadyToBuy({ ...all, hoa: { state: "unchecked", note: null } })).toBe(false);
    expect(isReadyToBuy({ ...all, hoa: { state: "fail", note: null } })).toBe(false);
  });
});

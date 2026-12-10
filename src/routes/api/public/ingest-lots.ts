import { createFileRoute } from "@tanstack/react-router";

// Webhook do Apify (substitui a Edge Function "ingest-lots"; mesma lógica).
// Protegido pelo header x-webhook-secret.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const txt = (v: unknown): string | null => {
  const s = (v ?? "").toString().trim();
  return s ? s : null;
};

const inRange = (n: number | null, min: number, max: number): number | null =>
  n !== null && n >= min && n <= max ? n : null;

const safeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};

export const Route = createFileRoute("/api/public/ingest-lots")({
  server: {
    handlers: {
      GET: async () => json({ error: "Method not allowed" }, 405),
      POST: async ({ request }) => {
        const startedAt = new Date().toISOString();
        const secret = process.env["WEBHOOK_SECRET"];
        const apifyToken = process.env["APIFY_TOKEN"];
        if (!secret || !apifyToken) return json({ error: "Servidor nao configurado" }, 500);

        const provided = request.headers.get("x-webhook-secret") ?? "";
        if (!safeEqual(provided, secret)) return json({ error: "Unauthorized" }, 401);

        let body: any;
        try {
          body = await request.json();
        } catch {
          return json({ error: "JSON invalido" }, 400);
        }

        if (body?.eventType && body.eventType !== "ACTOR.RUN.SUCCEEDED") {
          return json({ ignored: true, eventType: body.eventType });
        }

        const resource = body?.resource ?? {};
        const datasetId: string | undefined = resource.defaultDatasetId ?? body?.datasetId;
        const taskId: string | undefined = resource.actorTaskId ?? body?.taskId;
        if (!datasetId || !taskId) return json({ error: "datasetId/taskId ausente" }, 400);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const supabase = supabaseAdmin as any;

        const { data: county, error: cErr } = await supabase
          .from("counties_states")
          .select("id, state, portal_buy_url")
          .eq("apify_task_id", taskId)
          .eq("is_active", true)
          .maybeSingle();
        if (cErr || !county) {
          return json({ error: "Condado nao mapeado para este task", taskId }, 404);
        }

        const items: any[] = [];
        const PAGE = 1000;
        for (let offset = 0; offset < 10000; offset += PAGE) {
          const res = await fetch(
            `https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&format=json&limit=${PAGE}&offset=${offset}`,
            { headers: { Authorization: `Bearer ${apifyToken}` } },
          );
          if (!res.ok) return json({ error: `Apify dataset error ${res.status}` }, 502);
          const page = await res.json();
          items.push(...page);
          if (page.length < PAGE) break;
        }

        const seen = new Set<string>();
        const rows: Record<string, any>[] = [];
        for (const it of items) {
          const parcel = txt(it.parcel_id ?? it.parcel_number ?? it.apn);
          if (!parcel || seen.has(parcel)) continue;
          seen.add(parcel);
          const otc = num(it.otc_price);
          const market = num(it.market_value);
          const taxes = num(it.taxes_due);
          let estimated: number | null = otc;
          if (county.state === "MS") {
            const cands = [market != null ? 0.5 * market : null, taxes].filter((n): n is number => n != null);
            estimated = cands.length ? Math.max(...cands) : null;
          }
          rows.push({
            county_state_id: county.id,
            parcel_id: parcel,
            county: txt(it.county),
            legal_description: txt(it.legal_description),
            subdivision: txt(it.subdivision),
            acreage: num(it.acreage),
            otc_price: otc,
            estimated_price: estimated,
            assessed_market_value: market,
            taxes_owed: taxes,
            latitude: inRange(num(it.latitude), -90, 90),
            longitude: inRange(num(it.longitude), -180, 180),
            direct_buy_url: txt(it.direct_buy_url),
            source_detail_url: txt(it.details_url ?? it.source_detail_url),
            raw_payload: it,
          });
        }

        // Só estes campos são atualizados em lotes já existentes.
        const UPDATABLE = ["otc_price", "estimated_price", "assessed_market_value", "taxes_owed", "acreage", "county", "legal_description", "source_detail_url", "raw_payload"] as const;

        let inserted = 0;
        let updated = 0;
        for (let i = 0; i < rows.length; i += 500) {
          const chunk = rows.slice(i, i + 500);
          const seenAt = new Date().toISOString();
          // 1) novos lotes (existentes são ignorados)
          const { data: ins, error } = await supabase
            .from("otc_properties")
            .upsert(chunk.map((r) => ({ ...r, last_seen_at: seenAt })), { onConflict: "county_state_id,parcel_id", ignoreDuplicates: true })
            .select("parcel_id");
          if (error) return json({ error: error.message, inserted_before_error: inserted }, 500);
          inserted += ins?.length ?? 0;
          const newIds = new Set((ins ?? []).map((r: any) => r["parcel_id"]));
          // 2) existentes: atualiza só os campos permitidos
          const existing = chunk
            .filter((r) => !newIds.has(r["parcel_id"]))
            .map((r) => {
              const u: Record<string, unknown> = { county_state_id: r["county_state_id"], parcel_id: r["parcel_id"], last_seen_at: seenAt };
              for (const k of UPDATABLE) u[k] = r[k];
              return u;
            });
          if (existing.length) {
            const { data: up, error: uErr } = await supabase
              .from("otc_properties")
              .upsert(existing, { onConflict: "county_state_id,parcel_id" })
              .select("id");
            if (uErr) return json({ error: uErr.message, inserted, updated_before_error: updated }, 500);
            updated += up?.length ?? 0;
          }
        }

        const { error: sErr } = await supabase
          .from("counties_states")
          .update({ last_synced_at: startedAt })
          .eq("id", county.id);
        if (sErr) return json({ error: sErr.message, inserted, updated }, 500);

        return json({
          received: items.length,
          unique_in_batch: rows.length,
          inserted,
          updated,
        });
      },
    },
  },
});

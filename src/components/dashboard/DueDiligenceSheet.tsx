import { useEffect, useState } from "react";
import { Copy, ExternalLink, Map as MapIcon, Megaphone, Satellite, ShoppingCart, Waves } from "lucide-react";
import { toast } from "sonner";
import { adInputFromProperty, checklistMismatch, generateAd, isPortalCounty, joinAd, splitAd } from "@/lib/ad-generator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useUpdateProperty } from "@/hooks/use-properties";
import type { RejectionReason } from "@/lib/status";
import { cn } from "@/lib/utils";
import { femaUrl, isReadyToBuy, resolveChecklist, STATE_LABEL, verifiedCount, WETLANDS_URL } from "@/lib/checklist";
import {
  type ChecklistKey,
  type ChecklistState,
  type DueDiligenceChecklist,
  type Property,
  type PropertyPatch,
  type PropertyStatus,
} from "@/types/property";
import { Margin, Price, StatusSelect, copyParcel, place, UnavailableBadge, buyLink } from "@/components/dashboard/PropertiesTable";

const GROUPS: { title: string; items: { key: ChecklistKey; label: string; reject?: RejectionReason }[] }[] = [
  {
    title: "A. Terreno",
    items: [
      { key: "road_access", label: "Acesso por estrada", reject: "no_legal_road_access" },
      { key: "visual_check", label: "Conferência visual (satélite/Street View: o terreno existe, sem ocupação)", reject: "other" },
      { key: "zoning", label: "Zoneamento", reject: "other" },
      { key: "flood_zone", label: "Zona de inundação FEMA" },
      { key: "wetland", label: "Áreas úmidas", reject: "wetland" },
    ],
  },
  {
    title: "B. Jurídico",
    items: [
      { key: "title_chain", label: "Cadeia de título (escrituras e donos notificados)", reject: "title_issue" },
      { key: "surviving_liens", label: "Dívidas que sobrevivem (code enforcement, IRS/federal, municipais)", reject: "surviving_liens" },
      { key: "hoa", label: "HOA / condomínio", reject: "other" },
      { key: "tax_status", label: "Situação dos impostos", reject: "other" },
    ],
  },
  {
    title: "C. Financeiro",
    items: [
      { key: "comps", label: "Comparáveis vendidos", reject: "no_comps_margin" },
      { key: "budget_ok", label: "Dentro do orçamento (automático)", reject: "over_budget" },
    ],
  },
];
const ITEMS = GROUPS.flatMap((g) => g.items);
const STATES: ChecklistState[] = ["ok", "alert", "fail", "unchecked"];

const READY_OR_LATER: PropertyStatus[] = ["ready_to_buy", "purchased", "listed_for_sale", "sold"];

/** Funções de validação dos campos editáveis (retornam mensagem de erro ou null). */
export const validators = {
  latitude: (n: number | null) => (n !== null && (n < -90 || n > 90) ? "Latitude deve estar entre -90 e 90" : null),
  longitude: (n: number | null) => (n !== null && (n < -180 || n > 180) ? "Longitude deve estar entre -180 e 180" : null),
  target_sale_price: (n: number | null) => (n !== null && n <= 0 ? "Informe um valor positivo" : null),
  direct_buy_url: (s: string | null) => (s && !/^https?:\/\//i.test(s) ? "Deve começar com http:// ou https://" : null),
};

function Field({
  id,
  label,
  value,
  kind,
  validate,
  onSave,
  textarea,
  placeholder,
}: {
  id: string;
  label: string;
  value: string | number | null;
  kind: "number" | "text";
  validate?: (v: any) => string | null;
  onSave: (v: any, revert: () => void) => void;
  textarea?: boolean;
  placeholder?: string;
}) {
  const initial = value == null ? "" : String(value);
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(initial);
    setError(null);
  }, [initial]);

  function commit() {
    const raw = text.trim();
    if (raw === initial.trim()) return setError(null);
    let parsed: string | number | null = raw === "" ? null : raw;
    if (kind === "number" && parsed !== null) {
      const n = Number(String(parsed).replace(",", "."));
      if (!Number.isFinite(n)) return setError("Número inválido");
      parsed = n;
    }
    const err = validate?.(parsed) ?? null;
    setError(err);
    if (err) return;
    onSave(parsed, () => setText(initial));
  }

  const common = {
    id,
    value: text,
    placeholder,
    onBlur: commit,
    "aria-invalid": !!error,
    className: cn("text-xs", kind === "number" && "font-mono", error && "border-destructive"),
  };
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">{label}</Label>
      {textarea ? (
        <Textarea {...common} rows={4} onChange={(e) => setText(e.target.value)} />
      ) : (
        <Input {...common} inputMode={kind === "number" ? "decimal" : undefined} className={cn(common.className, "h-8")} onChange={(e) => setText(e.target.value)} />
      )}
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

function Shortcut({ href, label, icon: Icon, hint, onClick, tip }: { href: string | null; label: string; icon: typeof MapIcon; hint: string; onClick?: () => void; tip?: string }) {
  if (!href)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0}>
            <Button variant="outline" size="sm" className="h-8 w-full justify-start" disabled>
              <Icon className="h-4 w-4" /> {label}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
      </Tooltip>
    );
  const btn = (
    <Button variant="outline" size="sm" className="h-8 w-full justify-start" asChild>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        <Icon className="h-4 w-4" /> {label} <ExternalLink className="ml-auto h-3 w-3 opacity-60" />
      </a>
    </Button>
  );
  if (!tip) return btn;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{btn}</TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

function AdSection({
  p,
  checklist,
  onStatus,
}: {
  p: Property;
  checklist: DueDiligenceChecklist;
  onStatus: (s: PropertyStatus) => void;
}) {
  const update = useUpdateProperty();
  const saved = p.marketing_copy_generated ?? "";
  const [title, setTitle] = useState(() => splitAd(saved).title);
  const [body, setBody] = useState(() => splitAd(saved).body);
  useEffect(() => {
    const s = splitAd(saved);
    setTitle(s.title);
    setBody(s.body);
  }, [p.id, saved]);

  const missingGps = p.latitude == null || p.longitude == null;
  const missingPrice = p.target_sale_price == null;
  const blocked = missingGps || missingPrice;

  function persist(t: string, b: string) {
    update.mutate({ id: p.id, patch: { marketing_copy_generated: joinAd(t, b) } });
  }

  function generate() {
    if (saved.trim() && !window.confirm("Isso vai substituir o texto atual. Continuar?")) return;
    const ad = generateAd(adInputFromProperty(p, checklist));
    setTitle(ad.title);
    setBody(ad.body);
    persist(ad.title, ad.body);
  }

  function useShortTitle() {
    const ad = generateAd(adInputFromProperty(p, checklist));
    setTitle(ad.shortTitle);
    persist(ad.shortTitle, body);
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text).then(() => toast.success("Copiado", { duration: 1200 }));
  }

  const stale = checklistMismatch(joinAd(title, body), checklist);
  const titleLen = title.length;

  return (
    <section className="mt-4 space-y-2">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Anúncio de venda</div>

      <Button size="sm" className="h-8 w-full" disabled={blocked} onClick={generate}>
        <Megaphone className="h-4 w-4" /> Gerar Anúncio de Venda
      </Button>
      {missingGps && <p className="text-[11px] text-muted-foreground">Adicione as coordenadas GPS para gerar o anúncio</p>}
      {!missingGps && missingPrice && <p className="text-[11px] text-muted-foreground">Defina o preço alvo de venda</p>}
      {isPortalCounty(p.county_name) && (
        <p className="text-[11px] text-muted-foreground">
          Este lote não tem condado real cadastrado. Se quiser, adicione o condado editando o texto.
        </p>
      )}

      {(title || body) && (
        <>
          {stale && (
            <p className="rounded border border-border bg-muted/20 p-2 text-[11px] text-muted-foreground">
              O checklist mudou desde a geração. Gere de novo para atualizar o anúncio.
            </p>
          )}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="ad-title" className="text-[11px] text-muted-foreground">Título</Label>
              <span className="text-[10px] font-mono">
                <span className="text-muted-foreground">{titleLen}/150 Facebook</span>
                {" · "}
                <span className={titleLen > 70 ? "text-destructive" : "text-muted-foreground"}>{titleLen}/70 Craigslist</span>
              </span>
            </div>
            <Input
              id="ad-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => persist(title, body)}
              className="h-8 text-xs"
            />
            {titleLen > 70 && (
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={useShortTitle}>
                Usar título curto
              </Button>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ad-body" className="text-[11px] text-muted-foreground">Corpo</Label>
            <Textarea
              id="ad-body"
              value={body}
              rows={10}
              onChange={(e) => setBody(e.target.value)}
              onBlur={() => persist(title, body)}
              className="text-xs"
            />
          </div>
          <div className="flex gap-1.5">
            <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => copyText(title)}>
              <Copy className="h-3 w-3" /> Copiar título
            </Button>
            <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => copyText(body)}>
              <Copy className="h-3 w-3" /> Copiar corpo
            </Button>
            <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => copyText(joinAd(title, body))}>
              <Copy className="h-3 w-3" /> Copiar tudo
            </Button>
          </div>
          {p.status === "purchased" && (
            <Button
              size="sm"
              className="h-8 w-full"
              onClick={() => {
                if (window.confirm("Marcar este lote como Anunciado (listed_for_sale)?")) onStatus("listed_for_sale");
              }}
            >
              Marcar como Anunciado
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export function DueDiligenceSheet({
  property: p,
  open,
  onClose,
  onStatus,
  onReject,
}: {
  property: Property | null;
  open: boolean;
  onClose: () => void;
  onStatus: (s: PropertyStatus) => void;
  onReject: (preset: RejectionReason) => void;
}) {
  const update = useUpdateProperty();
  const checklist: DueDiligenceChecklist = resolveChecklist(p?.due_diligence_checklist, {
    total_cost: p?.total_cost ?? null,
    est_margin: p?.est_margin ?? null,
  });
  const verified = verifiedCount(checklist);
  const ready = isReadyToBuy(checklist);
  const failed = ITEMS.find((i) => checklist[i.key].state === "fail");

  function save(patch: PropertyPatch, revert?: () => void, okMsg?: string) {
    if (!p) return;
    update.mutate(
      { id: p.id, patch },
      {
        onSuccess: () => okMsg && toast.success(okMsg, { duration: 1500 }),
        onError: () => revert?.(),
      },
    );
  }

  function setItem(key: ChecklistKey, patch: Partial<DueDiligenceChecklist[ChecklistKey]>) {
    let item = { ...checklist[key], ...patch };
    if (key === "flood_zone" && item.state === "fail") item = { ...item, state: "alert" };
    save({ due_diligence_checklist: { ...checklist, [key]: item } });
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-4 sm:max-w-md">
        {p && (
          <TooltipProvider delayDuration={200}>
            <SheetHeader className="space-y-1 text-left">
              <SheetTitle className="text-base">{place(p)}<UnavailableBadge p={p} /></SheetTitle>
              <SheetDescription asChild>
                <button type="button" onClick={() => copyParcel(p.parcel_id)} className="text-left font-mono text-xs hover:text-primary" title="Copiar Parcel ID">
                  {p.parcel_id}
                </button>
              </SheetDescription>
            </SheetHeader>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-border p-2 text-xs">
              <div><div className="text-[10px] uppercase text-muted-foreground">Acres</div><span className="font-mono">{p.acreage ?? "—"}</span></div>
              <div><div className="text-[10px] uppercase text-muted-foreground">Preço OTC</div><Price p={p} /></div>
              <div><div className="text-[10px] uppercase text-muted-foreground">Margem est.</div><Margin p={p} /></div>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Status</span>
              <StatusSelect p={p} onChange={onStatus} />
            </div>

            {/* Sugestões (o usuário sempre confirma) */}
            {ready && !READY_OR_LATER.includes(p.status) && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/10 p-2 text-xs">
                <span>Todos os itens aprovados.</span>
                <Button size="sm" className="h-7" onClick={() => onStatus("ready_to_buy")}>Mover para Pronto p/ comprar</Button>
              </div>
            )}
            {failed && failed.reject && p.status !== "rejected" && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs">
                <span>Há item reprovado.</span>
                <Button size="sm" variant="destructive" className="h-7" onClick={() => failed.reject && onReject(failed.reject)}>Rejeitar este lote</Button>
              </div>
            )}

            <section className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted-foreground">
                <span>Checklist</span>
                <span className="font-mono normal-case text-foreground">{verified}/11 verificados</span>
              </div>
              <Progress value={(verified / 11) * 100} className="h-1.5" />
              {GROUPS.map((g) => (
                <div key={g.title} className="space-y-1">
                  <div className="pt-1 text-[11px] font-medium text-muted-foreground">{g.title}</div>
                  {g.items.map((i) => {
                    const item = checklist[i.key];
                    const v = item.state;
                    const auto = i.key === "budget_ok";
                    const link = i.key === "flood_zone" ? femaUrl(p) : i.key === "wetland" ? WETLANDS_URL : null;
                    return (
                      <div
                        key={i.key}
                        className={cn(
                          "space-y-1 rounded border px-2 py-1.5 text-xs",
                          v === "ok" && "border-primary/50 bg-primary/10",
                          v === "alert" && "border-status-dd/50 bg-status-dd/10",
                          v === "fail" && "border-destructive/50 bg-destructive/10",
                          v === "unchecked" && "border-border",
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <span className="flex-1">
                            {i.label}
                            {i.key === "comps" && (
                              <span className="ml-1 font-mono text-muted-foreground">
                                ({p.comps_low ?? "—"}–{p.comps_high ?? "—"})
                              </span>
                            )}
                            {link && (
                              <a href={link} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center text-primary hover:underline">
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </span>
                          {auto ? (
                            <span className="shrink-0 text-[10px] uppercase">{STATE_LABEL[v]}</span>
                          ) : (
                            <select
                              aria-label={i.label}
                              value={v}
                              onChange={(e) => setItem(i.key, { state: e.target.value as ChecklistState })}
                              className="h-6 shrink-0 rounded border border-border bg-background px-1 text-[11px]"
                            >
                              {STATES.filter((s) => !(i.key === "flood_zone" && s === "fail")).map((s) => (
                                <option key={s} value={s}>{STATE_LABEL[s]}</option>
                              ))}
                            </select>
                          )}
                        </div>
                        {!auto && (
                          <Input
                            key={`${p.id}-${i.key}-${item.note ?? ""}`}
                            defaultValue={item.note ?? ""}
                            placeholder="Nota (opcional)"
                            aria-label={`Nota: ${i.label}`}
                            className="h-6 text-[11px]"
                            onBlur={(e) => {
                              const note = e.target.value.trim() || null;
                              if (note !== item.note) setItem(i.key, { note });
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>

            <section className="mt-4 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Atalhos</div>
              <Shortcut href="https://msc.fema.gov/portal/home" label="Mapa FEMA de inundação" icon={Waves} hint="" />
              <Shortcut href={p.gis_url} label="Abrir GIS do condado" icon={MapIcon} hint="GIS não configurado para este condado" />
              <Shortcut href={p.satellite_url} label="Satélite / GPS" icon={Satellite} hint="Sem coordenadas" />
              {p.source_detail_url && <Shortcut href={p.source_detail_url} label="Ver lote na fonte" icon={ExternalLink} hint="" />}
              {(() => {
                const b = buyLink(p);
                return b.generic ? (
                  <Shortcut href={b.href} label="Comprar/Aplicar" icon={ShoppingCart} hint="" tip="Link genérico: Parcel ID copiado" onClick={() => copyParcel(p.parcel_id)} />
                ) : (
                  <Shortcut href={b.href} label="Comprar/Aplicar" icon={ShoppingCart} hint="Sem link de compra" />
                );
              })()}
            </section>

            <section className="mt-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Dados</div>
              <div className="grid grid-cols-2 gap-2">
                <Field id="dd-lat" label="Latitude" kind="number" value={p.latitude} validate={validators.latitude}
                  onSave={(v, r) => save({ latitude: v }, r, "Latitude salva")} />
                <Field id="dd-lng" label="Longitude" kind="number" value={p.longitude} validate={validators.longitude}
                  onSave={(v, r) => save({ longitude: v }, r, "Longitude salva")} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field id="dd-assessed" label="Valor de mercado avaliado ($)" kind="number" value={p.assessed_market_value}
                  onSave={(v, r) => save({ assessed_market_value: v }, r, "Valor avaliado salvo")} />
                <Field id="dd-taxes" label="Impostos devidos ($)" kind="number" value={p.taxes_owed}
                  onSave={(v, r) => save({ taxes_owed: v }, r, "Impostos salvos")} />
                <Field id="dd-estimated" label="Preço estimado ($)" kind="number" value={p.estimated_price}
                  onSave={(v, r) => save({ estimated_price: v }, r, "Preço estimado salvo")} />
                <Field id="dd-offer" label="Preço da oferta ($)" kind="number" value={p.offer_price}
                  onSave={(v, r) => save({ offer_price: v }, r, "Oferta salva")} />
                <Field id="dd-fees" label="Taxas estimadas ($)" kind="number" value={p.fees_estimate}
                  onSave={(v, r) => save({ fees_estimate: v }, r, "Taxas salvas")} />
                <Field id="dd-quiet-title" label="Reserva quiet title ($)" kind="number" value={p.quiet_title_reserve}
                  onSave={(v, r) => save({ quiet_title_reserve: v }, r, "Reserva salva")} />
                <Field id="dd-comps-low" label="Comparável mínimo ($)" kind="number" value={p.comps_low}
                  onSave={(v, r) => save({ comps_low: v }, r, "Comparável mínimo salvo")} />
                <Field id="dd-comps-high" label="Comparável máximo ($)" kind="number" value={p.comps_high}
                  onSave={(v, r) => save({ comps_high: v }, r, "Comparável máximo salvo")} />
              </div>
              <Field id="dd-target" label="Preço alvo de venda ($)" kind="number" value={p.target_sale_price} validate={validators.target_sale_price}
                onSave={(v, r) => save({ target_sale_price: v }, r, "Preço alvo salvo")} />
              <Field id="dd-county" label="Condado" kind="text" value={p.county}
                onSave={(v, r) => save({ county: v }, r, "Condado salvo")} />
              <Field id="dd-comps-notes" label="Notas dos comparáveis" kind="text" textarea value={p.comps_notes}
                onSave={(v, r) => save({ comps_notes: v }, r, "Notas dos comparáveis salvas")} />
              <Field id="dd-url" label="Link direto de compra" kind="text" placeholder="https://" value={p.direct_buy_url} validate={validators.direct_buy_url}
                onSave={(v, r) => save({ direct_buy_url: v }, r, "Link salvo")} />
              <Field id="dd-notes" label="Notas" kind="text" textarea value={p.notes}
                onSave={(v, r) => save({ notes: v }, r, "Notas salvas")} />
            </section>

            <AdSection p={p} checklist={checklist} onStatus={onStatus} />
          </TooltipProvider>
        )}
      </SheetContent>
    </Sheet>
  );
}

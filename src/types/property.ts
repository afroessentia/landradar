export type PropertyStatus =
  | "new_detected"
  | "due_diligence"
  | "ready_to_buy"
  | "purchased"
  | "listed_for_sale"
  | "sold"
  | "rejected";

export type UsState = "MS" | "FL" | "AZ" | "MI";

export type CountyPhase = "active" | "pending" | "phase2";

export type ChecklistState = "ok" | "alert" | "fail" | "unchecked";

export interface ChecklistItem {
  state: ChecklistState;
  note: string | null;
}

export const CHECKLIST_KEYS = [
  "road_access",
  "visual_check",
  "zoning",
  "flood_zone",
  "wetland",
  "title_chain",
  "surviving_liens",
  "hoa",
  "tax_status",
  "comps",
  "budget_ok",
] as const;

export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];

export type DueDiligenceChecklist = Record<ChecklistKey, ChecklistItem>;

export interface County {
  id: string;
  state: UsState;
  county_name: string;
  portal_buy_url: string | null;
  gis_url_template: string | null;
  apify_task_id: string | null;
  is_active: boolean;
  phase: CountyPhase;
}

/** Formato da view v_properties */
export interface Property {
  id: string;
  created_at: string | null;
  updated_at: string | null;
  county_state_id: string;
  parcel_id: string;
  legal_description: string | null;
  subdivision: string | null;
  acreage: number | null;
  otc_price: number | null;
  target_sale_price: number | null;
  assessed_market_value: number | null;
  taxes_owed: number | null;
  estimated_price: number | null;
  offer_price: number | null;
  fees_estimate: number;
  quiet_title_reserve: number;
  comps_low: number | null;
  comps_high: number | null;
  comps_notes: string | null;
  county: string | null;
  total_cost: number | null;
  latitude: number | null;
  longitude: number | null;
  direct_buy_url: string | null;
  source_detail_url: string | null;
  last_seen_at: string | null;
  last_synced_at: string | null;
  status: PropertyStatus;
  rejection_reason: string | null;
  due_diligence_checklist: DueDiligenceChecklist;
  marketing_copy_generated: string | null;
  favorite: boolean;
  notes: string | null;
  state: UsState | null;
  county_name: string | null;
  portal_buy_url: string | null;
  gis_url: string | null;
  satellite_url: string | null;
  est_margin: number | null;
}

export type PropertySortBy = "est_margin" | "total_cost" | "acreage" | "created_at";

export interface PropertyFilters {
  states: UsState[];
  /** ids de counties_states */
  counties: string[];
  minPrice: number;
  maxPrice: number;
  minAcreage: number;
  onlyWithGps: boolean;
  statuses: PropertyStatus[];
  onlyFavorites: boolean;
  /** inclui condados com phase=pending (phase2 nunca aparece) */
  showPending: boolean;
  /** busca em parcel_id e county_name */
  search: string;
  sortBy: PropertySortBy;
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export const ALL_STATUSES: PropertyStatus[] = [
  "new_detected",
  "due_diligence",
  "ready_to_buy",
  "purchased",
  "listed_for_sale",
  "sold",
  "rejected",
];

export const DEFAULT_FILTERS: PropertyFilters = {
  states: [],
  counties: [],
  minPrice: 0,
  maxPrice: 1000,
  minAcreage: 0,
  onlyWithGps: false,
  statuses: ALL_STATUSES.filter((s) => s !== "rejected" && s !== "sold"),
  onlyFavorites: false,
  showPending: false,
  search: "",
  sortBy: "est_margin",
  sortDir: "desc",
  page: 0,
  pageSize: 50,
};

export const EMPTY_CHECKLIST: DueDiligenceChecklist = Object.fromEntries(
  CHECKLIST_KEYS.map((k) => [k, { state: "unchecked", note: null }]),
) as DueDiligenceChecklist;

export type PropertyPatch = Partial<
  Pick<
    Property,
    | "due_diligence_checklist"
    | "status"
    | "rejection_reason"
    | "favorite"
    | "notes"
    | "target_sale_price"
    | "assessed_market_value"
    | "taxes_owed"
    | "estimated_price"
    | "offer_price"
    | "fees_estimate"
    | "quiet_title_reserve"
    | "comps_low"
    | "comps_high"
    | "comps_notes"
    | "county"
    | "latitude"
    | "longitude"
    | "direct_buy_url"
    | "marketing_copy_generated"
  >
>;

export interface NewProperty {
  county_state_id: string;
  parcel_id: string;
  legal_description?: string | null;
  subdivision?: string | null;
  acreage?: number | null;
  otc_price?: number | null;
  target_sale_price?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  direct_buy_url?: string | null;
  status?: PropertyStatus;
  notes?: string | null;
}

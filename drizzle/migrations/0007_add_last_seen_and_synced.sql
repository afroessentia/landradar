ALTER TABLE public.otc_properties ADD COLUMN IF NOT EXISTS last_seen_at timestamptz DEFAULT now();
UPDATE public.otc_properties SET last_seen_at = now() WHERE last_seen_at IS NULL;
ALTER TABLE public.counties_states ADD COLUMN IF NOT EXISTS last_synced_at timestamptz;
CREATE OR REPLACE VIEW public.v_properties WITH (security_invoker = true) AS
SELECT p.id, p.created_at, p.updated_at, p.county_state_id, p.parcel_id, p.legal_description, p.subdivision,
  p.acreage, p.otc_price, p.target_sale_price, p.latitude, p.longitude, p.direct_buy_url, p.status,
  p.rejection_reason, p.due_diligence_checklist, p.marketing_copy_generated, p.favorite, p.notes, p.raw_payload,
  c.state, c.county_name, c.portal_buy_url,
  CASE WHEN c.gis_url_template IS NOT NULL THEN replace(c.gis_url_template, '{PARCEL}'::text, p.parcel_id) ELSE NULL::text END AS gis_url,
  CASE WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN ((('https://www.google.com/maps/@'::text || p.latitude) || ','::text) || p.longitude) || ',18z/data=!3m1!1e3'::text ELSE NULL::text END AS satellite_url,
  CASE WHEN p.target_sale_price IS NULL THEN NULL::numeric ELSE p.target_sale_price - (COALESCE(p.offer_price, p.estimated_price, p.otc_price) + p.fees_estimate + p.quiet_title_reserve) END AS est_margin,
  p.source_detail_url, c.phase, p.assessed_market_value, p.taxes_owed, p.estimated_price, p.offer_price,
  p.fees_estimate, p.quiet_title_reserve, p.comps_low, p.comps_high, p.comps_notes, p.county,
  COALESCE(p.offer_price, p.estimated_price, p.otc_price) + p.fees_estimate + p.quiet_title_reserve AS total_cost,
  p.last_seen_at, c.last_synced_at
FROM public.otc_properties p JOIN public.counties_states c ON c.id = p.county_state_id;
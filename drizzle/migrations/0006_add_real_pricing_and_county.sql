ALTER TABLE public.otc_properties
  ADD COLUMN assessed_market_value numeric,
  ADD COLUMN taxes_owed numeric,
  ADD COLUMN estimated_price numeric,
  ADD COLUMN offer_price numeric,
  ADD COLUMN fees_estimate numeric NOT NULL DEFAULT 0,
  ADD COLUMN quiet_title_reserve numeric NOT NULL DEFAULT 0,
  ADD COLUMN comps_low numeric,
  ADD COLUMN comps_high numeric,
  ADD COLUMN comps_notes text,
  ADD COLUMN county text;

UPDATE public.otc_properties p
SET
  county = p.raw_payload->>'county',
  subdivision = NULL,
  assessed_market_value = (p.raw_payload->>'market_value')::numeric,
  taxes_owed = (p.raw_payload->>'taxes_due')::numeric,
  estimated_price = p.otc_price
FROM public.counties_states c
WHERE c.id = p.county_state_id
  AND c.state = 'MS'
  AND p.raw_payload->>'source' = 'ms_sos_tfsearch';

CREATE OR REPLACE VIEW public.v_properties
WITH (security_invoker = on) AS
SELECT
  p.id,
  p.created_at,
  p.updated_at,
  p.county_state_id,
  p.parcel_id,
  p.legal_description,
  p.subdivision,
  p.acreage,
  p.otc_price,
  p.target_sale_price,
  p.latitude,
  p.longitude,
  p.direct_buy_url,
  p.status,
  p.rejection_reason,
  p.due_diligence_checklist,
  p.marketing_copy_generated,
  p.favorite,
  p.notes,
  p.raw_payload,
  c.state,
  c.county_name,
  c.portal_buy_url,
  CASE
    WHEN c.gis_url_template IS NOT NULL THEN replace(c.gis_url_template, '{PARCEL}', p.parcel_id)
    ELSE NULL
  END AS gis_url,
  CASE
    WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL
    THEN 'https://www.google.com/maps/@' || p.latitude || ',' || p.longitude || ',18z/data=!3m1!1e3'
    ELSE NULL
  END AS satellite_url,
  CASE
    WHEN p.target_sale_price IS NULL THEN NULL
    ELSE p.target_sale_price - (coalesce(p.offer_price, p.estimated_price, p.otc_price) + p.fees_estimate + p.quiet_title_reserve)
  END AS est_margin,
  p.source_detail_url,
  c.phase,
  p.assessed_market_value,
  p.taxes_owed,
  p.estimated_price,
  p.offer_price,
  p.fees_estimate,
  p.quiet_title_reserve,
  p.comps_low,
  p.comps_high,
  p.comps_notes,
  p.county,
  coalesce(p.offer_price, p.estimated_price, p.otc_price) + p.fees_estimate + p.quiet_title_reserve AS total_cost
FROM public.otc_properties p
JOIN public.counties_states c ON c.id = p.county_state_id;
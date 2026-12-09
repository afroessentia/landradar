ALTER TABLE public.otc_properties ADD COLUMN IF NOT EXISTS source_detail_url text;
CREATE OR REPLACE VIEW public.v_properties WITH (security_invoker = on) AS
SELECT p.id, p.created_at, p.updated_at, p.county_state_id, p.parcel_id, p.legal_description, p.subdivision, p.acreage, p.otc_price, p.target_sale_price, p.latitude, p.longitude, p.direct_buy_url, p.status, p.rejection_reason, p.due_diligence_checklist, p.marketing_copy_generated, p.favorite, p.notes, p.raw_payload,
  c.state, c.county_name, c.portal_buy_url,
  case when c.gis_url_template is not null then replace(c.gis_url_template, '{PARCEL}', p.parcel_id) end as gis_url,
  case when p.latitude is not null and p.longitude is not null then 'https://www.google.com/maps/@' || p.latitude || ',' || p.longitude || ',18z/data=!3m1!1e3' end as satellite_url,
  (coalesce(p.target_sale_price,0) - coalesce(p.otc_price,0)) as est_margin,
  p.source_detail_url
FROM public.otc_properties p
JOIN public.counties_states c ON c.id = p.county_state_id;
GRANT SELECT ON public.v_properties TO authenticated;
GRANT ALL ON public.v_properties TO service_role;
UPDATE public.otc_properties SET source_detail_url = coalesce(raw_payload->>'details_url', direct_buy_url) WHERE source_detail_url IS NULL;
UPDATE public.otc_properties p SET direct_buy_url = NULL FROM public.counties_states c WHERE c.id = p.county_state_id AND p.direct_buy_url = c.portal_buy_url;
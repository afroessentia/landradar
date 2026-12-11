CREATE OR REPLACE FUNCTION pg_temp.dd_conv(v jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('state', CASE WHEN v = 'true'::jsonb THEN 'ok' WHEN v = 'false'::jsonb THEN 'fail' WHEN jsonb_typeof(v) = 'object' THEN coalesce(v->>'state','unchecked') ELSE 'unchecked' END, 'note', CASE WHEN jsonb_typeof(v) = 'object' THEN v->'note' ELSE 'null'::jsonb END)
$$;

UPDATE public.otc_properties SET due_diligence_checklist = jsonb_build_object(
  'road_access', pg_temp.dd_conv(due_diligence_checklist->'road_access'),
  'visual_check', pg_temp.dd_conv(due_diligence_checklist->'visual_check'),
  'zoning', pg_temp.dd_conv(due_diligence_checklist->'zoning'),
  'flood_zone', pg_temp.dd_conv(due_diligence_checklist->'flood_zone'),
  'wetland', pg_temp.dd_conv(due_diligence_checklist->'wetland'),
  'title_chain', pg_temp.dd_conv(due_diligence_checklist->'title_chain'),
  'surviving_liens', pg_temp.dd_conv(due_diligence_checklist->'surviving_liens'),
  'hoa', pg_temp.dd_conv(due_diligence_checklist->'hoa'),
  'tax_status', pg_temp.dd_conv(due_diligence_checklist->'tax_status'),
  'comps', pg_temp.dd_conv(due_diligence_checklist->'comps'),
  'budget_ok', pg_temp.dd_conv(due_diligence_checklist->'budget_ok')
);

ALTER TABLE public.otc_properties ALTER COLUMN due_diligence_checklist SET DEFAULT '{"road_access":{"state":"unchecked","note":null},"visual_check":{"state":"unchecked","note":null},"zoning":{"state":"unchecked","note":null},"flood_zone":{"state":"unchecked","note":null},"wetland":{"state":"unchecked","note":null},"title_chain":{"state":"unchecked","note":null},"surviving_liens":{"state":"unchecked","note":null},"hoa":{"state":"unchecked","note":null},"tax_status":{"state":"unchecked","note":null},"comps":{"state":"unchecked","note":null},"budget_ok":{"state":"unchecked","note":null}}'::jsonb;

UPDATE public.otc_properties SET rejection_reason = 'wetland' WHERE rejection_reason = 'wetland_fema';
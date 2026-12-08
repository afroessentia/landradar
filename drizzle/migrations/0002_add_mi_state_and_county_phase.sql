ALTER TYPE public.us_state ADD VALUE IF NOT EXISTS 'MI';
ALTER TABLE public.counties_states ADD COLUMN phase text NOT NULL DEFAULT 'pending';
ALTER TABLE public.counties_states ADD CONSTRAINT counties_states_phase_check CHECK (phase IN ('active','pending','phase2'));
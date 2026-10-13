ALTER TABLE public.advertisements
 ADD COLUMN IF NOT EXISTS target_city text,
 ADD COLUMN IF NOT EXISTS target_latitude double precision,
 ADD COLUMN IF NOT EXISTS target_longitude double precision,
 ADD COLUMN IF NOT EXISTS target_radius_km integer NOT NULL DEFAULT 50,
 ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
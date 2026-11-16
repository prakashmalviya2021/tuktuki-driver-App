CREATE TABLE public.broadcasts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 500), audience text NOT NULL DEFAULT 'both' CHECK (audience IN ('rider','driver','both')), is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.broadcasts TO authenticated;
GRANT ALL ON public.broadcasts TO service_role;
ALTER TABLE public.broadcasts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "broadcasts read" ON public.broadcasts FOR SELECT TO authenticated USING (is_active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "broadcasts admin" ON public.broadcasts FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.sync_auth_profile_edit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE edit jsonb; mobile text;
BEGIN
  edit := NEW.raw_user_meta_data -> 'profile_edit';
  IF edit IS NULL OR jsonb_typeof(edit) <> 'object' THEN RETURN NEW; END IF;
  mobile := split_part(NEW.email, '@', 1);
  IF NEW.email !~ '^[0-9]{10}@tuktuki[.]local$' OR mobile <> edit->>'phone' THEN RAISE EXCEPTION 'INVALID_PROFILE_MOBILE'; END IF;
  IF length(btrim(coalesce(edit->>'first_name',''))) NOT BETWEEN 1 AND 100 OR length(btrim(coalesce(edit->>'last_name',''))) > 100 OR coalesce(edit->>'emergency_phone','') !~ '^([0-9]{10})?$' THEN RAISE EXCEPTION 'INVALID_PROFILE_INPUT'; END IF;
  UPDATE public.profiles SET first_name=btrim(edit->>'first_name'), last_name=btrim(coalesce(edit->>'last_name','')), phone=mobile, emergency_phone=nullif(edit->>'emergency_phone',''), updated_at=now() WHERE id=NEW.id;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.sync_auth_profile_edit() FROM PUBLIC, anon, authenticated;
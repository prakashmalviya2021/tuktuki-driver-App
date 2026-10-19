CREATE OR REPLACE FUNCTION public.sync_auth_profile_edit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE edit jsonb; mobile text;
BEGIN
  edit := NEW.raw_user_meta_data -> 'profile_edit';
  IF edit IS NULL OR jsonb_typeof(edit) <> 'object' THEN RETURN NEW; END IF;
  mobile := split_part(NEW.email, '@', 1);
  IF NEW.email !~ '^[0-9]{10}@tuktuki[.]local$' OR mobile <> edit->>'phone' THEN RAISE EXCEPTION 'INVALID_PROFILE_MOBILE'; END IF;
  IF length(btrim(coalesce(edit->>'first_name',''))) NOT BETWEEN 1 AND 100 OR length(btrim(coalesce(edit->>'last_name',''))) NOT BETWEEN 1 AND 100 OR coalesce(edit->>'emergency_phone','') !~ '^([0-9]{10})?$' THEN RAISE EXCEPTION 'INVALID_PROFILE_INPUT'; END IF;
  UPDATE public.profiles SET first_name=btrim(edit->>'first_name'), last_name=btrim(edit->>'last_name'), phone=mobile, emergency_phone=nullif(edit->>'emergency_phone',''), updated_at=now() WHERE id=NEW.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.sync_auth_profile_edit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sync_auth_profile_edit AFTER UPDATE OF email, raw_user_meta_data ON auth.users FOR EACH ROW WHEN (NEW.raw_user_meta_data -> 'profile_edit' IS NOT NULL AND (NEW.raw_user_meta_data -> 'profile_edit' IS DISTINCT FROM OLD.raw_user_meta_data -> 'profile_edit' OR NEW.email IS DISTINCT FROM OLD.email)) EXECUTE FUNCTION public.sync_auth_profile_edit();
CREATE OR REPLACE FUNCTION public.guard_profile_phone_login() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.phone IS DISTINCT FROM OLD.phone AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id=NEW.id AND email=NEW.phone||'@tuktuki.local') THEN RAISE EXCEPTION 'USE_PROFILE_EDIT_FOR_MOBILE'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_profile_phone_login() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_profile_phone_login BEFORE UPDATE OF phone ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_phone_login();
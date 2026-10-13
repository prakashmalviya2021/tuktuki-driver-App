ALTER FUNCTION public.submit_driver_onboarding(jsonb) RENAME TO submit_driver_onboarding_internal;
REVOKE ALL ON FUNCTION public.submit_driver_onboarding_internal(jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.submit_driver_onboarding_internal(jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.submit_driver_onboarding(payload jsonb, driver_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF driver_user_id IS NULL OR NOT public.has_role(driver_user_id,'driver') THEN RAISE EXCEPTION 'Driver account required'; END IF;
 PERFORM set_config('request.jwt.claim.sub',driver_user_id::text,true);
 PERFORM public.submit_driver_onboarding_internal(payload);
END $$;
REVOKE ALL ON FUNCTION public.submit_driver_onboarding(jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_driver_onboarding(jsonb,uuid) TO service_role;
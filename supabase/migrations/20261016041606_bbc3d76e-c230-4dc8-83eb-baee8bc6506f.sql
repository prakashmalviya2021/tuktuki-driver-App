CREATE OR REPLACE FUNCTION public.become_driver() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  INSERT INTO public.user_roles(user_id,role) SELECT auth.uid(),'driver' WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='driver');
  INSERT INTO public.driver_profiles(user_id) SELECT auth.uid() WHERE NOT EXISTS (SELECT 1 FROM public.driver_profiles WHERE user_id=auth.uid());
END $$;
CREATE OR REPLACE FUNCTION public.update_my_location(_lat double precision,_lng double precision) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  UPDATE public.driver_profiles SET latitude=_lat, longitude=_lng WHERE user_id=auth.uid();
$$;
CREATE OR REPLACE FUNCTION public.trip_driver_location(_trip_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object('lat',d.latitude,'lng',d.longitude) FROM public.trips t JOIN public.driver_profiles d ON d.user_id=t.driver_id
  WHERE t.id=_trip_id AND t.rider_id=auth.uid() AND t.status IN ('accepted','in_progress');
$$;
REVOKE EXECUTE ON FUNCTION public.become_driver(), public.update_my_location(double precision,double precision), public.trip_driver_location(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.become_driver(), public.update_my_location(double precision,double precision), public.trip_driver_location(uuid) TO authenticated;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.trips; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
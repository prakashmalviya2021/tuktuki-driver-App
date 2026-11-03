ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS cancel_reason text, ADD COLUMN IF NOT EXISTS cancelled_by text;

CREATE OR REPLACE FUNCTION public.cancel_trip_with_reason(_trip_id uuid, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips; r text := left(coalesce(nullif(trim(_reason),''),'Other'),200);
BEGIN SELECT * INTO t FROM trips WHERE id=_trip_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'cannot cancel'; END IF;
IF t.rider_id=auth.uid() AND t.status IN ('requested','accepted') THEN
  UPDATE trips SET status='cancelled', cancel_reason=r, cancelled_by='rider', updated_at=now() WHERE id=_trip_id;
ELSIF t.driver_id=auth.uid() AND t.status='accepted' THEN
  INSERT INTO trip_passes(trip_id,driver_id) VALUES (_trip_id,auth.uid()) ON CONFLICT DO NOTHING;
  UPDATE trips SET status='requested', driver_id=NULL, cancel_reason=r, cancelled_by='driver', updated_at=now() WHERE id=_trip_id;
ELSE RAISE EXCEPTION 'cannot cancel'; END IF; END $$;
REVOKE EXECUTE ON FUNCTION public.cancel_trip_with_reason(uuid,text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cancel_trip_with_reason(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.trip_party(_trip_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips; r jsonb; d jsonb;
BEGIN SELECT * INTO t FROM trips WHERE id=_trip_id AND (rider_id=auth.uid() OR driver_id=auth.uid());
IF NOT FOUND THEN RETURN NULL; END IF;
SELECT jsonb_build_object('name',trim(first_name||' '||last_name),'phone',phone) INTO r FROM profiles WHERE id=t.rider_id;
SELECT jsonb_build_object('name',trim(p.first_name||' '||p.last_name),'phone',p.phone,'vehicle',dp.vehicle_number,'model',concat_ws(' ',dp.vehicle_make,dp.vehicle_model),'photo',p.photo_path,
 'upi',(SELECT upi_id FROM driver_upi WHERE user_id=t.driver_id),
 'rating',(SELECT round(avg(stars),1) FROM trip_ratings WHERE driver_id=t.driver_id),'ratings',(SELECT count(*) FROM trip_ratings WHERE driver_id=t.driver_id))
 INTO d FROM profiles p LEFT JOIN driver_profiles dp ON dp.user_id=p.id WHERE p.id=t.driver_id;
RETURN jsonb_build_object('rider',r,'driver',d,'rider_has_dob',(SELECT dob IS NOT NULL FROM profiles WHERE id=t.rider_id)); END $$;

CREATE TABLE IF NOT EXISTS public.driver_upi (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, upi_id text NOT NULL CHECK (upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,32}$'), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.driver_upi TO authenticated;
GRANT ALL ON public.driver_upi TO service_role;
ALTER TABLE public.driver_upi ENABLE ROW LEVEL SECURITY;
CREATE POLICY "upi read" ON public.driver_upi FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "upi insert" ON public.driver_upi FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid());
CREATE POLICY "upi update" ON public.driver_upi FOR UPDATE TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());
CREATE TRIGGER driver_upi_touch BEFORE UPDATE ON public.driver_upi FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "rider reads trip driver photo" ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id='profile-photos' AND EXISTS (SELECT 1 FROM public.trips tr WHERE tr.rider_id=auth.uid() AND tr.driver_id::text=(storage.foldername(name))[1] AND tr.status IN ('accepted','in_progress','completed')));
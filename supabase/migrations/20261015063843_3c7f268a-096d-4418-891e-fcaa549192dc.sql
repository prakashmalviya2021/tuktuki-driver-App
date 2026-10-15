CREATE TABLE public.trip_passes(trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE, driver_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(trip_id,driver_id));
GRANT SELECT ON public.trip_passes TO authenticated; GRANT ALL ON public.trip_passes TO service_role;
ALTER TABLE public.trip_passes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own passes" ON public.trip_passes FOR SELECT TO authenticated USING (driver_id=auth.uid());

CREATE TABLE public.trip_ratings(trip_id uuid PRIMARY KEY REFERENCES public.trips(id) ON DELETE CASCADE, rider_id uuid NOT NULL, driver_id uuid NOT NULL, stars int NOT NULL, comment text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.trip_ratings TO authenticated; GRANT ALL ON public.trip_ratings TO service_role;
ALTER TABLE public.trip_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rating read" ON public.trip_ratings FOR SELECT TO authenticated USING (rider_id=auth.uid() OR driver_id=auth.uid() OR has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.pass_trip(_trip_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT has_role(auth.uid(),'driver') THEN RAISE EXCEPTION 'not a driver'; END IF;
INSERT INTO trip_passes(trip_id,driver_id) VALUES(_trip_id,auth.uid()) ON CONFLICT DO NOTHING; END $$;

CREATE OR REPLACE FUNCTION public.accept_trip(_trip_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT has_role(auth.uid(),'driver') THEN RAISE EXCEPTION 'not a driver'; END IF;
IF NOT EXISTS(SELECT 1 FROM driver_profiles WHERE user_id=auth.uid() AND duty_status='online' AND is_verified AND NOT is_locked) THEN RAISE EXCEPTION 'go online first'; END IF;
IF EXISTS(SELECT 1 FROM trips WHERE driver_id=auth.uid() AND status IN ('accepted','in_progress')) THEN RAISE EXCEPTION 'finish current ride first'; END IF;
UPDATE trips SET driver_id=auth.uid(), status='accepted', updated_at=now() WHERE id=_trip_id AND status='requested' AND driver_id IS NULL;
IF NOT FOUND THEN RAISE EXCEPTION 'ride already taken'; END IF; END $$;

CREATE OR REPLACE FUNCTION public.start_trip(_trip_id uuid, _code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips; d date; expected text;
BEGIN SELECT * INTO t FROM trips WHERE id=_trip_id AND driver_id=auth.uid() AND status='accepted';
IF NOT FOUND THEN RAISE EXCEPTION 'ride not found'; END IF;
SELECT dob INTO d FROM profiles WHERE id=t.rider_id;
expected := CASE WHEN d IS NULL THEN t.otp ELSE to_char(d,'DDMM') END;
IF trim(_code)<>expected THEN RAISE EXCEPTION 'wrong code'; END IF;
UPDATE trips SET status='in_progress', updated_at=now() WHERE id=_trip_id; END $$;

CREATE OR REPLACE FUNCTION public.complete_cash_trip(_trip_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE trips SET status='completed', payment_status=CASE WHEN payment_mode='cash' THEN 'paid' ELSE payment_status END, updated_at=now() WHERE id=_trip_id AND driver_id=auth.uid() AND status='in_progress';
IF NOT FOUND THEN RAISE EXCEPTION 'ride not in progress'; END IF; END $$;

CREATE OR REPLACE FUNCTION public.cancel_my_trip(_trip_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE trips SET status='cancelled', updated_at=now() WHERE id=_trip_id AND rider_id=auth.uid() AND status IN ('requested','accepted');
IF NOT FOUND THEN RAISE EXCEPTION 'cannot cancel'; END IF; END $$;

CREATE OR REPLACE FUNCTION public.rate_trip(_trip_id uuid, _stars int, _comment text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips;
BEGIN IF _stars<1 OR _stars>5 THEN RAISE EXCEPTION 'stars 1-5'; END IF;
SELECT * INTO t FROM trips WHERE id=_trip_id AND rider_id=auth.uid() AND status='completed';
IF NOT FOUND THEN RAISE EXCEPTION 'ride not completed'; END IF;
INSERT INTO trip_ratings(trip_id,rider_id,driver_id,stars,comment) VALUES(_trip_id,auth.uid(),t.driver_id,_stars,left(_comment,300)) ON CONFLICT (trip_id) DO NOTHING; END $$;

CREATE OR REPLACE FUNCTION public.trip_party(_trip_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips; r jsonb; d jsonb;
BEGIN SELECT * INTO t FROM trips WHERE id=_trip_id AND (rider_id=auth.uid() OR driver_id=auth.uid());
IF NOT FOUND THEN RETURN NULL; END IF;
SELECT jsonb_build_object('name',trim(first_name||' '||last_name),'phone',phone) INTO r FROM profiles WHERE id=t.rider_id;
SELECT jsonb_build_object('name',trim(p.first_name||' '||p.last_name),'phone',p.phone,'vehicle',dp.vehicle_number,'model',concat_ws(' ',dp.vehicle_make,dp.vehicle_model),
 'rating',(SELECT round(avg(stars),1) FROM trip_ratings WHERE driver_id=t.driver_id),'ratings',(SELECT count(*) FROM trip_ratings WHERE driver_id=t.driver_id))
 INTO d FROM profiles p LEFT JOIN driver_profiles dp ON dp.user_id=p.id WHERE p.id=t.driver_id;
RETURN jsonb_build_object('rider',r,'driver',d,'rider_has_dob',(SELECT dob IS NOT NULL FROM profiles WHERE id=t.rider_id)); END $$;

CREATE OR REPLACE FUNCTION public.my_driver_rating() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT jsonb_build_object('avg',round(avg(stars),1),'count',count(*)) FROM trip_ratings WHERE driver_id=auth.uid() $$;

REVOKE EXECUTE ON FUNCTION public.pass_trip(uuid),public.accept_trip(uuid),public.start_trip(uuid,text),public.complete_cash_trip(uuid),public.cancel_my_trip(uuid),public.rate_trip(uuid,int,text),public.trip_party(uuid),public.my_driver_rating() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.pass_trip(uuid),public.accept_trip(uuid),public.start_trip(uuid,text),public.complete_cash_trip(uuid),public.cancel_my_trip(uuid),public.rate_trip(uuid,int,text),public.trip_party(uuid),public.my_driver_rating() TO authenticated;
UPDATE public.fare_settings SET label=CASE category WHEN 'bike' THEN 'Bike / E-bike' WHEN 'auto' THEN 'E-rickshaw / Rickshaw' WHEN 'car' THEN 'Taxi' WHEN 'loading' THEN 'Loading Vehicle' ELSE label END;
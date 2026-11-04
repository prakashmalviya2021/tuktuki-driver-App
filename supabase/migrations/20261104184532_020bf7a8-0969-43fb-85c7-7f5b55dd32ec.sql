ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS headline text, ADD COLUMN IF NOT EXISTS details text;

CREATE OR REPLACE FUNCTION public.my_dispatch_trips()
RETURNS SETOF public.trips LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT dp.user_id, dp.vehicle_category FROM driver_profiles dp WHERE dp.user_id = auth.uid() AND has_role(auth.uid(),'driver')),
  open AS (SELECT t.* FROM trips t, me WHERE t.status='requested' AND t.vehicle_category=me.vehicle_category AND t.created_at > now() - interval '30 minutes'
           AND NOT EXISTS (SELECT 1 FROM trip_passes p WHERE p.trip_id=t.id AND p.driver_id=auth.uid())),
  ranked AS (
    SELECT o.id AS trip_id, d.user_id,
      row_number() OVER (PARTITION BY o.id ORDER BY (power(d.latitude-o.pickup_lat,2)+power((d.longitude-o.pickup_lng)*cos(radians(o.pickup_lat)),2)) NULLS LAST) - 1 AS rnk
    FROM open o JOIN driver_profiles d ON d.vehicle_category=o.vehicle_category AND d.duty_status='online' AND d.latitude IS NOT NULL
      AND NOT d.is_locked AND NOT EXISTS (SELECT 1 FROM trip_passes p WHERE p.trip_id=o.id AND p.driver_id=d.user_id)
      AND NOT EXISTS (SELECT 1 FROM trips b WHERE b.driver_id=d.user_id AND b.status IN ('accepted','in_progress'))
  ),
  cnt AS (SELECT trip_id, count(*) n FROM ranked GROUP BY trip_id)
  SELECT o.* FROM open o LEFT JOIN cnt c ON c.trip_id=o.id
  WHERE o.pickup_lat IS NULL OR COALESCE(c.n,0)=0
     OR floor(extract(epoch FROM now()-o.created_at)/120) >= c.n
     OR EXISTS (SELECT 1 FROM ranked r WHERE r.trip_id=o.id AND r.user_id=auth.uid() AND r.rnk = floor(extract(epoch FROM now()-o.created_at)/120))
  ORDER BY o.created_at DESC LIMIT 20;
$$;
REVOKE ALL ON FUNCTION public.my_dispatch_trips() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_dispatch_trips() TO authenticated;
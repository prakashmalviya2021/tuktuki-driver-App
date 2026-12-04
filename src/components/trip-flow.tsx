/* eslint-disable @typescript-eslint/no-explicit-any */
import { CancelWithReason, DriverPhoto, UpiQr } from '@/components/trip-extras';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Flag, Star, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { startRideAlert, stopRideAlert, unlockAlertSound } from '@/lib/ride-alert';
import { roadRoute, type LatLng, type RoadRoute } from '@/lib/geo';
const RideMap = lazy(() => import('@/components/ride-map'));

export function useTripRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase.channel('trips-live').on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, () => {
      for (const k of ['my-trips', 'driver-active', 'open-trips', 'trip-history']) void qc.invalidateQueries({ queryKey: [k] });
    }).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);
}

function distMeters(a: LatLng, b: LatLng): number {
  const R = 6371e3;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const lat1 = a[0] * rad;
  const lat2 = b[0] * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function calcBearing(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
  const x = Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function TripMap(props: {
  pickup: LatLng | null;
  drop: LatLng | null;
  route?: LatLng[] | null | undefined;
  me?: LatLng | null | undefined;
  driver?: LatLng | null | undefined;
  navigationMode?: boolean;
  heading?: number | null;
  speedKmh?: number | null;
  vehicleCategory?: string;
  targetAddress?: string;
  remainingKm?: number | null;
  etaMinutes?: number | null;
  onLaunchGoogleMaps?: () => void;
}) {
  return (
    <Suspense fallback={<div className="ride-map" />}>
      <RideMap {...props} />
    </Suspense>
  );
}

const pt = (a: number | null, b: number | null): LatLng | null => (a != null && b != null ? [a, b] : null);

type Party = {
  rider?: { name: string; phone: string } | null;
  driver?: { name: string; phone: string; vehicle?: string; model?: string; rating?: number | null; ratings?: number; photo?: string | null; upi?: string | null } | null;
  rider_has_dob?: boolean;
};

const errText = (m: string, t: (e: string, h: string) => string) =>
  m.includes('wrong code') ? t('Wrong confirmation code.', 'गलत कन्फर्मेशन कोड।')
  : m.includes('already taken') ? t('Another driver took this ride.', 'यह सवारी किसी और ड्राइवर ने ले ली।')
  : m.includes('go online') ? t('Go online (verified) to accept rides.', 'सवारी लेने के लिए ऑनलाइन (सत्यापित) हों।')
  : m.includes('finish current') ? t('Finish your current ride first.', 'पहले मौजूदा सवारी पूरी करें।')
  : m;

function useParty(id: string) {
  return useQuery({
    queryKey: ['party', id],
    queryFn: async () => {
      const { data } = await supabase.rpc('trip_party' as never, { _trip_id: id } as never);
      return (data ?? {}) as Party;
    },
  });
}

function Route({ p, d }: { p: string; d: string }) {
  return (
    <div className="trip-route">
      <p><MapPin size={14} /> {p}</p>
      <p><Flag size={14} /> {d}</p>
    </div>
  );
}

type Trip = {
  id: string;
  created_at?: string;
  pickup_address: string;
  drop_address: string;
  fare: number;
  distance_km: number;
  vehicle_category: string;
  payment_mode: string;
  status: string;
  otp: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  drop_lat: number | null;
  drop_lng: number | null;
};

export function DriverRequests() {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  const active = useQuery({
    queryKey: ['driver-active'],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from('trips').select('*').eq('driver_id', u.user!.id).in('status', ['accepted', 'in_progress']).maybeSingle();
      return data as Trip | null;
    },
    refetchInterval: 8000,
  });

  const reqs = useQuery({
    queryKey: ['open-trips'],
    enabled: !active.data,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_dispatch_trips' as never);
      if (error) throw error;
      return (data ?? []) as unknown as Trip[];
    },
    refetchInterval: 8000,
  });

  async function act(fn: string, id: string) {
    setErr('');
    setBusy(id + fn);
    const { error } = await supabase.rpc(fn as never, { _trip_id: id } as never);
    setBusy('');
    if (error) setErr(errText(error.message, t));
    void qc.invalidateQueries({ queryKey: ['open-trips'] });
    void qc.invalidateQueries({ queryKey: ['driver-active'] });
  }

  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const unlock = () => unlockAlertSound();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      stopRideAlert();
    };
  }, []);

    const live = reqs.data ?? [];
  useEffect(() => {
    const fresh = live.filter(r => !seen.has(r.id));
    if (fresh.length) {
      const top = fresh[0];
      startRideAlert(30, {
        id: top.id,
        fare: top.fare,
        pickup: top.pickup_address,
        drop: top.drop_address,
        category: top.vehicle_category,
      });
      setSeen(s => new Set([...s, ...fresh.map(r => r.id)]));
    }
    if (!live.length) stopRideAlert();
  }, [live.map(r => r.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps


  if (active.data) return <DriverActive trip={active.data} />;

  return (
    <>
      <h2>{t('Ride requests', 'सवारी अनुरोध')}</h2>
      {err && <div role="alert" className="form-error">{err}</div>}
      {live.length ? (
        live.map(r => {
          const left = r.created_at ? 120 - (Math.floor((now - new Date(r.created_at).getTime()) / 1000) % 120) : null;
          return (
            <div key={r.id} className="trip-card">
              <div className="trip-head">
                <strong>{r.vehicle_category}</strong>
                {left !== null && (
                  <span className="form-note">⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
                )}
                <b>₹{r.fare}</b>
              </div>
              <Route p={r.pickup_address} d={r.drop_address} />
              <p className="muted">{Number(r.distance_km).toFixed(1)} km · {r.payment_mode === 'cash' ? t('Cash', 'नकद') : t('Online', 'ऑनलाइन')}</p>
              <div className="trip-actions">
                <Button variant="outline" disabled={!!busy} onClick={() => { stopRideAlert(); void act('pass_trip', r.id); }}>
                  {t('Reject', 'छोड़ें')}
                </Button>
                <Button disabled={!!busy} onClick={() => { stopRideAlert(); void act('accept_trip', r.id); }}>
                  {busy === r.id + 'accept_trip' && <Loader2 className="animate-spin" />}
                  {t('Accept', 'स्वीकार करें')}
                </Button>
              </div>
            </div>
          );
        })
      ) : (
        <p className="muted">{t('No requests right now.', 'अभी कोई अनुरोध नहीं।')}</p>
      )}
    </>
  );
}

function DriverActive({ trip }: { trip: Trip }) {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const party = useParty(trip.id);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function run(fn: string, args: object) {
    setErr('');
    setBusy(true);
    const { error } = await supabase.rpc(fn as never, { _trip_id: trip.id, ...args } as never);
    setBusy(false);
    if (error) setErr(errText(error.message, t));
    else {
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ['driver-active'] });
    }
  }

  const r = party.data?.rider;
  const [me, setMe] = useState<LatLng | null>(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [heading, setHeading] = useState<number | null>(null);

  const prevPos = useRef<LatLng | null>(null);
  const lastSyncTime = useRef(0);
  const lastRouteTime = useRef(0);
  const lastRouteOrigin = useRef<LatLng | null>(null);
  const [routeData, setRouteData] = useState<RoadRoute | null>(null);

  const pick = pt(trip.pickup_lat, trip.pickup_lng);
  const drop = pt(trip.drop_lat, trip.drop_lng);
  const target = trip.status === 'accepted' ? pick : drop;
  const targetAddress = trip.status === 'accepted' ? trip.pickup_address : trip.drop_address;

  // लाइव GPS ट्रैकिंग (Speedometer + Heading + Throttled DB Sync)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      pos => {
        const coords = pos.coords;
        const current: LatLng = [coords.latitude, coords.longitude];
        setMe(current);

        // स्पीड (km/h)
        const spd = coords.speed != null && coords.speed > 0 ? Math.round(coords.speed * 3.6) : 0;
        setSpeedKmh(spd);

        // दिशा (Heading / Bearing)
        if (coords.heading != null && !isNaN(coords.heading)) {
          setHeading(coords.heading);
        } else if (prevPos.current) {
          const d = distMeters(prevPos.current, current);
          if (d >= 4) {
            setHeading(calcBearing(prevPos.current, current));
          }
        }
        prevPos.current = current;

        // डेटाबेस लोकेशन अपडेट (हर 10 सेकंड में एक बार)
        const now = Date.now();
        if (now - lastSyncTime.current >= 10000) {
          lastSyncTime.current = now;
          void supabase.rpc('update_my_location' as never, { _lat: current[0], _lng: current[1] } as never);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // लागत सुरक्षा (Zero Extra API Cost): 50 मीटर भटकाव + 45 सेकंड कूलडाउन
  useEffect(() => {
    if (!target) return;
    const origin = me || (trip.status === 'accepted' ? pick : drop);
    if (!origin) return;

    const now = Date.now();
    const shouldFetch =
      !routeData ||
      (now - lastRouteTime.current >= 45000 &&
        (!lastRouteOrigin.current || distMeters(origin, lastRouteOrigin.current) >= 50));

    if (shouldFetch) {
      lastRouteTime.current = now;
      lastRouteOrigin.current = origin;
      void roadRoute(origin, target).then(r => {
        if (r) setRouteData(r);
      });
    }
  }, [me, target, routeData, trip.status, pick, drop]);

  // लाइव घटती दूरी व समय की गणना
  const remainingKm = me && target ? distMeters(me, target) / 1000 : routeData?.km ?? 0;
  const etaMinutes = Math.max(1, Math.round(remainingKm / (Math.max(20, speedKmh) / 60)));

  // 1-क्लिक गूगल मैप्स लॉन्च बटन
  const launchGoogleMaps = () => {
    if (!target) return;
    const [lat, lng] = target;
    const isAndroid = /android/i.test(navigator.userAgent);
    if (isAndroid) {
      window.location.href = `google.navigation:q=${lat},${lng}&mode=d`;
      setTimeout(() => {
        window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`, '_blank');
      }, 600);
    } else {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`, '_blank');
    }
  };

  return (
    <div className="trip-card active">
      <div className="trip-head">
        <strong>{trip.status === 'accepted' ? t('Go to pickup', 'पिकअप पर जाएँ') : t('Ride in progress', 'सवारी जारी है')}</strong>
        <b>₹{trip.fare}</b>
      </div>

      <Route p={trip.pickup_address} d={trip.drop_address} />

      {/* 3D नेविगेशन मैप */}
      <TripMap
        pickup={pick}
        drop={drop}
        route={routeData?.line}
        driver={me}
        navigationMode={true}
        heading={heading}
        speedKmh={speedKmh}
        vehicleCategory={trip.vehicle_category}
        targetAddress={targetAddress}
        remainingKm={remainingKm}
        etaMinutes={etaMinutes}
        onLaunchGoogleMaps={launchGoogleMaps}
      />

      {r && (
        <p style={{ marginTop: 8 }}>
          <strong>{r.name || t('Rider', 'सवारी')}</strong> · <a href={`tel:${r.phone}`}><Phone size={14} /> {r.phone}</a>
        </p>
      )}

      {err && <div role="alert" className="form-error">{err}</div>}

      {trip.status === 'accepted' ? (
        <>
          <label className="field" style={{ marginTop: 8 }}>
            <span>{t("Rider's confirmation code (birth day+month, e.g. 1411)", 'सवारी का कन्फर्मेशन कोड (जन्म दिन+महीना, जैसे 1411)')}</span>
            <input
              inputMode="numeric"
              maxLength={4}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <Button className="w-full" disabled={code.length !== 4 || busy} onClick={() => run('start_trip', { _code: code })}>
            {t('Start Ride', 'सवारी शुरू करें')}
          </Button>
        </>
      ) : confirm ? (
        <div className="cash-box" style={{ marginTop: 8 }}>
          <p>{t('Collect cash from rider', 'सवारी से नकद लें')}: <b>₹{trip.fare}</b></p>
          <Button className="w-full" disabled={busy} onClick={() => run('complete_cash_trip', {})}>
            {t('Cash Collected', 'नकद प्राप्त हुआ')}
          </Button>
        </div>
      ) : (
        <Button className="w-full" style={{ marginTop: 8 }} onClick={() => setConfirm(true)}>
          {t('Complete Ride', 'यात्रा समाप्त करें')}
        </Button>
      )}

      {trip.status === 'accepted' && (
        <CancelWithReason tripId={trip.id} who="driver" onDone={() => void qc.invalidateQueries({ queryKey: ['driver-active'] })} />
      )}
    </div>
  );
}

export function useRiderTrip() {
  return useQuery({
    queryKey: ['my-trips'],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from('trips').select('*').eq('rider_id', u.user!.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!data) return null;
      if (data.status === 'completed') {
        const { data: rt } = await supabase.from('trip_ratings' as never).select('trip_id').eq('trip_id', data.id).maybeSingle();
        if (rt || sessionStorage.getItem('skip-rate-' + data.id)) return null;
      } else if (!['requested', 'accepted', 'in_progress'].includes(data.status)) return null;
      return data as Trip;
    },
    refetchInterval: 10000,
  });
}

export function RiderActiveTrip() {
  const qc = useQueryClient();
  const trip = useRiderTrip();
  const tr = trip.data;
  if (!tr) return null;
  return <RiderCard trip={tr} refresh={() => void qc.invalidateQueries({ queryKey: ['my-trips'] })} />;
}

function RiderCard({ trip, refresh }: { trip: Trip; refresh: () => void }) {
  const { t } = useLanguage();
  const party = useParty(trip.id);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const d = party.data?.driver;
  const pick = pt(trip.pickup_lat, trip.pickup_lng);
  const drop = pt(trip.drop_lat, trip.drop_lng);

  const loc = useQuery({
    queryKey: ['driver-loc', trip.id],
    enabled: trip.status === 'accepted' || trip.status === 'in_progress',
    refetchInterval: 12000,
    queryFn: async () => {
      const { data } = await supabase.rpc('trip_driver_location' as never, { _trip_id: trip.id } as never);
      const j = data as { lat: number | null; lng: number | null } | null;
      return j ? pt(j.lat, j.lng) : null;
    },
  });

  const [routeData, setRouteData] = useState<RoadRoute | null>(null);
  useEffect(() => {
    const origin = trip.status === 'accepted' ? loc.data ?? null : trip.status === 'in_progress' ? pick : null;
    const dest = trip.status === 'accepted' ? pick : drop;
    if (origin && dest) {
      void roadRoute(origin, dest).then(r => { if (r) setRouteData(r); });
    }
  }, [trip.status, loc.data, pick, drop]);

  useEffect(() => {
    if (trip.status === 'accepted') party.refetch();
  }, [trip.status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function rate() {
    setBusy(true);
    await supabase.rpc('rate_trip' as never, { _trip_id: trip.id, _stars: stars, _comment: comment } as never);
    setBusy(false);
    refresh();
  }

  if (trip.status === 'completed') {
    return (
      <div className="trip-card active">
        <h2>{t('Ride complete — thank you!', 'यात्रा समाप्त - धन्यवाद!')}</h2>
        <p>₹{trip.fare} {t('paid in cash', 'नकद भुगतान')}</p>
        {d && <p className="muted">{t('Rate', 'रेटिंग दें')} {d.name}</p>}
        <div className="stars" role="radiogroup" aria-label={t('Rating', 'रेटिंग')}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" aria-label={`${n}`} onClick={() => setStars(n)}>
              <Star size={34} className={n <= stars ? 'star-on' : 'star-off'} />
            </button>
          ))}
        </div>
        <input
          className="search-input"
          placeholder={t('Comment (optional)', 'टिप्पणी (वैकल्पिक)')}
          value={comment}
          onChange={e => setComment(e.target.value)}
        />
        <div className="trip-actions">
          <Button variant="outline" onClick={() => { sessionStorage.setItem('skip-rate-' + trip.id, '1'); refresh(); }}>
            {t('Skip', 'छोड़ें')}
          </Button>
          <Button disabled={!stars || busy} onClick={rate}>
            {t('Submit Rating', 'रेटिंग दें')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="trip-card active">
      <div className="trip-head">
        <strong>{trip.status === 'requested' ? t('Finding a driver…', 'ड्राइवर ढूँढ रहे हैं…') : trip.status === 'accepted' ? t('Driver is coming', 'ड्राइवर आ रहा है') : t('Ride in progress', 'सवारी जारी है')}</strong>
        <b>₹{trip.fare}</b>
      </div>
      {trip.status === 'requested' && <div className="finding"><Loader2 className="animate-spin" /> {t('Looking for the nearest driver…', 'आपके सबसे पास के ड्राइवर को ढूँढ रहे हैं…')}</div>}
      {trip.status === 'accepted' && <div className="found">✅ {t('Driver found!', 'ड्राइवर मिल गया!')} {routeData && <b>{routeData.km.toFixed(1)} km · {routeData.minutes} {t('min away', 'मिनट में')}</b>}</div>}
      {trip.status === 'in_progress' && routeData && <p className="route-info">🛣️ {routeData.km.toFixed(1)} km · ⏱ {routeData.minutes} {t('min to drop', 'मिनट ड्रॉप तक')}</p>}

      <Route p={trip.pickup_address} d={trip.drop_address} />
      <TripMap pickup={pick} drop={drop} route={routeData?.line} driver={loc.data ?? null} />

      {d && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <DriverPhoto path={d.photo} name={d.name} />
          <p><strong>{d.name}</strong>{d.rating ? ` · ★ ${d.rating} (${d.ratings})` : ''}<br /><span className="muted">{d.model} {d.vehicle}</span><br /><a href={`tel:${d.phone}`}><Phone size={14} /> {d.phone}</a></p>
        </div>
      )}

      {d?.upi && trip.status === 'in_progress' && (
        <div className="cash-box">
          <p>{t('Pay by UPI (optional)', 'UPI से भुगतान (वैकल्पिक)')}</p>
          <UpiQr upi={d.upi} name={d.name} amount={Number(trip.fare)} />
        </div>
      )}

      {trip.status === 'accepted' && (
        <div className="cash-box">
          <p>{party.data?.rider_has_dob ? t('Tell the driver your birth day + month as code (e.g. 14 Nov → 1411)', 'ड्राइवर को अपनी जन्म तिथि का दिन+महीना कोड बताएँ (जैसे 14 नवंबर → 1411)') : <>{t('Your code', 'आपका कोड')}: <b>{trip.otp}</b></>}</p>
        </div>
      )}
    </div>
  );
}

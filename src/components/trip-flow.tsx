import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Flag, Star, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

type Party = { rider?: { name: string; phone: string } | null; driver?: { name: string; phone: string; vehicle?: string; model?: string; rating?: number | null; ratings?: number } | null; rider_has_dob?: boolean };
const errText = (m: string, t: (e: string, h: string) => string) =>
  m.includes('wrong code') ? t('Wrong confirmation code.', 'गलत कन्फर्मेशन कोड।')
  : m.includes('already taken') ? t('Another driver took this ride.', 'यह सवारी किसी और ड्राइवर ने ले ली।')
  : m.includes('go online') ? t('Go online (verified) to accept rides.', 'सवारी लेने के लिए ऑनलाइन (सत्यापित) हों।')
  : m.includes('finish current') ? t('Finish your current ride first.', 'पहले मौजूदा सवारी पूरी करें।') : m;

function useParty(id: string) {
  return useQuery({ queryKey: ['party', id], queryFn: async () => { const { data } = await supabase.rpc('trip_party' as never, { _trip_id: id } as never); return (data ?? {}) as Party; } });
}
function Route({ p, d }: { p: string; d: string }) {
  return <div className="trip-route"><p><MapPin size={14} /> {p}</p><p><Flag size={14} /> {d}</p></div>;
}

type Trip = { id: string; pickup_address: string; drop_address: string; fare: number; distance_km: number; vehicle_category: string; payment_mode: string; status: string; otp: string };

export function DriverRequests() {
  const { t } = useLanguage(); const qc = useQueryClient(); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const active = useQuery({ queryKey: ['driver-active'], queryFn: async () => { const { data: u } = await supabase.auth.getUser(); const { data } = await supabase.from('trips').select('*').eq('driver_id', u.user!.id).in('status', ['accepted', 'in_progress']).maybeSingle(); return data as Trip | null; }, refetchInterval: 8000 });
  const reqs = useQuery({ queryKey: ['open-trips'], enabled: !active.data, queryFn: async () => {
    const { data: passes } = await supabase.from('trip_passes' as never).select('trip_id');
    const skip = new Set(((passes ?? []) as { trip_id: string }[]).map(x => x.trip_id));
    const { data } = await supabase.from('trips').select('*').eq('status', 'requested').order('created_at', { ascending: false }).limit(20);
    return ((data ?? []) as Trip[]).filter(r => !skip.has(r.id));
  }, refetchInterval: 8000 });
  async function act(fn: string, id: string) {
    setErr(''); setBusy(id + fn);
    const { error } = await supabase.rpc(fn as never, { _trip_id: id } as never);
    setBusy(''); if (error) setErr(errText(error.message, t));
    void qc.invalidateQueries({ queryKey: ['open-trips'] }); void qc.invalidateQueries({ queryKey: ['driver-active'] });
  }
  if (active.data) return <DriverActive trip={active.data} />;
  return <><h2>{t('Ride requests', 'सवारी अनुरोध')}</h2>{err && <div role="alert" className="form-error">{err}</div>}
    {reqs.data?.length ? reqs.data.map(r => <div key={r.id} className="trip-card">
      <div className="trip-head"><strong>{r.vehicle_category}</strong><b>₹{r.fare}</b></div>
      <Route p={r.pickup_address} d={r.drop_address} />
      <p className="muted">{Number(r.distance_km).toFixed(1)} km · {r.payment_mode === 'cash' ? t('Cash', 'नकद') : t('Online', 'ऑनलाइन')}</p>
      <div className="trip-actions"><Button variant="outline" disabled={!!busy} onClick={() => act('pass_trip', r.id)}>{t('Reject', 'छोड़ें')}</Button><Button disabled={!!busy} onClick={() => act('accept_trip', r.id)}>{busy === r.id + 'accept_trip' && <Loader2 className="animate-spin" />}{t('Accept', 'स्वीकार करें')}</Button></div>
    </div>) : <p className="muted">{t('No requests right now.', 'अभी कोई अनुरोध नहीं।')}</p>}</>;
}

function DriverActive({ trip }: { trip: Trip }) {
  const { t } = useLanguage(); const qc = useQueryClient(); const party = useParty(trip.id); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false);
  async function run(fn: string, args: object) { setErr(''); setBusy(true); const { error } = await supabase.rpc(fn as never, { _trip_id: trip.id, ...args } as never); setBusy(false); if (error) setErr(errText(error.message, t)); else { setConfirm(false); void qc.invalidateQueries({ queryKey: ['driver-active'] }); } }
  const r = party.data?.rider;
  return <div className="trip-card active">
    <div className="trip-head"><strong>{trip.status === 'accepted' ? t('Go to pickup', 'पिकअप पर जाएँ') : t('Ride in progress', 'सवारी जारी है')}</strong><b>₹{trip.fare}</b></div>
    <Route p={trip.pickup_address} d={trip.drop_address} />
    {r && <p><strong>{r.name || t('Rider', 'सवारी')}</strong> · <a href={`tel:${r.phone}`}><Phone size={14} /> {r.phone}</a></p>}
    {err && <div role="alert" className="form-error">{err}</div>}
    {trip.status === 'accepted' ? <><label className="field"><span>{t("Rider's confirmation code (birth day+month, e.g. 1411)", 'सवारी का कन्फर्मेशन कोड (जन्म दिन+महीना, जैसे 1411)')}</span><input inputMode="numeric" maxLength={4} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>
      <Button className="w-full" disabled={code.length !== 4 || busy} onClick={() => run('start_trip', { _code: code })}>{t('Start Ride', 'सवारी शुरू करें')}</Button></>
      : confirm ? <div className="cash-box"><p>{t('Collect cash from rider', 'सवारी से नकद लें')}: <b>₹{trip.fare}</b></p><Button className="w-full" disabled={busy} onClick={() => run('complete_cash_trip', {})}>{t('Cash Collected', 'नकद प्राप्त हुआ')}</Button></div>
      : <Button className="w-full" onClick={() => setConfirm(true)}>{t('Complete Ride', 'यात्रा समाप्त करें')}</Button>}
  </div>;
}

export function RiderActiveTrip() {
  const { t } = useLanguage(); const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['my-trips'], queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data } = await supabase.from('trips').select('*').eq('rider_id', u.user!.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!data) return null;
    if (data.status === 'completed') { const { data: rt } = await supabase.from('trip_ratings' as never).select('trip_id').eq('trip_id', data.id).maybeSingle(); if (rt || sessionStorage.getItem('skip-rate-' + data.id)) return null; }
    else if (!['requested', 'accepted', 'in_progress'].includes(data.status)) return null;
    return data as Trip;
  }, refetchInterval: 6000 });
  const tr = trip.data; if (!tr) return null;
  return <RiderCard trip={tr} refresh={() => void qc.invalidateQueries({ queryKey: ['my-trips'] })} />;
}

function RiderCard({ trip, refresh }: { trip: Trip; refresh: () => void }) {
  const { t } = useLanguage(); const party = useParty(trip.id); const [stars, setStars] = useState(0); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  const d = party.data?.driver;
  async function cancel() { setBusy(true); await supabase.rpc('cancel_my_trip' as never, { _trip_id: trip.id } as never); setBusy(false); refresh(); }
  async function rate() { setBusy(true); await supabase.rpc('rate_trip' as never, { _trip_id: trip.id, _stars: stars, _comment: comment } as never); setBusy(false); refresh(); }
  if (trip.status === 'completed') return <div className="trip-card active"><h2>{t('Ride complete — thank you!', 'यात्रा समाप्त - धन्यवाद!')}</h2><p>₹{trip.fare} {t('paid in cash', 'नकद भुगतान')}</p>
    {d && <p className="muted">{t('Rate', 'रेटिंग दें')} {d.name}</p>}
    <div className="stars" role="radiogroup" aria-label={t('Rating', 'रेटिंग')}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-label={`${n}`} onClick={() => setStars(n)}><Star size={34} className={n <= stars ? 'star-on' : 'star-off'} /></button>)}</div>
    <input className="search-input" placeholder={t('Comment (optional)', 'टिप्पणी (वैकल्पिक)')} value={comment} onChange={e => setComment(e.target.value)} />
    <div className="trip-actions"><Button variant="outline" onClick={() => { sessionStorage.setItem('skip-rate-' + trip.id, '1'); refresh(); }}>{t('Skip', 'छोड़ें')}</Button><Button disabled={!stars || busy} onClick={rate}>{t('Submit Rating', 'रेटिंग दें')}</Button></div></div>;
  return <div className="trip-card active">
    <div className="trip-head"><strong>{trip.status === 'requested' ? t('Finding a driver…', 'ड्राइवर ढूँढ रहे हैं…') : trip.status === 'accepted' ? t('Driver is coming', 'ड्राइवर आ रहा है') : t('Ride in progress', 'सवारी जारी है')}</strong><b>₹{trip.fare}</b></div>
    <Route p={trip.pickup_address} d={trip.drop_address} />
    {d && <p><strong>{d.name}</strong>{d.rating ? ` · ★ ${d.rating} (${d.ratings})` : ''}<br /><span className="muted">{d.model} {d.vehicle}</span><br /><a href={`tel:${d.phone}`}><Phone size={14} /> {d.phone}</a></p>}
    {trip.status === 'accepted' && <div className="cash-box"><p>{party.data?.rider_has_dob ? t('Tell the driver your birth day + month as code (e.g. 14 Nov → 1411)', 'ड्राइवर को अपनी जन्म तिथि का दिन+महीना कोड बताएँ (जैसे 14 नवंबर → 1411)') : <>{t('Your code', 'आपका कोड')}: <b>{trip.otp}</b></>}</p></div>}
    {trip.status !== 'in_progress' && <Button variant="outline" className="w-full" disabled={busy} onClick={cancel}>{t('Cancel ride', 'सवारी रद्द करें')}</Button>}
  </div>;
}

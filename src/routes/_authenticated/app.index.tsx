import { createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { useAdVisibility } from '@/components/ad-visibility';
import { distanceKmBetween, upfrontFare } from '@/lib/fare';
import bike from '@/assets/v-bike.jpg'; import auto from '@/assets/v-auto.jpg'; import car from '@/assets/v-car.jpg'; import truck from '@/assets/v-truck.jpg';
const RideMap=lazy(()=>import('@/components/ride-map'));
const photos:Record<string,{img:string;en:string;hi:string}>={bike:{img:bike,en:'Bullet Bike',hi:'बुलेट बाइक'},auto:{img:auto,en:'Auto',hi:'ऑटो'},car:{img:car,en:'Taxi Car',hi:'टैक्सी कार'},loading:{img:truck,en:'Chota Hathi',hi:'छोटा हाथी'}};
export const Route=createFileRoute('/_authenticated/app/')({component:BookRide});
type P=[number,number];
function BookRide(){const {t}=useLanguage();const qc=useQueryClient();const {setAdsHidden}=useAdVisibility();useEffect(()=>{setAdsHidden(true);return ()=>setAdsHidden(false);},[setAdsHidden]);
 const me=useQuery({queryKey:['me-roles'],queryFn:async()=>{const {data:u}=await supabase.auth.getUser();const {data}=await supabase.from('user_roles').select('role').eq('user_id',u.user!.id);return {id:u.user!.id,driver:!!data?.some(r=>r.role==='driver')};}});
 const fares=useQuery({queryKey:['fares'],queryFn:async()=>{const {data,error}=await supabase.from('fare_settings').select('*');if(error)throw error;return data;}});
 const [pickup,setPickup]=useState<P|null>(null);const [drop,setDrop]=useState<P|null>(null);const [pa,setPa]=useState('');const [da,setDa]=useState('');const [cat,setCat]=useState('auto');const [pay,setPay]=useState<'cash'|'online'>('cash');const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);
 const km=pickup&&drop?distanceKmBetween(pickup,drop):0;
 const pick=(p:P)=>{const label=`${p[0].toFixed(4)}, ${p[1].toFixed(4)}`;if(!pickup||drop){setPickup(p);setDrop(null);setPa(a=>a||label);setDa('');}else{setDrop(p);setDa(a=>a||label);}};
 async function book(){if(!pickup||!drop||!me.data)return;const f=fares.data?.find(x=>x.category===cat);if(!f)return;setBusy(true);setMsg('');const {error}=await supabase.from('trips').insert({rider_id:me.data.id,vehicle_category:cat,pickup_address:pa,pickup_lat:pickup[0],pickup_lng:pickup[1],drop_address:da,drop_lat:drop[0],drop_lng:drop[1],distance_km:Number(km.toFixed(2)),fare:upfrontFare(f.base_fare,f.per_km,km),payment_mode:pay});setBusy(false);if(error)setMsg(error.message);else{setMsg(t('Ride requested! Waiting for a driver.','सवारी बुक हो गई! ड्राइवर का इंतज़ार करें।'));void qc.invalidateQueries({queryKey:['my-trips']});}}
 if(me.data?.driver)return <DriverHome/>;
 return <section className="app-page"><h1>{t('Where to?','कहाँ जाना है?')}</h1><p className="muted">{t('Tap the map: first pickup, then drop.','मैप पर टैप करें: पहले पिकअप, फिर ड्रॉप।')}</p>
 <div className="route-fields"><label className="field"><span><MapPin size={14}/> {t('Pickup','पिकअप')}</span><input value={pa} onChange={e=>setPa(e.target.value)} placeholder={t('Pickup address','पिकअप पता')}/></label><label className="field"><span><Flag size={14}/> {t('Drop','ड्रॉप')}</span><input value={da} onChange={e=>setDa(e.target.value)} placeholder={t('Drop address','ड्रॉप पता')}/></label></div>
 <Suspense fallback={<div className="ride-map"/>}><RideMap pickup={pickup} drop={drop} onPick={pick}/></Suspense>
 <div className="vehicle-cards">{(fares.data??[]).map(f=>{const p=photos[f.category];return <button key={f.category} type="button" className={'vehicle-card'+(cat===f.category?' selected':'')} onClick={()=>setCat(f.category)}>{p&&<img src={p.img} alt={t(p.en,p.hi)} width={992} height={672} loading="lazy"/>}<strong>{p?t(p.en,p.hi):f.label}</strong><span>₹{km?upfrontFare(f.base_fare,f.per_km,km):f.base_fare}{km?'':'+'}</span></button>;})}</div>
 <div className="pay-row">{(['cash','online'] as const).map(m=><Button key={m} type="button" variant={pay===m?'default':'outline'} onClick={()=>setPay(m)}>{m==='cash'?t('Cash','नकद'):t('Online','ऑनलाइन')}</Button>)}</div>
 {km>0&&<p className="muted">{km.toFixed(1)} km</p>}{msg&&<div role="status" className="form-note">{msg}</div>}
 <Button size="lg" className="w-full" disabled={!pickup||!drop||!pa||!da||busy} onClick={book}>{busy&&<Loader2 className="animate-spin"/>}{t('Book Ride','सवारी बुक करें')}</Button></section>;
}
function DriverHome(){const {t}=useLanguage();const [err,setErr]=useState('');
 const dp=useQuery({queryKey:['my-driver'],queryFn:async()=>{const {data:u}=await supabase.auth.getUser();const {data}=await supabase.from('driver_profiles').select('*').eq('user_id',u.user!.id).maybeSingle();return data;}});
 const reqs=useQuery({queryKey:['open-trips'],queryFn:async()=>{const {data}=await supabase.from('trips').select('id,pickup_address,drop_address,fare,vehicle_category,payment_mode').eq('status','requested').order('created_at',{ascending:false}).limit(20);return data??[];},refetchInterval:15000});
 async function toggle(){setErr('');const next=dp.data?.duty_status==='online'?'offline':'online';navigator.geolocation.getCurrentPosition(async p=>{const {error}=await supabase.rpc('set_my_duty',{_status:next,_lat:p.coords.latitude,_lng:p.coords.longitude});if(error)setErr(t('You can go online after your documents are verified.','दस्तावेज़ सत्यापित होने के बाद ही ऑनलाइन हो सकते हैं।'));void dp.refetch();},()=>setErr(t('Please allow location.','कृपया लोकेशन की अनुमति दें।')));}
 const online=dp.data?.duty_status==='online';
 return <section className="app-page"><h1>{t('Driver duty','ड्यूटी')}</h1><div className="duty-card"><div><strong>{online?t('Online','ऑनलाइन'):t('Offline','ऑफ़लाइन')}</strong><p className="muted">{dp.data?.is_verified?t('Verified','सत्यापित'):t('Verification pending','सत्यापन बाकी')}</p></div><Button variant={online?'outline':'default'} onClick={toggle}>{online?t('Go offline','ऑफ़लाइन जाएँ'):t('Go online','ऑनलाइन जाएँ')}</Button></div>{err&&<div role="alert" className="form-error">{err}</div>}
 <h2>{t('Ride requests','सवारी अनुरोध')}</h2>{reqs.data?.length?reqs.data.map(r=><div key={r.id} className="list-row"><div><strong>{r.pickup_address} → {r.drop_address}</strong><span className="muted">{r.vehicle_category} · {r.payment_mode}</span></div><b>₹{r.fare}</b></div>):<p className="muted">{t('No requests right now.','अभी कोई अनुरोध नहीं।')}</p>}</section>;}

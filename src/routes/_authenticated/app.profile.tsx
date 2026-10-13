import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
export const Route=createFileRoute('/_authenticated/app/profile')({component:ProfilePage});
function ProfilePage(){const {t}=useLanguage();
 const q=useQuery({queryKey:['my-profile'],queryFn:async()=>{const {data:u}=await supabase.auth.getUser();const id=u.user!.id;const [p,d]=await Promise.all([supabase.from('profiles').select('*').eq('id',id).maybeSingle(),supabase.from('driver_profiles').select('*').eq('user_id',id).maybeSingle()]);const email=u.user!.email??'';return {p:p.data,d:d.data,email:email.endsWith('@tuktuki.local')?'—':email};}});
 const x=q.data;const row=(l:string,v?:string|number|null)=><div className="list-row"><span className="muted">{l}</span><strong>{v||'—'}</strong></div>;
 return <section className="app-page"><h1>{t('My Profile','मेरी प्रोफ़ाइल')}</h1><div className="panel">{row(t('Name','नाम'),x?`${x.p?.first_name??''} ${x.p?.last_name??''}`.trim():'')}{row(t('Email','ईमेल'),x?.email)}{row(t('Mobile','मोबाइल'),x?.p?.phone)}{row(t('Emergency mobile','आपातकालीन मोबाइल'),x?.p?.emergency_phone)}</div>
 {x?.d&&<><h2>{t('Vehicle credentials','वाहन विवरण')}</h2><div className="panel">{row(t('Category','श्रेणी'),x.d.vehicle_category)}{row(t('Make / model','कंपनी / मॉडल'),[x.d.vehicle_make,x.d.vehicle_model].filter(Boolean).join(' '))}{row(t('Vehicle number','गाड़ी नंबर'),x.d.vehicle_number)}{row(t('Fuel','ईंधन'),x.d.fuel_type)}{row(t('Registration year','रजिस्ट्रेशन वर्ष'),x.d.registration_year)}{row(t('Verification','सत्यापन'),x.d.is_verified?t('Verified','सत्यापित'):t('Pending','बाकी'))}</div></>}</section>;}

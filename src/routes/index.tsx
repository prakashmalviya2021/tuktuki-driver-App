import { createFileRoute } from "@tanstack/react-router";
import { Link } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, MapPin, Heart, SteeringWheel, Megaphone, MoveUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/language';
import { getSignupData } from '@/lib/onboarding.functions';
import road from '@/assets/tuktuki-road.jpg';
import vehicles from '@/assets/vehicles.png';
const homeOptions=queryOptions({queryKey:['signup-data'],queryFn:()=>getSignupData(),staleTime:30_000});
export const Route = createFileRoute("/")({
  loader:({context})=>context.queryClient.ensureQueryData(homeOptions),
  head:()=>({meta:[{title:'Tuktuki · Your town. Your ride.'},{name:'description',content:'Local rides and new opportunities in Malwa. Join Tuktuki as a rider or driver.'},{property:'og:title',content:'Tuktuki · Your town. Your ride.'},{property:'og:description',content:'Ride with your community. Join Tuktuki with your mobile number.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
  component: Index,
});
function Index() {
 const {t}=useLanguage();const {data}=useSuspenseQuery(homeOptions);const ad=data.ads.find(a=>a.target_app==='both'||a.target_app==='rider');
 return <main><section className="home-hero"><img className="hero-background" src={road} alt="Local vehicles on a road in Malwa" width={1536} height={1024}/><div className="hero-content"><span className="eyebrow"><span className="live-dot"/>{t('LOCAL ROADS. LOCAL PEOPLE.','अपनी राह। अपने लोग।')}</span><h1>Tuktuki<span>.</span></h1><h2>{t('Your town. Your ride.','अपना शहर। अपना सफ़र।')}</h2><p className="malvi-slogan">रास्ते पे टकटकी लगा कर गाड़ी का इंतज़ार करने से अच्छा है टुकटुकी बुक कर लो!</p><div className="hero-actions"><Button size="lg" asChild><Link to="/signup/$role" params={{role:'rider'}}>{t('I need a ride','मुझे सवारी चाहिए')}<ArrowRight/></Link></Button><Button variant="outline" size="lg" asChild><Link to="/signup/$role" params={{role:'driver'}}><SteeringWheel/>{t('I want to drive','मैं गाड़ी चलाना चाहता हूँ')}</Link></Button></div><div className="hero-note"><MapPin size={14}/>{t('Made for the everyday journeys of Malwa','मालवा के रोज़मर्रा के सफ़र के लिए')}</div></div></section>
 <div className="benefits-band">{[{icon:MapPin,en:'Local at heart',hi:'दिल से स्थानीय'},{icon:ShieldCheck,en:'A safer journey',hi:'सुरक्षित सफ़र'},{icon:Heart,en:'Moving together',hi:'साथ मिलकर चलें'}].map(x=><div key={x.en}><x.icon/><span>{t(x.en,x.hi)}</span></div>)}</div>
 <section className="journey-section"><div className="section-heading"><div><span className="eyebrow">{t('ONE TOWN. MANY WAYS TO MOVE.','एक शहर। सफ़र के कई रास्ते।')}</span><h2>{t('A ride for your everyday.','हर दिन के लिए एक सवारी।')}</h2></div><span className="journey-label">{t('Two wheels to four. We’re with you.','दो पहिए से चार तक। हम आपके साथ हैं।')}</span></div><div className="moving-road" aria-label="Moving motorcycle, auto, e-rickshaw, taxi and cargo truck"><div className="vehicle-convoy"><img src={vehicles} alt="Motorcycle, auto, e-rickshaw, taxi and cargo truck" width={1920} height={257} loading="lazy"/><img src={vehicles} alt="" aria-hidden width={1920} height={257} loading="lazy"/></div></div><div className="vehicle-labels">{['Bike','Auto','E-rickshaw','Taxi','Cargo'].map((v,i)=><span key={v}>{t(v,['बाइक','ऑटो','ई-रिक्शा','टैक्सी','मालवाहक'][i])}</span>)}</div></section>
 <section className="join-band"><div><span className="eyebrow">{t('FOR THE PEOPLE BEHIND THE WHEEL','गाड़ी चलाने वाले साथियों के लिए')}</span><h2>{t('Drive your own next chapter.','अपने अगले सफ़र की शुरुआत करें।')}</h2></div><Button variant="outline" size="lg" asChild><Link to="/signup/$role" params={{role:'driver'}}>{t('Become a driver','ड्राइवर बनें')}<MoveUpRight/></Link></Button></section>
 <footer className="home-footer"><Link to="/" className="brand">tuktuki.</Link><span>{t('A little more local. A little more together.','थोड़ा और अपना। थोड़ा और साथ।')}</span><span>© 2026 Tuktuki</span></footer>
 <aside className="ad-banner">{ad?<a href={safeLink(ad.destination_link)} target="_blank" rel="noreferrer"><img src={ad.banner_url} alt={t('Advertisement','विज्ञापन')} height={60} loading="lazy"/></a>:<><span className="ad-tag">{t('COMMUNITY','समुदाय')}</span><Megaphone size={18}/><span>{t('Local journeys. Local opportunities.','स्थानीय सफ़र। स्थानीय अवसर।')}</span><Link to="/signup/$role" params={{role:'driver'}}>{t('Join Tuktuki','टुकटुकी से जुड़ें')}<ArrowRight size={15}/></Link></>}</aside>
 </main>;
}
function safeLink(link:string|null){if(!link)return undefined;try{const url=new URL(link);return ['https:','http:'].includes(url.protocol)?url.href:undefined;}catch{return undefined;}}

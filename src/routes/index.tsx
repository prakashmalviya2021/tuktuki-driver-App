import { createFileRoute } from "@tanstack/react-router";
import { Link } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, MapPin, Heart, CarFront, Megaphone, MoveUpRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/language';
import { getSignupData } from '@/lib/onboarding.functions';
import road from '@/assets/tuktuki-road.jpg';
import vehicles from '@/assets/vehicles.png';
import { useEffect, useState } from 'react';
import { adsNear } from '@/lib/ad-geo';
import { useAdVisibility } from '@/components/ad-visibility';

const homeOptions = queryOptions({
  queryKey: ['signup-data'],
  queryFn: () => getSignupData(),
  staleTime: 15_000,
  refetchInterval: 20_000,
});

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    role: search.role === 'driver' || search.role === 'rider' ? (search.role as 'driver' | 'rider') : undefined,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(homeOptions),
  head: () => ({
    meta: [
      { title: 'Tuktuki · Your town. Your ride.' },
      { name: 'description', content: 'Local rides and new opportunities in Malwa. Join Tuktuki as a rider or driver.' },
      { property: 'og:title', content: 'Tuktuki · Your town. Your ride.' },
      { property: 'og:description', content: 'Ride with your community. Join Tuktuki with your mobile number.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

function Index() {
  const { t } = useLanguage();
  const { role } = Route.useSearch();
  const { data } = useSuspenseQuery(homeOptions);
  const { adsHidden, setAdsHidden } = useAdVisibility();

  // 1. फोन में सेव GPS लोकेशन
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(() => {
    try {
      const saved = localStorage.getItem("tuktuki_user_pos");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // 2. सटीक GPS लोकेशन प्राप्त करें
  useEffect(() => {
    setAdsHidden(false);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const loc = { lat: p.coords.latitude, lng: p.coords.longitude };
          setPos(loc);
          try {
            localStorage.setItem("tuktuki_user_pos", JSON.stringify(loc));
          } catch {}
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }
      );
    }
  }, [setAdsHidden]);

  // 3. एडमिन पैनल के टारगेट (Rider / Driver / Both) और GPS दूरी अनुसार विज्ञापन फ़िल्टर
  const activeRole = role ?? 'both';
  const nearAds = adsHidden
    ? []
    : adsNear(
        data.ads.filter((a) => {
          if (activeRole === 'driver') return a.target_app === 'both' || a.target_app === 'driver';
          if (activeRole === 'rider') return a.target_app === 'both' || a.target_app === 'rider';
          return true;
        }),
        pos
      );

  const [idx, setIdx] = useState(0);

  // 4. नीचे की विज्ञापन पट्टी हर 12 सेकंड में बदलेगी
  useEffect(() => {
    if (nearAds.length < 2) return;
    const id = setInterval(() => setIdx((i) => i + 1), 12000);
    return () => clearInterval(id);
  }, [nearAds.length]);

  const ad = nearAds.length ? nearAds[idx % nearAds.length] : undefined;

  // 5 गाड़ियों के पीछे 5 अलग-अलग विज्ञापन खींचने का हेल्पर
  const getAdForVehicle = (adIndex: number) => {
    if (!nearAds.length) return null;
    return nearAds[adIndex % nearAds.length];
  };

  // गाड़ी के पीछे खिंचने वाली विज्ञापन ट्रॉली (Towed Trailer Billboard)
  const renderTowedAd = (adItem: ReturnType<typeof getAdForVehicle>, keyId: string) => {
    return (
      <div key={keyId} style={{ display: 'flex', alignItems: 'flex-end', height: '100%', flex: 'none', paddingBottom: '16px' }}>
        {/* गाड़ी और ट्रॉली को जोड़ने वाली लोहे की रॉड / खींचने वाला हुक */}
        <div 
          style={{
            width: '18px',
            height: '4px',
            background: 'linear-gradient(90deg, #555, #888)',
            marginBottom: '28px',
            borderRadius: '2px',
            flex: 'none'
          }} 
        />
        
        {/* विज्ञापन बोर्ड / ट्रॉली */}
        {adItem?.banner_url && adItem.banner_url !== 'text' ? (
          <a 
            href={safeLink(adItem.destination_link)} 
            target="_blank" 
            rel="noreferrer"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textDecoration: 'none',
              flex: 'none'
            }}
          >
            <div 
              style={{
                height: '78px',
                maxWidth: '220px',
                minWidth: '110px',
                background: 'var(--card, #fff)',
                border: '2.5px solid var(--primary, #16a34a)',
                borderRadius: '10px',
                overflow: 'hidden',
                boxShadow: '0 4px 10px rgba(0,0,0,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <img 
                src={adItem.banner_url} 
                alt={adItem.headline ?? 'Offer'} 
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            {/* ट्रॉली के पहिए */}
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '75%', marginTop: '-3px' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#222', border: '1.5px solid #888', display: 'inline-block' }} />
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#222', border: '1.5px solid #888', display: 'inline-block' }} />
            </div>
          </a>
        ) : (
          <div 
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              flex: 'none'
            }}
          >
            <div 
              style={{
                height: '75px',
                width: '180px',
                background: 'var(--card, #fff)',
                border: '2px solid var(--border, #ddd)',
                borderRadius: '10px',
                padding: '6px 10px',
                boxShadow: '0 3px 8px rgba(0,0,0,0.12)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '2px' }}>
                <Sparkles size={13} style={{ color: 'var(--primary, #16a34a)', flex: 'none' }} />
                <strong style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary, #16a34a)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {adItem?.headline || t('Local Offer', 'स्थानीय ऑफ़र')}
                </strong>
              </div>
              <span style={{ fontSize: '10px', color: 'var(--muted-foreground, #666)', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {adItem?.details || t('Promote your business with Tuktuki', 'टुकटुकी पर अपना विज्ञापन दिखाएँ')}
              </span>
            </div>
            {/* ट्रॉली के पहिए */}
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '75%', marginTop: '-3px' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#222', border: '1.5px solid #888', display: 'inline-block' }} />
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#222', border: '1.5px solid #888', display: 'inline-block' }} />
            </div>
          </div>
        )}
      </div>
    );
  };

  // 1 कफ़िले में 5 गाड़ियाँ + 5 खींचे जाने वाले विज्ञापन
  const renderConvoySet = (prefix: string) => (
    <>
      {/* 1. बाइक (Bike) + विज्ञापन #1 */}
      <svg viewBox="20 0 330 257" style={{ height: 'calc(100% - 15px)', width: 'auto', flex: 'none', marginRight: '4px' }}>
        <image href={vehicles} width="1920" height="257" x="0" y="0" />
      </svg>
      {renderTowedAd(getAdForVehicle(0), `${prefix}-bike-ad`)}

      {/* 2. ऑटो (Auto) + विज्ञापन #2 */}
      <svg viewBox="370 0 310 257" style={{ height: 'calc(100% - 15px)', width: 'auto', flex: 'none', marginLeft: '25px', marginRight: '4px' }}>
        <image href={vehicles} width="1920" height="257" x="0" y="0" />
      </svg>
      {renderTowedAd(getAdForVehicle(1), `${prefix}-auto-ad`)}

      {/* 3. ई-रिक्शा (E-rickshaw) + विज्ञापन #3 */}
      <svg viewBox="730 0 325 257" style={{ height: 'calc(100% - 15px)', width: 'auto', flex: 'none', marginLeft: '25px', marginRight: '4px' }}>
        <image href={vehicles} width="1920" height="257" x="0" y="0" />
      </svg>
      {renderTowedAd(getAdForVehicle(2), `${prefix}-erick-ad`)}

      {/* 4. टैक्सी (Taxi) + विज्ञापन #4 */}
      <svg viewBox="1080 0 420 257" style={{ height: 'calc(100% - 15px)', width: 'auto', flex: 'none', marginLeft: '25px', marginRight: '4px' }}>
        <image href={vehicles} width="1920" height="257" x="0" y="0" />
      </svg>
      {renderTowedAd(getAdForVehicle(3), `${prefix}-taxi-ad`)}

      {/* 5. मालवाहक (Cargo Truck) + विज्ञापन #5 */}
      <svg viewBox="1520 0 395 257" style={{ height: 'calc(100% - 15px)', width: 'auto', flex: 'none', marginLeft: '25px', marginRight: '4px' }}>
        <image href={vehicles} width="1920" height="257" x="0" y="0" />
      </svg>
      {renderTowedAd(getAdForVehicle(4), `${prefix}-truck-ad`)}
    </>
  );

  return (
    <main>
      <section className="home-hero">
        <img
          className="hero-background"
          src={road}
          alt="Local vehicles on a road in Malwa"
          width={1536}
          height={1024}
        />
        <div className="hero-content">
          <span className="eyebrow">
            <span className="live-dot" />
            {t('LOCAL ROADS. LOCAL PEOPLE.', 'अपनी राह। अपने लोग।')}
          </span>
          <h1>Tuktuki<span>.</span></h1>
          <h2>{t('Your town. Your ride.', 'अपना शहर। अपना सफ़र।')}</h2>
          <p className="malvi-slogan">
            रास्ते पे टकटकी लगा कर गाड़ी का इंतज़ार करने से अच्छा है टुकटुकी बुक कर लो!
          </p>
          <div className="hero-actions">
            {/* सवारी बटन - ड्राइवर ऐप में छुपा रहेगा */}
            {role !== 'driver' && (
              <Button size="lg" asChild>
                <Link to="/auth" search={{ role: 'rider' }}>
                  {t('I am a Sawari (Passenger)', 'मैं सवारी हूँ')}
                  <ArrowRight />
                </Link>
              </Button>
            )}

            {/* ड्राइवर बटन - सवारी ऐप में छुपा रहेगा */}
            {role !== 'rider' && (
              <Button variant="outline" size="lg" asChild>
                <Link to="/auth" search={{ role: 'driver' }}>
                  <CarFront />
                  {t('I am a Driver', 'मैं ड्राइवर हूँ')}
                </Link>
              </Button>
            )}
          </div>
          <div className="hero-note">
            <MapPin size={14} />
            {t('Made for the everyday journeys of Malwa', 'मालवा के रोज़मर्रा के सफ़र के लिए')}
          </div>
        </div>
      </section>

      {/* 3 फ़ीचर वाली पट्टी */}
      <div className="benefits-band">
        {[
          { icon: MapPin, en: 'Local at heart', hi: 'दिल से स्थानीय' },
          { icon: ShieldCheck, en: 'A safer journey', hi: 'सुरक्षित सफ़र' },
          { icon: Heart, en: 'Moving together', hi: 'साथ मिलकर चलें' },
        ].map((x) => (
          <div key={x.en}>
            <x.icon />
            <span>{t(x.en, x.hi)}</span>
          </div>
        ))}
      </div>

      {/* सड़क और गाड़ियाँ विज्ञापनों को खींचती हुईं */}
      <section className="journey-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t('ONE TOWN. MANY WAYS TO MOVE.', 'एक शहर। सफ़र के कई रास्ते।')}</span>
            <h2>{t('A ride for your everyday.', 'हर दिन के लिए एक सवारी।')}</h2>
          </div>
          <span className="journey-label">{t('Two wheels to four. We’re with you.', 'दो पहिए से चार तक। हम आपके साथ हैं।')}</span>
        </div>

        <div className="moving-road" aria-label="Moving motorcycle, auto, e-rickshaw, taxi and cargo truck">
          <div className="vehicle-convoy" style={{ width: '400%' }}>
            {/* पहला सेट: 5 गाड़ियाँ और 5 विज्ञापन */}
            {renderConvoySet('set1')}
            
            {/* दूसरा सेट: लगातार बिना रुके एनीमेशन के लिए */}
            {renderConvoySet('set2')}
          </div>
        </div>

        <div className="vehicle-labels">
          {['Bike', 'Auto', 'E-rickshaw', 'Taxi', 'Cargo'].map((v, i) => (
            <span key={v}>{t(v, ['बाइक', 'ऑटो', 'ई-रिक्शा', 'टैक्सी', 'मालवाहक'][i] ?? v)}</span>
          ))}
        </div>
      </section>

      {/* ड्राइवर बनने वाला बॉक्स - केवल ड्राइवर या वेबसाइट पर दिखेगा */}
      {role !== 'rider' && (
        <section className="join-band">
          <div>
            <span className="eyebrow">{t('FOR THE PEOPLE BEHIND THE WHEEL', 'गाड़ी चलाने वाले साथियों के लिए')}</span>
            <h2>{t('Drive your own next chapter.', 'अपने अगले सफ़र की शुरुआत करें।')}</h2>
          </div>
          <Button variant="outline" size="lg" asChild>
            <Link to="/signup/$role" params={{ role: 'driver' }}>
              {t('Become a driver', 'ड्राइवर बनें')}
              <MoveUpRight />
            </Link>
          </Button>
        </section>
      )}

      <footer className="home-footer">
        <Link to="/" className="brand">tuktuki.</Link>
        <span>{t('A little more local. A little more together.', 'थोड़ा और अपना। थोड़ा और साथ।')}</span>
        <span>© 2026 Tuktuki</span>
        <Link to="/admin-login" className="admin-link">Admin Panel / एडमिन लॉगिन</Link>
      </footer>

      {/* नीचे स्क्रॉल होने वाली विज्ञापन पट्टी */}
      <aside className="ad-banner">
        {ad ? (
          <a href={safeLink(ad.destination_link)} target="_blank" rel="noreferrer">
            {ad.banner_url && ad.banner_url !== 'text' && (
              <img src={ad.banner_url} alt={ad.headline ?? t('Advertisement', 'विज्ञापन')} height={65} loading="lazy" />
            )}
            {(ad.headline || ad.details) && (
              <span className="ad-text">
                {ad.headline && <b>{ad.headline}</b>}
                {ad.details && <span>{ad.details}</span>}
              </span>
            )}
          </a>
        ) : (
          <>
            <span className="ad-tag">{t('COMMUNITY', 'समुदाय')}</span>
            <Megaphone size={18} />
            <span>{t('Local journeys. Local opportunities.', 'स्थानीय सफ़र। स्थानीय अवसर।')}</span>
            {role !== 'rider' && (
              <Link to="/signup/$role" params={{ role: 'driver' }}>
                {t('Join Tuktuki', 'टुकटुकी से जुड़ें')}
                <ArrowRight size={15} />
              </Link>
            )}
          </>
        )}
      </aside>
    </main>
  );
}

function safeLink(link: string | null) {
  if (!link) return undefined;
  try {
    const url = new URL(link);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

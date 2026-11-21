import { createFileRoute } from "@tanstack/react-router";
import { Link } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, MapPin, Heart, CarFront, Megaphone, MoveUpRight } from 'lucide-react';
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

  // 1. फोन की मेमोरी (localStorage) से लोकेशन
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

  // 3. एडमिन पैनल के टारगेट (Target App: Rider / Driver / Both) के अनुसार विज्ञापन फ़िल्टर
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

  // 4. विज्ञापन बदलने का समय (12 सेकंड)
  useEffect(() => {
    if (nearAds.length < 2) return;
    const id = setInterval(() => setIdx((i) => i + 1), 12000);
    return () => clearInterval(id);
  }, [nearAds.length]);

  const ad = nearAds.length ? nearAds[idx % nearAds.length] : undefined;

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

      {/* चलती हुई सड़क, गाड़ियाँ और विज्ञापन का कफ़िला (Vehicle Convoy) */}
      <section className="journey-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t('ONE TOWN. MANY WAYS TO MOVE.', 'एक शहर। सफ़र के कई रास्ते।')}</span>
            <h2>{t('A ride for your everyday.', 'हर दिन के लिए एक सवारी।')}</h2>
          </div>
          <span className="journey-label">{t('Two wheels to four. We’re with you.', 'दो पहिए से चार तक। हम आपके साथ हैं।')}</span>
        </div>

        <div className="moving-road" aria-label="Moving motorcycle, auto, e-rickshaw, taxi and cargo truck">
          <div className="vehicle-convoy">
            <img src={vehicles} alt="Motorcycle, auto, e-rickshaw, taxi and cargo truck" width={1920} height={257} loading="lazy" />
            {ad?.banner_url && ad.banner_url !== 'text' && (
              <a className="convoy-ad" href={safeLink(ad.destination_link)} target="_blank" rel="noreferrer">
                <img src={ad.banner_url} alt={t('Advertisement', 'विज्ञापन')} />
              </a>
            )}
            <img src={vehicles} alt="" aria-hidden width={1920} height={257} loading="lazy" />
            {ad?.banner_url && ad.banner_url !== 'text' && (
              <a className="convoy-ad" aria-hidden tabIndex={-1} href={safeLink(ad.destination_link)} target="_blank" rel="noreferrer">
                <img src={ad.banner_url} alt="" />
              </a>
            )}
          </div>
        </div>

        <div className="vehicle-labels">
          {['Bike', 'Auto', 'E-rickshaw', 'Taxi', 'Cargo'].map((v, i) => (
            <span key={v}>{t(v, ['बाइक', 'ऑटो', 'ई-रिक्शा', 'टैक्सी', 'मालवाहक'][i] ?? v)}</span>
          ))}
        </div>
      </section>

      {/* ड्राइवर बनने वाला बॉक्स - सवारी ऐप में छुपा रहेगा */}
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

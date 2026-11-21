import { createFileRoute } from "@tanstack/react-router";
import { Link } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, CarFront, Megaphone, MoveUpRight } from 'lucide-react';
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

  // 1. फोन की मेमोरी (localStorage) से पिछली लोकेशन तुरंत उठाएँ
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(() => {
    try {
      const saved = localStorage.getItem("tuktuki_user_pos");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // 2. सटीक हाई-एक्यूरेसी GPS लोकेशन प्राप्त करें और फोन में याद रखें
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

  // 3. एडमिन पैनल के टारगेट (Target App) और GPS दूरी के अनुसार विज्ञापन फ़िल्टर
  const activeRole = role ?? 'both';
  const nearAds = adsHidden
    ? []
    : adsNear(
        data.ads.filter((a) => {
          if (activeRole === 'driver') return a.target_app === 'both' || a.target_app === 'driver';
          if (activeRole === 'rider') return a.target_app === 'both' || a.target_app === 'rider';
          return true; // सामान्य वेबसाइट पर सभी
        }),
        pos
      );

  const [idx, setIdx] = useState(0);

  // 4. विज्ञापन बदलने का समय 12 सेकंड (ताकि लोग आराम से पढ़ सकें)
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
          <h1>
            {t('Fair local rides. Built for your town.', 'गाँव और शहर का अपना सफ़र।')}
          </h1>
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
        </div>
      </section>

      {/* विज्ञापन बैनर (केवल तभी दिखेगा जब एडमिन की सेटिंग और लोकेशन मैच हो) */}
      {ad && (
        <aside className="ad-strip" aria-label="Local community offers">
          {ad.banner_url ? (
            <img src={ad.banner_url} alt={ad.headline ?? "Offer"} className="ad-banner-img" />
          ) : (
            <div className="ad-text-banner">
              {ad.headline && <h3 className="ad-headline">{ad.headline}</h3>}
              {ad.details && <p className="ad-details">{ad.details}</p>}
            </div>
          )}
        </aside>
      )}

      {/* नीचे का ड्राइवर सेक्शन - सवारी ऐप में छुपा रहेगा */}
      {role !== 'rider' && (
        <section className="driver-onboarding-cta">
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

      {/* विज्ञापन स्क्रॉलर / Marquee */}
      <section className="ad-marquee-wrap" aria-label="Community updates">
        {ad ? (
          <div className="ad-marquee-content">
            <span className="ad-tag">{ad.target_city ?? t('COMMUNITY', 'समुदाय')}</span>
            <Megaphone size={18} />
            <span className="ad-text-large">
              {ad.headline ?? ad.details ?? t('Local journeys. Local opportunities.', 'स्थानीय सफ़र। स्थानीय अवसर।')}
            </span>
            {ad.link_url && (
              <a href={ad.link_url} target="_blank" rel="noreferrer" className="ad-link-btn">
                {t('View offer', 'ऑफ़र देखें')}
                <ArrowRight size={15} />
              </a>
            )}
          </div>
        ) : (
          <div className="ad-marquee-content">
            <span className="ad-tag">{t('COMMUNITY', 'समुदाय')}</span>
            <Megaphone size={18} />
            <span>{t('Local journeys. Local opportunities.', 'स्थानीय सफ़र। स्थानीय अवसर।')}</span>
          </div>
        )}
      </section>

      <section className="vehicle-lineup">
        <img
          src={vehicles}
          alt="Illustration of an auto-rickshaw, motorcycle, cab, and mini truck side-by-side"
          width={1200}
          height={380}
        />
      </section>
    </main>
  );
}

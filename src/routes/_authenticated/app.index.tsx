import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { useAdVisibility } from '@/components/ad-visibility';
import { DriverRequests, useTripRealtime } from '@/components/trip-flow';
import { unlockAlertSound } from '@/lib/ride-alert';
export const Route = createFileRoute('/_authenticated/app/')({
  head: () => ({
    meta: [
      { title: 'Driver Duty | Tuktuki' },
      { name: 'description', content: 'Tuktuki Driver partner duty and ride requests.' },
      { property: 'og:title', content: 'Driver Duty | Tuktuki' },
      { property: 'og:description', content: 'Tuktuki Driver partner duty and ride requests.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: BookRide,
});

export function useMe() {
  return useQuery({
    queryKey: ['me-roles'],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return { id: '', driver: false };
      const { data } = await supabase.from('user_roles').select('role').eq('user_id', u.user.id);
      return { id: u.user.id, driver: !!data?.some((r) => r.role === 'driver') };
    },
  });
}

function BookRide() {
  const { setAdsHidden } = useAdVisibility();
  useEffect(() => {
    setAdsHidden(true);
    return () => setAdsHidden(false);
  }, [setAdsHidden]);

  const me = useMe();
  useTripRealtime();

  // जब तक डेटा लोड हो रहा हो, केवल लोडिंग स्पिनर दिखेगा — सवारी पेज की 0.1 सेकंड की भी झलक नहीं आएगी
  if (me.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="animate-spin text-primary" size={28} />
      </div>
    );
  }

  // ड्राइवर ऐप में सीधे ड्राइवर होम ही खुलेगा
  return (
    <section className="app-page">
      <DriverHome />
    </section>
  );
}

function DriverHome() {
  const { t } = useLanguage();
  const [err, setErr] = useState('');
  const [toggling, setToggling] = useState(false);
  const qc = useQueryClient();

  const dp = useQuery({
    queryKey: ['my-driver'],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data } = await supabase.from('driver_profiles').select('*').eq('user_id', u.user.id).maybeSingle();
      return data;
    },
  });

  async function toggle() {
    setErr('');
    const currentOnline = dp.data?.duty_status === 'online';
    const next = currentOnline ? 'offline' : 'online';
    setToggling(true);

    try {
      let lat = dp.data?.latitude || 0;
      let lng = dp.data?.longitude || 0;

      // 1. अगर ऑनलाइन जाना है, तभी तुरंत लोकेशन लें (30 सेकंड रीसेंट कैश से मात्र 0.3 सेकंड में काम हो जाएगा)
      if (next === 'online') {
              unlockAlertSound();
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch { /* ignore */ }
      }
        const pos = await new Promise<[number, number]>((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error('no gps'));
          navigator.geolocation.getCurrentPosition(
            (p) => resolve([p.coords.latitude, p.coords.longitude]),
            reject,
            { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 }
          );
        });
        lat = pos[0];
        lng = pos[1];
      }

      // 2. तुरंत ड्यूटी स्टेटस अपडेट करें
      const { error } = await supabase.rpc('set_my_duty', { _status: next, _lat: lat, _lng: lng });
      if (error) {
        setErr(t('You can go online after your documents are verified.', 'दस्तावेज़ सत्यापित होने के बाद ही ऑनलाइन हो सकते हैं।'));
      } else {
        await qc.invalidateQueries({ queryKey: ['my-driver'] });
      }
    } catch {
      setErr(t('Please allow location (GPS).', 'कृपया लोकेशन (GPS) चालू करें।'));
    } finally {
      setToggling(false);
    }
  }

  const online = dp.data?.duty_status === 'online';

  return (
    <>
      <h1>{t('Driver duty', 'ड्यूटी')}</h1>
      <div className="duty-card">
        <div>
          <strong>{online ? t('Online', 'ऑनलाइन') : t('Offline', 'ऑफ़लाइन')}</strong>
          <p className="muted">
            {dp.data?.is_verified ? t('Verified', 'सत्यापित') : t('Verification pending', 'सत्यापन बाकी')}
          </p>
        </div>
        <Button
          variant={online ? 'outline' : 'default'}
          onClick={toggle}
          disabled={toggling}
        >
          {toggling ? <Loader2 size={16} className="animate-spin mr-1" /> : null}
          {online ? t('Go offline', 'ऑफ़लाइन जाएँ') : t('Go online', 'ऑनलाइन जाएँ')}
        </Button>
      </div>
      {err && <div role="alert" className="form-error">{err}</div>}
      <DriverRequests />
    </>
  );
}

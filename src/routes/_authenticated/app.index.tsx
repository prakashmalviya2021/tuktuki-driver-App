function BookRide() {
  const { t } = useLanguage(); 
  const qc = useQueryClient(); 
  const { setAdsHidden } = useAdVisibility(); 
  useEffect(() => { setAdsHidden(true); return () => setAdsHidden(false); }, [setAdsHidden]);
  
  const me = useMe(); 
  useTripRealtime();

  // जब तक डेटा लोड हो रहा हो, केवल लोडिंग दिखाएँ — सवारी पेज की कोई झलक नहीं आएगी
  if (me.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="animate-spin text-primary" size={28} />
      </div>
    );
  }

  // ड्राइवर ऐप में सीधे ड्राइवर होम ही दिखेगा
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
      const { data } = await supabase.from('driver_profiles').select('*').eq('user_id', u.user!.id).maybeSingle(); 
      return data; 
    } 
  });

  async function toggle() {
    setErr('');
    const currentOnline = dp.data?.duty_status === 'online';
    const next = currentOnline ? 'offline' : 'online';
    setToggling(true);

    try {
      let lat = dp.data?.latitude || 0;
      let lng = dp.data?.longitude || 0;

      // 1. अगर ऑनलाइन जाना है, तभी तुरंत लोकेशन लें (30 सेकंड की रीसेंट लोकेशन इस्तेमाल करके सुपरफ़ास्ट)
      if (next === 'online') {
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
        // तुरंत रिफ़्रेश करें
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

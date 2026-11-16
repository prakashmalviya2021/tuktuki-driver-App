import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { Pencil, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppMode } from '@/lib/mode';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { profileSaveSchema, isPhoneLogin, type ProfileSave as ProfileEdit } from '@/lib/profile-rules';
import { updateMyProfile } from '@/lib/profile.functions';
import { ProfileAvatar, ChangePassword } from '@/components/profile-extras';
import { DriverUpiCard } from '@/components/trip-extras';
import { DocReupload } from '@/components/doc-reupload';

export const Route = createFileRoute('/_authenticated/app/profile')({
  head: () => ({ meta: [
    { title: 'My Profile | Tuktuki' },
    { name: 'description', content: 'Manage your Tuktuki name, mobile number and emergency contact.' },
    { property: 'og:title', content: 'My Profile | Tuktuki' },
    { property: 'og:description', content: 'Manage your Tuktuki profile and vehicle details.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const saveProfile = useServerFn(updateMyProfile);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [values, setValues] = useState<ProfileEdit>({ first_name: '', last_name: '', phone: '', emergency_phone: '' });
  const q = useQuery({ queryKey: ['my-profile'], queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error('Sign in to view your profile.');
    const id = u.user.id;
    const [p, d] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
      supabase.from('driver_profiles').select('*').eq('user_id', id).maybeSingle(),
    ]);
    if (p.error || d.error) throw new Error('Unable to load profile.');
    const email = u.user.email ?? '';
    return { driver: Boolean(d.data), p: p.data, d: d.data, phoneLogin: isPhoneLogin(u.user.email), email: email.endsWith('@tuktuki.local') ? '—' : email };
  } });
  const x = q.data;
  const { mode, setMode } = useAppMode(x?.driver);
  const row = (label: string, value?: string | number | null) => <div className="list-row"><span className="muted">{label}</span><strong>{value || '—'}</strong></div>;

  function edit() {
    if (!x?.p) return;
    setValues({ first_name: x.p.first_name, last_name: x.p.last_name, phone: isPhoneLogin(`${x.p.phone}@tuktuki.local`) && x.phoneLogin ? x.p.phone : '', emergency_phone: x.p.emergency_phone ?? '' });
    setError(''); setSuccess(''); setEditing(true);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setSuccess('');
    const parsed = profileSaveSchema.safeParse(values);
    if (!parsed.success || (x?.phoneLogin && !parsed.data.phone)) {
      setError(t('Enter first and last name, a 10-digit mobile number, and a valid emergency number or leave it blank.', 'नाम और उपनाम भरें, मोबाइल में 10 अंक डालें; आपातकालीन नंबर में 10 अंक डालें या खाली छोड़ें।'));
      return;
    }
    setSaving(true);
    try {
      const result = await saveProfile({ data: parsed.data });
      if (!result.saved) {
        setError(result.error === 'duplicate_mobile'
          ? t('This mobile number is already registered. Please use another number.', 'यह मोबाइल नंबर पहले से रजिस्टर है। कृपया दूसरा नंबर डालें।')
          : t('Profile could not be saved. Please try again.', 'प्रोफ़ाइल सेव नहीं हुई। कृपया फिर कोशिश करें।'));
        return;
      }
      await qc.invalidateQueries({ queryKey: ['my-profile'] });
      setEditing(false);
      setSuccess(t('Profile saved.', 'प्रोफ़ाइल सेव हो गई।'));
    } catch {
      setError(t('Profile could not be saved. Please try again.', 'प्रोफ़ाइल सेव नहीं हुई। कृपया फिर कोशिश करें।'));
    } finally { setSaving(false); }
  }
  async function become() {
    setBusy(true);
    const { error: becomeError } = await supabase.rpc('become_driver');
    setBusy(false);
    if (becomeError) { setError(t('Could not switch to driver. Please try again.', 'ड्राइवर मोड नहीं जुड़ा। फिर कोशिश करें।')); return; }
    void qc.invalidateQueries({ queryKey: ['my-profile'] });
    void qc.invalidateQueries({ queryKey: ['me-roles'] });
    setMode('driver');
  }
  return <section className="app-page">
    <h1>{t('My Profile', 'मेरी प्रोफ़ाइल')}</h1>
    {x?.p && <ProfileAvatar userId={x.p.id} path={x.p.photo_path} name={`${x.p.first_name} ${x.p.last_name}`} onSaved={() => void qc.invalidateQueries({ queryKey: ['my-profile'] })} />}
    <div className="panel">{x?.driver ? <>
      <p className="muted">{t('Switch mode with the same number', 'एक ही नंबर से मोड बदलें')}</p>
      <div className="mode-switch">{(['rider', 'driver'] as const).map(m => <Button key={m} variant={mode === m ? 'default' : 'outline'} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'rider' ? t('🚶 Rider mode', '🚶 सवारी मोड') : t('🛺 Driver mode', '🛺 ड्राइवर मोड')}</Button>)}</div>
    </> : <>
      <p>{t('Want to earn? Become a driver with this same number.', 'कमाना चाहते हैं? इसी नंबर से ड्राइवर बनें।')}</p>
      <Button disabled={busy || !x} onClick={become}>{t('Become a driver', 'ड्राइवर बनें')}</Button>
      <p className="muted small">{t('Admin will verify your vehicle documents before you can go online.', 'ऑनलाइन होने से पहले एडमिन आपके दस्तावेज़ जाँचेगा।')}</p>
    </>}</div>
    {q.isPending && <p role="status">{t('Loading profile…', 'प्रोफ़ाइल खुल रही है…')}</p>}
    {q.isError && <p className="form-error" role="alert">{t('Unable to load profile. Please try again.', 'प्रोफ़ाइल नहीं खुली। फिर कोशिश करें।')}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {success && <p className="text-primary" role="status">{success}</p>}
    <div className="panel">{editing ? <form onSubmit={submit} className="signup-fields" noValidate>
      {([
        ['first_name', t('First name', 'नाम')], ['last_name', t('Last name', 'उपनाम')],
        ['phone', t('Mobile', 'मोबाइल')], ['emergency_phone', t('Emergency mobile', 'आपातकालीन मोबाइल')],
      ] as const).filter(([key]) => key !== 'phone' || x?.phoneLogin).map(([key, label]) => <label className="field" key={key} htmlFor={`profile-${key}`}>
        {label}<Input id={`profile-${key}`} type={key.includes('phone') ? 'tel' : 'text'} inputMode={key.includes('phone') ? 'numeric' : 'text'} autoComplete={key === 'phone' ? 'tel-national' : key === 'first_name' ? 'given-name' : key === 'last_name' ? 'family-name' : 'off'} maxLength={key.includes('phone') ? 10 : 100} required={key === 'first_name' || key === 'phone'} value={values[key]} disabled={saving} onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); setError(''); }} />
      </label>)}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={saving}><Save size={16} />{saving ? t('Saving…', 'सेव हो रहा है…') : t('Save changes', 'बदलाव सेव करें')}</Button><Button type="button" variant="outline" disabled={saving} onClick={() => { setEditing(false); setError(''); }}><X size={16} />{t('Cancel', 'रद्द करें')}</Button></div>
    </form> : <>
      <div className="flex justify-end"><Button variant="outline" onClick={edit} disabled={!x?.p}><Pencil size={16} />{t('Edit profile', 'प्रोफ़ाइल बदलें')}</Button></div>
      {row(t('Name', 'नाम'), x ? `${x.p?.first_name ?? ''} ${x.p?.last_name ?? ''}`.trim() : '')}
      {row(t('Email', 'ईमेल'), x?.email)}{row(t('Mobile', 'मोबाइल'), x?.p?.phone)}{row(t('Emergency mobile', 'आपातकालीन मोबाइल'), x?.p?.emergency_phone)}
    </>}</div>
    {x?.d && <><h2>{t('Vehicle credentials', 'वाहन विवरण')}</h2><div className="panel">
      {row(t('Category', 'श्रेणी'), x.d.vehicle_category)}{row(t('Make / model', 'कंपनी / मॉडल'), [x.d.vehicle_make, x.d.vehicle_model].filter(Boolean).join(' '))}
      {row(t('Vehicle number', 'गाड़ी नंबर'), x.d.vehicle_number)}{row(t('Fuel', 'ईंधन'), x.d.fuel_type)}{row(t('Registration year', 'रजिस्ट्रेशन वर्ष'), x.d.registration_year)}{row(t('Verification', 'सत्यापन'), x.d.is_verified ? t('Verified', 'सत्यापित') : t('Pending', 'बाकी'))}
    </div></>}
    {x?.p && x.driver && <DriverUpiCard userId={x.p.id} name={`${x.p.first_name} ${x.p.last_name}`} />}{x?.p && x.driver && <DocReupload userId={x.p.id} />}
    {x?.p && <ChangePassword phone={x.p.phone} />}
  </section>;
}

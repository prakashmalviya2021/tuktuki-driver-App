import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { Pencil, Save, X, LogOut, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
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
  const router = useRouter();
  const qc = useQueryClient();
  const saveProfile = useServerFn(updateMyProfile);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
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

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
      window.location.href = '/auth';
    } catch {
      setLoggingOut(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setDeleteError('');
    try {
      const { error: rpcError } = await supabase.rpc('delete_my_account');
      if (rpcError) throw rpcError;
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
      window.location.href = '/';
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error';
      setDeleteError(message || t('Failed to delete account. Please try again.', 'अकाउंट नहीं हटाया जा सका। कृपया पुनः प्रयास करें।'));
      setDeleting(false);
    }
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

    {x?.p && x.driver && <DriverUpiCard userId={x.p.id} name={`${x.p.first_name} ${x.p.last_name}`} />}
    {x?.p && x.driver && <DocReupload userId={x.p.id} />}
    {x?.p && <ChangePassword phone={x.p.phone} />}

    {/* लॉग आउट सेक्शन */}
    <div className="panel" style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <strong>{t('Log out of account', 'खाते से लॉग आउट करें')}</strong>
        <p className="muted small" style={{ margin: '0.25rem 0 0' }}>{t('Switch accounts or sign in later.', 'दूसरे नंबर से लॉग इन करने के लिए यहाँ से लॉग आउट करें।')}</p>
      </div>
      <Button variant="outline" onClick={handleLogout} disabled={loggingOut}>
        {loggingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
        {t('Log out', 'लॉग आउट')}
      </Button>
    </div>

    {/* अकाउंट डिलीट सेक्शन */}
    <div className="panel" style={{ marginTop: '1rem', borderColor: 'hsl(var(--destructive) / 0.3)', background: 'hsl(var(--destructive) / 0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
        <AlertTriangle size={20} className="text-destructive" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div style={{ flex: 1 }}>
          <strong className="text-destructive">{t('Delete Account', 'खाता हमेशा के लिए हटाएं')}</strong>
          <p className="muted small" style={{ margin: '0.25rem 0 0.75rem' }}>
            {t('Once deleted, all your profile data, uploaded documents, and wallet records will be permanently removed.', 'खाता डिलीट होने पर आपकी प्रोफ़ाइल, अपलोड किए गए सभी दस्तावेज़ और डेटा हमेशा के लिए मिट जाएँगे।')}
          </p>

          {deleteError && <p className="form-error" role="alert" style={{ marginBottom: '0.5rem' }}>{deleteError}</p>}

          {!confirmDelete ? (
            <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={16} />
              {t('Delete My Account', 'मेरा खाता डिलीट करें')}
            </Button>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <span className="small text-destructive" style={{ fontWeight: 600 }}>
                {t('Are you sure? This cannot be undone.', 'क्या आप वाकई खाता हटाना चाहते हैं? यह वापस नहीं हो सकता।')}
              </span>
              <Button variant="destructive" size="sm" onClick={handleDeleteAccount} disabled={deleting}>
                {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {t('Yes, Delete Permanently', 'हाँ, हमेशा के लिए हटाएं')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => { setConfirmDelete(false); setDeleteError(''); }} disabled={deleting}>
                {t('Cancel', 'रद्द करें')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  </section>;
}

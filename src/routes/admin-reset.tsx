import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/admin-reset')({
  head: () => ({ meta: [{ title: 'Set new admin password · Tuktuki' }, { name: 'description', content: 'Choose a new password for your Tuktuki admin account.' }, { property: 'og:title', content: 'Tuktuki admin password reset' }, { property: 'og:description', content: 'Choose a new password for your Tuktuki admin account.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminReset,
});

function AdminReset() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY' || s) setReady(true); });
    void supabase.auth.getSession().then(({ data: d }) => { if (d.session) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    if (pw.length < 8) return setError(t('Use at least 8 characters.', 'कम से कम 8 अक्षर रखें।'));
    if (pw !== pw2) return setError(t('Passwords do not match.', 'दोनों पासवर्ड एक जैसे नहीं हैं।'));
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(err.message);
    await navigate({ to: '/admin' });
  }
  return <main className="auth-page"><h1>{t('Set new admin password', 'नया एडमिन पासवर्ड')}</h1>
    {!ready ? <p>{t('Open this page from the reset link in your email.', 'यह पेज ईमेल के रीसेट लिंक से खोलें।')}</p> :
    <form onSubmit={submit} className="signup-fields">
      <label className="field"><span>{t('New password', 'नया पासवर्ड')}</span><input type="password" autoComplete="new-password" required value={pw} onChange={e => setPw(e.target.value)} /></label>
      <label className="field"><span>{t('Confirm password', 'पासवर्ड दोबारा')}</span><input type="password" autoComplete="new-password" required value={pw2} onChange={e => setPw2(e.target.value)} /></label>
      {error && <div role="alert" className="form-error">{error}</div>}
      <Button disabled={busy} size="lg">{busy ? <Loader2 className="animate-spin" /> : <KeyRound />}{t('Save password', 'पासवर्ड सेव करें')}</Button>
    </form>}
  </main>;
}

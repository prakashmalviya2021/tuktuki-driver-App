import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { phoneEmail } from '@/lib/signup-rules';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/auth')({
  validateSearch: (s: Record<string, unknown>) => ({
    // डिफ़ॉल्ट केवल 'driver' रहेगा
    role: s['role'] === 'rider' ? ('rider' as const) : ('driver' as const),
  }),
  head: () => ({
    meta: [
      { title: 'Driver Sign in · Tuktuki' },
      { name: 'description', content: 'Sign in to Tuktuki Driver app with your mobile number and password.' },
      { property: 'og:title', content: 'Driver Sign in · Tuktuki' },
      { property: 'og:description', content: 'Start your duty on Tuktuki.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: phoneEmail(phone),
        password,
      });
      if (authError) throw authError;

      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) throw new Error('Please try signing in again.');

            // ड्राइवर प्रोफ़ाइल की जाँच: यदि प्रोफ़ाइल नहीं है या अधूरी है, तो सीधे गाड़ी व दस्तावेज़ फ़ॉर्म पर भेजें
      const { data: dp } = await supabase
        .from('driver_profiles')
        .select('terms_accepted')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (!dp || !dp.terms_accepted) {
        await navigate({ to: '/signup/$role', params: { role: 'driver' } });
      } else {
        await navigate({ to: '/app' });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Unable to sign in.', 'लॉग इन नहीं हो सका।'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <span className="eyebrow">{t('DRIVER SIGN IN', 'ड्राइवर लॉगिन')}</span>
      <h1>{t('Start your duty.', 'ड्यूटी शुरू करें।')}</h1>
      
      <form onSubmit={submit} className="signup-fields">
        <label className="field">
          <span>{t('Mobile number', 'मोबाइल नंबर')}</span>
          <input
            type="tel"
            autoComplete="username"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile"
          />
        </label>
        
        <label className="field">
          <span>{t('Password', 'पासवर्ड')}</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <Link to="/forgot-password" className="muted small">
          {t('Forgot password?', 'पासवर्ड भूल गए?')}
        </Link>

        {error && <div role="alert" className="form-error">{error}</div>}

        <Button disabled={busy} size="lg">
          {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          {t('Sign in as Driver', 'ड्राइवर लॉगिन')}
        </Button>
      </form>

      <Link to="/signup/$role" params={{ role: 'driver' }} className="register-card">
        <span>{t("New driver? Register vehicle & join", 'नए ड्राइवर? गाड़ी जोड़ें व रजिस्टर करें')}</span>
        <ArrowRight />
      </Link>
    </main>
  );
}

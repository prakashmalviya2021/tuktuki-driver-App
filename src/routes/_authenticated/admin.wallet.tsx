import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/language';
import { adminTopupWallet } from '@/lib/account.functions';

export const Route = createFileRoute('/_authenticated/admin/wallet')({
  head: () => ({ meta: [
    { title: 'Wallet Recharge | Tuktuki' },
    { name: 'description', content: 'Recharge Tuktuki driver wallets.' },
    { property: 'og:title', content: 'Wallet Recharge | Tuktuki' },
    { property: 'og:description', content: 'Recharge Tuktuki driver wallets.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: WalletAdmin,
});

function WalletAdmin() {
  const { t } = useLanguage();
  const topup = useServerFn(adminTopupWallet);
  const [phone, setPhone] = useState(''); const [amt, setAmt] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg(''); setErr('');
    if (!/^\d{10}$/.test(phone) || !(Number(amt) > 0)) return setErr(t('Enter a 10-digit mobile and amount.', '10 अंकों का मोबाइल और राशि डालें।'));
    setBusy(true);
    try {
      const r = await topup({ data: { phone, amount: Number(amt) } });
      setMsg(t(`✅ ₹${amt} added. New balance ₹${r.balance}`, `✅ ₹${amt} जुड़ गए। नया बैलेंस ₹${r.balance}`)); setAmt('');
    } catch (x) { setErr(x instanceof Error ? x.message : 'Failed'); }
    finally { setBusy(false); }
  }
  return <section className="app-page"><h1>{t('Driver wallet recharge', 'ड्राइवर वॉलेट रिचार्ज')}</h1>
    <form onSubmit={submit} className="panel signup-fields">
      <label className="field"><span>{t('Driver mobile', 'ड्राइवर मोबाइल')}</span><input type="tel" inputMode="numeric" maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ''))} /></label>
      <label className="field"><span>{t('Amount ₹', 'राशि ₹')}</span><input type="number" min={1} value={amt} onChange={e => setAmt(e.target.value)} /></label>
      {err && <p role="alert" className="form-error">{err}</p>}{msg && <p role="status" className="text-primary">{msg}</p>}
      <Button disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Plus />}{t('Recharge wallet', 'वॉलेट रिचार्ज करें')}</Button>
    </form>
    <p className="muted small">{t('Commission set in Fares is deducted from the driver wallet after each completed ride (0% = no deduction).', 'हर पूरी राइड के बाद किराया पेज में तय कमीशन ड्राइवर वॉलेट से कटता है (0% = कोई कटौती नहीं)।')}</p>
  </section>;
}

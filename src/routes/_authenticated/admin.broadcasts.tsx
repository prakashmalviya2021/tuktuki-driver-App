import { createFileRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/_authenticated/admin/broadcasts')({
  head: () => ({ meta: [{ title: 'Announcements · Tuktuki admin' }, { name: 'description', content: 'Send in-app announcements to Tuktuki riders and drivers.' }, { property: 'og:title', content: 'Tuktuki announcements' }, { property: 'og:description', content: 'Send in-app announcements to riders and drivers.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminBroadcasts,
});

function AdminBroadcasts() {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState('both');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const q = useQuery({ queryKey: ['admin-broadcasts'], queryFn: async () => { const { data, error: e } = await supabase.from('broadcasts').select('*').order('created_at', { ascending: false }); if (e) throw e; return data; } });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-broadcasts'] });
  async function send(e: FormEvent) {
    e.preventDefault(); setError(''); setOk('');
    if (!message.trim()) return setError(t('Write a message.', 'संदेश लिखें।'));
    setBusy(true);
    const { error: err } = await supabase.from('broadcasts').insert({ message: message.trim(), audience });
    setBusy(false);
    if (err) return setError(t('Could not send. Try again.', 'नहीं भेजा जा सका। फिर कोशिश करें।'));
    setMessage(''); setOk(t('Announcement is live.', 'घोषणा लाइव हो गई।')); void refresh();
  }
  async function toggle(id: string, is_active: boolean) { await supabase.from('broadcasts').update({ is_active }).eq('id', id); void refresh(); }
  async function remove(id: string) { if (!confirm(t('Delete this announcement?', 'यह घोषणा हटाएँ?'))) return; await supabase.from('broadcasts').delete().eq('id', id); void refresh(); }
  const aud = (a: string) => a === 'driver' ? t('Drivers', 'ड्राइवर') : a === 'rider' ? t('Riders', 'सवारी') : t('Everyone', 'सभी');
  return <section className="grid gap-6">
    <h1>{t('Announcements', 'घोषणा')}</h1>
    <form onSubmit={send} className="signup-fields">
      <label className="field"><span>{t('Message', 'संदेश')}</span><textarea rows={3} maxLength={500} value={message} onChange={e => setMessage(e.target.value)} /></label>
      <label className="field"><span>{t('Send to', 'किसे भेजें')}</span><select value={audience} onChange={e => setAudience(e.target.value)}><option value="both">{aud('both')}</option><option value="driver">{aud('driver')}</option><option value="rider">{aud('rider')}</option></select></label>
      {error && <div role="alert" className="form-error">{error}</div>}{ok && <div role="status" className="form-success">{ok}</div>}
      <Button disabled={busy} size="lg">{busy ? <Loader2 className="animate-spin" /> : <Send />}{busy ? t('Sending...', 'भेज रहे हैं...') : t('Send', 'भेजें')}</Button>
    </form>
    <div className="grid gap-3">{(q.data ?? []).map(b => <div key={b.id} className="broadcast-item"><p><strong>{aud(b.audience)}:</strong> {b.message}</p>
      <label className="text-sm"><input type="checkbox" checked={b.is_active} onChange={e => void toggle(b.id, e.target.checked)} /> {b.is_active ? t('ON', 'चालू') : t('OFF', 'बंद')}</label>
      <button type="button" aria-label={t('Delete', 'हटाएँ')} onClick={() => void remove(b.id)}><Trash2 size={16} /></button></div>)}</div>
  </section>;
}

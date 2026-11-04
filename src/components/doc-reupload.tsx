import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { compressImage } from '@/lib/image-compress';

const types = ['RC', 'Driving License', 'Insurance', 'Aadhaar', 'PAN', 'Fitness', 'Permit'] as const;
type DocType = (typeof types)[number];

export function DocReupload({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const docs = useQuery({ queryKey: ['my-docs', userId], queryFn: async () => { const { data, error } = await supabase.from('driver_documents').select('id,document_type,status,rejection_reason').eq('driver_id', userId); if (error) throw error; return data; } });
  const [type, setType] = useState<DocType>('RC');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    if (!file) return;
    setBusy(true); setMsg(null);
    try {
      const small = await compressImage(file, 1600, 0.8);
      const path = `${userId}/reupload/${crypto.randomUUID()}.${small.name.split('.').pop()?.toLowerCase() ?? 'jpg'}`;
      const up = await supabase.storage.from('driver-documents').upload(path, small);
      if (up.error) throw up.error;
      const existing = docs.data?.find(d => d.document_type === type);
      const { error } = existing
        ? await supabase.from('driver_documents').update({ file_url: path, status: 'pending', rejection_reason: null }).eq('id', existing.id)
        : await supabase.from('driver_documents').insert({ driver_id: userId, document_type: type, file_url: path, status: 'pending' });
      if (error) throw error;
      setMsg({ ok: true, text: t('Saved. Sent to admin for approval.', 'सेव हो गया। एडमिन की मंज़ूरी के लिए भेजा गया।') });
      setFile(null); void docs.refetch();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : t('Upload failed', 'अपलोड नहीं हुआ') });
    } finally { setBusy(false); }
  }
  return <div className="panel">
    <strong>{t('Update documents / vehicle', 'दस्तावेज़ / गाड़ी अपडेट करें')}</strong>
    {docs.data?.map(d => <span key={d.id} className="muted">{d.document_type}: {d.status}{d.rejection_reason ? ` — ${d.rejection_reason}` : ''}</span>)}
    <label className="field"><span>{t('Document', 'दस्तावेज़')}</span><select value={type} onChange={e => setType(e.target.value as DocType)}>{types.map(x => <option key={x}>{x}</option>)}</select></label>
    <label className="field"><span>{t('Photo', 'फ़ोटो')}</span><input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
    <Button disabled={!file || busy} onClick={save}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}{busy ? t('Saving…', 'सेव हो रहा है…') : t('Save', 'सेव करें')}</Button>
    {msg && <p className={msg.ok ? 'form-note' : 'form-error'}>{msg.text}</p>}
  </div>;
}

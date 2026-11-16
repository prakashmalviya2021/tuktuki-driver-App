import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Upload, Car, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { compressImage } from '@/lib/image-compress';

const docTypes = ['RC', 'Driving License', 'Insurance', 'Aadhaar', 'PAN', 'Fitness', 'Permit'] as const;
type DocType = (typeof docTypes)[number];

const categories = [
  { id: 'bike', hi: 'बाइक / ई-बाइक', en: 'Bike / E-bike' },
  { id: 'auto', hi: 'ई-रिक्शा / रिक्शा', en: 'E-rickshaw / Auto' },
  { id: 'car', hi: 'टैक्सी / कार', en: 'Taxi / Car' },
  { id: 'loading', hi: 'लोडिंग वाहन', en: 'Loading Vehicle' },
];

export function DocReupload({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const qc = useQueryClient();

  const driverQuery = useQuery({
    queryKey: ['driver-profile', userId],
    queryFn: async () => {
      const { data } = await supabase.from('driver_profiles').select('*').eq('user_id', userId).maybeSingle();
      return data;
    },
  });

  const docs = useQuery({
    queryKey: ['my-docs', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('driver_documents').select('id,document_type,status,rejection_reason').eq('driver_id', userId);
      if (error) throw error;
      return data;
    },
  });

  const [category, setCategory] = useState('auto');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [regYear, setRegYear] = useState(new Date().getFullYear().toString());
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [vehicleMsg, setVehicleMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [type, setType] = useState<DocType>('RC');
  const [file, setFile] = useState<File | null>(null);
  const [busyDoc, setBusyDoc] = useState(false);
  const [docMsg, setDocMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const d = driverQuery.data;
  const hasVehicle = Boolean(d?.vehicle_number && d?.vehicle_category);

  async function saveVehicleInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!vehicleNumber.trim()) {
      setVehicleMsg({ ok: false, text: t('Enter vehicle number', 'गाड़ी का नंबर भरें') });
      return;
    }
    setSavingVehicle(true);
    setVehicleMsg(null);
    try {
      const { error } = await supabase.from('driver_profiles').update({
        vehicle_category: category,
        vehicle_number: vehicleNumber.trim().toUpperCase(),
        vehicle_make: make.trim() || null,
        vehicle_model: model.trim() || null,
        registration_year: parseInt(regYear, 10) || null,
      }).eq('user_id', userId);

      if (error) throw error;
      setVehicleMsg({ ok: true, text: t('Vehicle details saved successfully!', 'गाड़ी की जानकारी सेव हो गई!') });
      void qc.invalidateQueries({ queryKey: ['driver-profile', userId] });
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
    } catch (err) {
      setVehicleMsg({ ok: false, text: err instanceof Error ? err.message : t('Save failed', 'सेव नहीं हुआ') });
    } finally {
      setSavingVehicle(false);
    }
  }

  async function saveDoc() {
    if (!file) return;
    setBusyDoc(true);
    setDocMsg(null);
    try {
      const small = await compressImage(file, 1600, 0.8);
      const ext = small.name.split('.').pop()?.toLowerCase() ?? 'jpg';
      const path = `${userId}/reupload/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('driver-documents').upload(path, small);
      if (up.error) throw up.error;

      const existing = docs.data?.find((x) => x.document_type === type);
      const { error } = existing
        ? await supabase.from('driver_documents').update({ file_url: path, status: 'pending', rejection_reason: null }).eq('id', existing.id)
        : await supabase.from('driver_documents').insert({ driver_id: userId, document_type: type, file_url: path, status: 'pending' });

      if (error) throw error;
      setDocMsg({ ok: true, text: t('Document uploaded! Sent to admin for approval.', 'कागज़ात अपलोड हो गया! एडमिन की मंज़ूरी के लिए भेजा गया।') });
      setFile(null);
      void docs.refetch();
    } catch (e) {
      setDocMsg({ ok: false, text: e instanceof Error ? e.message : t('Upload failed', 'अपलोड नहीं हुआ') });
    } finally {
      setBusyDoc(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="panel">
        <div className="flex items-center gap-2 mb-2">
          <Car size={20} className="text-primary" />
          <strong>{t('Vehicle details', 'गाड़ी की जानकारी')}</strong>
        </div>

        {hasVehicle ? (
          <div className="text-sm space-y-1 mb-3">
            <p className="text-emerald-600 font-medium flex items-center gap-1">
              <CheckCircle size={15} /> {t('Vehicle registered:', 'दर्ज गाड़ी:')} {d?.vehicle_number} ({d?.vehicle_category})
            </p>
            <p className="muted">{[d?.vehicle_make, d?.vehicle_model].filter(Boolean).join(' ')}</p>
          </div>
        ) : (
          <p className="text-sm text-amber-600 mb-3">
            ⚠️ {t('Please enter vehicle details to start driving.', 'सवारी से ड्राइवर बनने के लिए पहले अपनी गाड़ी की जानकारी भरें।')}
          </p>
        )}

        <form onSubmit={saveVehicleInfo} className="space-y-3">
          <label className="field">
            <span>{t('Vehicle category', 'गाड़ी की श्रेणी')} *</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{t(c.en, c.hi)}</option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>{t('Vehicle plate number', 'गाड़ी नंबर (उदा. MP 09 AB 1234)')} *</span>
            <Input
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="MP09AB1234"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="field">
              <span>{t('Company / Make', 'कंपनी')}</span>
              <Input value={make} onChange={(e) => setMake(e.target.value)} placeholder="उदा. Bajaj, Hero" />
            </label>
            <label className="field">
              <span>{t('Model', 'मॉडल')}</span>
              <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="उदा. Compact, Splendor" />
            </label>
          </div>

          <label className="field">
            <span>{t('Registration Year', 'रजिस्ट्रेशन वर्ष')}</span>
            <Input
              type="number"
              value={regYear}
              onChange={(e) => setRegYear(e.target.value)}
              min="2010"
              max={new Date().getFullYear().toString()}
            />
          </label>

          <Button type="submit" disabled={savingVehicle}>
            {savingVehicle ? <Loader2 size={16} className="animate-spin" /> : null}
            {t('Save vehicle info', 'गाड़ी की जानकारी सेव करें')}
          </Button>

          {vehicleMsg && (
            <p className={vehicleMsg.ok ? 'form-note text-emerald-600' : 'form-error'}>{vehicleMsg.text}</p>
          )}
        </form>
      </div>

      <div className="panel">
        <strong>{t('Upload Documents for Verification', 'सत्यापन के लिए कागज़ात अपलोड करें')}</strong>
        <p className="muted text-xs mb-2">{t('Admin will verify RC, Driving License and Aadhaar.', 'एडमिन आपकी RC, ड्राइविंग लाइसेंस और आधार की जाँच करेगा।')}</p>

        {docs.data && docs.data.length > 0 && (
          <div className="space-y-1 mb-3">
            {docs.data.map((doc) => (
              <div key={doc.id} className="text-xs flex justify-between border-b py-1">
                <span>{doc.document_type}</span>
                <span className={doc.status === 'approved' ? 'text-emerald-600' : doc.status === 'rejected' ? 'text-red-500' : 'text-amber-600'}>
                  {doc.status === 'approved' ? 'सत्यापित (Approved)' : doc.status === 'rejected' ? `खारिज: ${doc.rejection_reason}` : 'जाँच बाकी (Pending)'}
                </span>
              </div>
            ))}
          </div>
        )}

        <label className="field">
          <span>{t('Document Type', 'कागज़ात का प्रकार')}</span>
          <select value={type} onChange={(e) => setType(e.target.value as DocType)}>
            {docTypes.map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('Document Photo', 'कागज़ात की साफ़ फ़ोटो')}</span>
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>

        <Button disabled={!file || busyDoc} onClick={saveDoc}>
          {busyDoc ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          {busyDoc ? t('Saving…', 'सेव हो रहा है…') : t('Upload document', 'कागज़ात अपलोड करें')}
        </Button>

        {docMsg && <p className={docMsg.ok ? 'form-note text-emerald-600' : 'form-error'}>{docMsg.text}</p>}
      </div>
    </div>
  );
}

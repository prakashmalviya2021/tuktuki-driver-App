import { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Loader2, Upload, CheckCircle2, ShieldCheck, Car, Pencil, 
  X, Fuel, Calendar, FileText, Image as ImageIcon 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { compressImage } from '@/lib/image-compress';

// 233 गाड़ियों का संपूर्ण कैटलॉग
const VEHICLE_CATALOG: Record<string, Record<string, string[]>> = {
  bike: {
    "Hero Motocorp": [
      "Splendor Plus", "Splendor Plus XTEC", "Splendor Pro", "Super Splendor", "Super Splendor XTEC",
      "HF Deluxe", "HF 100", "Passion Pro", "Passion XTEC", "Passion Plus", "Glamour", "Glamour XTEC",
      "Xtreme 125R", "Xtreme 160R 4V", "Xtreme 200S 4V", "Xpulse 200 4V", "Xpulse 200T 4V", "Mavrick 440",
      "Karizma XMR", "Pleasure Plus", "Pleasure Plus XTEC", "Destini 125", "Destini Prime", "Xoom 110",
      "Vida V1 Plus", "Vida V1 Pro", "Vida V1 Lite"
    ],
    "Bajaj Auto": [
      "Pulsar 125", "Pulsar NS125", "Pulsar 150", "Pulsar NS160", "Pulsar N160", "Pulsar N150",
      "Pulsar NS200", "Pulsar RS200", "Pulsar N250", "Pulsar F250", "Pulsar NS400Z", "Platina 100",
      "Platina 110", "CT 110X", "CT 125X", "Avenger Street 160", "Avenger Cruise 220", "Dominar 250",
      "Dominar 400", "Freedom 125 (CNG)", "Chetak Premium", "Chetak Urbane", "Chetak 2901",
      "Discover 125", "Discover 150", "V15"
    ],
    "Honda": [
      "Activa 6G", "Activa 125", "Dio", "Dio 125", "Shine 100", "Shine 125", "SP 125", "SP 160",
      "Unicorn", "Hornet 2.0", "CB200X", "CB300F", "CB300R", "Hness CB350", "CB350RS", "CB350", "Livo"
    ],
    "TVS Motor": [
      "Jupiter 110", "Jupiter 125", "Ntorq 125", "Scooty Pep Plus", "Scooty Zest 110", "iQube Standard",
      "iQube S", "iQube ST", "TVS X", "XL100 Comfort", "XL100 Heavy Duty", "Radeon", "Sport", "Star City Plus",
      "Raider 125", "Apache RTR 160", "Apache RTR 160 4V", "Apache RTR 180", "Apache RTR 200 4V",
      "Apache RR 310", "Apache RTR 310", "Ronin"
    ],
    "Yamaha": [
      "YZF-R15 V4", "YZF-R15M", "R15S", "MT-15 V2", "FZ-S FI V4", "FZ-S FI V3", "FZ FI", "FZ-X",
      "Aerox 155", "RayZR 125 Fi Hybrid"
    ],
    "Suzuki": [
      "Access 125", "Burgman Street 125", "Avenis 125", "Gixxer 150", "Gixxer SF 150", "Gixxer 250",
      "Gixxer SF 250", "V-Strom SX 250"
    ],
    "Royal Enfield": [
      "Classic 350", "Bullet 350", "Hunter 350", "Meteor 350", "Himalayan 450", "Guerrilla 450",
      "Scram 411", "Interceptor 650", "Continental GT 650", "Super Meteor 650", "Shotgun 650"
    ],
    "Ola Electric": ["S1 Pro Gen 2", "S1 Air", "S1 X", "Roadster"],
    "Ather Energy": ["Ather 450X", "Ather 450S", "Rizta"],
    "Revolt Motors": ["RV400", "RV1"],
    "KTM": ["Duke 125", "Duke 200", "Duke 250", "Duke 390", "RC 200"],
    "Jawa": ["Jawa 350", "Jawa 42", "Jawa 42 Bobber"],
    "Yezdi": ["Roadster", "Scrambler", "Adventure"]
  },
  auto: {
    "Bajaj Auto": ["RE Compact", "RE E-Tec", "RE Optima"],
    "Piaggio": ["Ape City Plus", "Ape E-City FX"],
    "Mahindra": ["Treo Yaari", "E-Alfa Mini"],
    "TVS Motor": ["King Duramax", "King Deluxe"]
  },
  car: {
    "Maruti Suzuki": ["Dzire Tour S", "WagonR", "Ertiga Tour M", "Swift", "Celerio", "Alto K10", "Baleno", "Brezza", "Eeco", "Dzire"],
    "Tata": ["Tigor EV", "Tiago EV", "Tigor Tour", "Tiago", "Altroz", "Nexon", "Punch"],
    "Hyundai": ["Aura", "Grand i10 Nios", "Exter", "i20", "Venue"],
    "Honda": ["Amaze", "City"],
    "Toyota": ["Innova Crysta", "Innova Hycross", "Rumion"],
    "Mahindra": ["Bolero Neo", "Scorpio Classic"],
    "MG Motor": ["ZS EV", "Comet EV"],
    "Kia": ["Carens"],
    "Renault": ["Triber"]
  },
  loading: {
    "Tata": ["Ace Gold (Chota Hathi)", "Ace EV", "Intra V10", "Intra V30", "407 Gold SFC", "Yodha 2.0"],
    "Mahindra": ["Bolero Pik-Up FB", "Bolero Maxx Pik-Up", "Bolero Camper", "Jeeto Strong", "Zeo EV", "Treo Zor (3W)"],
    "Ashok Leyland": ["DOST Lite", "DOST Strong", "BADA DOST i2"],
    "Bajaj Auto": ["Maxima C (3W)", "Maxima XL (3W)"],
    "Piaggio": ["Ape Xtra LDX (3W)"],
    "Maruti Suzuki": ["Super Carry"]
  }
};

const CATEGORIES = [
  { id: 'bike', hi: 'बाइक / ई-बाइक', en: 'Bike / E-bike' },
  { id: 'auto', hi: 'ई-रिक्शा / ऑटो', en: 'E-rickshaw / Auto' },
  { id: 'car', hi: 'टैक्सी / कार', en: 'Taxi / Car' },
  { id: 'loading', hi: 'लोडिंग वाहन', en: 'Loading Vehicle' },
];

const FUEL_TYPES = [
  { id: 'petrol', hi: 'पेट्रोल (Petrol)', en: 'Petrol' },
  { id: 'diesel', hi: 'डीज़ल (Diesel)', en: 'Diesel' },
  { id: 'cng', hi: 'सीएनजी (CNG)', en: 'CNG' },
  { id: 'electric', hi: 'इलेक्ट्रिक (Electric)', en: 'Electric' },
];

export function DocReupload({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);

  const driverQuery = useQuery({
    queryKey: ['driver-profile', userId],
    queryFn: async () => {
      const { data } = await supabase.from('driver_profiles').select('*').eq('user_id', userId).maybeSingle();
      return data;
    },
  });

  const docsQuery = useQuery({
    queryKey: ['my-docs', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('driver_documents').select('*').eq('driver_id', userId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const d = driverQuery.data;
  const docs = docsQuery.data ?? [];

  // Form States
  const [category, setCategory] = useState<string>('bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [fuelType, setFuelType] = useState('petrol');
  const [selectedMake, setSelectedMake] = useState('');
  const [customMake, setCustomMake] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [regYear, setRegYear] = useState(new Date().getFullYear().toString());

  // Document Numbers & Expiries
  const [rcNumber, setRcNumber] = useState('');
  const [dlNumber, setDlNumber] = useState('');
  const [dlExpiry, setDlExpiry] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [fitnessExpiry, setFitnessExpiry] = useState('');
  const [permitExpiry, setPermitExpiry] = useState('');

  // Files Front & Back
  const [rcFront, setRcFront] = useState<File | null>(null);
  const [rcBack, setRcBack] = useState<File | null>(null);
  const [dlFront, setDlFront] = useState<File | null>(null);
  const [dlBack, setDlBack] = useState<File | null>(null);
  const [aadhaarFront, setAadhaarFront] = useState<File | null>(null);
  const [aadhaarBack, setAadhaarBack] = useState<File | null>(null);
  const [panFront, setPanFront] = useState<File | null>(null);
  const [panBack, setPanBack] = useState<File | null>(null);
  const [insuranceFront, setInsuranceFront] = useState<File | null>(null);
  const [insuranceBack, setInsuranceBack] = useState<File | null>(null);

  // Previews (Zero crop object-contain URLs)
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Populate existing data when loaded
  useEffect(() => {
    if (d) {
      setCategory(d.vehicle_category || 'bike');
      setVehicleNumber(d.vehicle_number || '');
      setFuelType(d.fuel_type || 'petrol');
      setRegYear(d.registration_year?.toString() || new Date().getFullYear().toString());

      const catList = VEHICLE_CATALOG[d.vehicle_category || 'bike'];
      if (d.vehicle_make && catList && catList[d.vehicle_make]) {
        setSelectedMake(d.vehicle_make);
        setSelectedModel(d.vehicle_model || '');
      } else if (d.vehicle_make) {
        setSelectedMake('other');
        setCustomMake(d.vehicle_make);
        setSelectedModel('other');
        setCustomModel(d.vehicle_model || '');
      }
    }

    if (docs.length > 0) {
      const rc = docs.find((x) => x.document_type === 'RC');
      if (rc) setRcNumber(rc.document_number || '');

      const dl = docs.find((x) => x.document_type === 'Driving License');
      if (dl) {
        setDlNumber(dl.document_number || '');
        setDlExpiry(dl.expiry_date || '');
      }

      const aadhaar = docs.find((x) => x.document_type === 'Aadhaar');
      if (aadhaar) setAadhaarNumber(aadhaar.document_number || '');

      const pan = docs.find((x) => x.document_type === 'PAN');
      if (pan) setPanNumber(pan.document_number || '');

      const ins = docs.find((x) => x.document_type === 'Insurance');
      if (ins) setInsuranceExpiry(ins.expiry_date || '');

      const fit = docs.find((x) => x.document_type === 'Fitness');
      if (fit) setFitnessExpiry(fit.expiry_date || '');

      const per = docs.find((x) => x.document_type === 'Permit');
      if (per) setPermitExpiry(per.expiry_date || '');
    }
  }, [d, docs]);

  const availableMakes = useMemo(() => {
    const list = VEHICLE_CATALOG[category];
    return list ? Object.keys(list) : [];
  }, [category]);

  const availableModels = useMemo(() => {
    if (!selectedMake || selectedMake === 'other') return [];
    return VEHICLE_CATALOG[category]?.[selectedMake] ?? [];
  }, [category, selectedMake]);

  const handleCategoryChange = (catId: string) => {
    setCategory(catId);
    setSelectedMake('');
    setCustomMake('');
    setSelectedModel('');
    setCustomModel('');
  };

  const handleMakeChange = (val: string) => {
    setSelectedMake(val);
    setSelectedModel('');
    setCustomModel('');
  };

  // Safe file preview handler with object-contain (zero cropping)
  const handleFileSelect = (key: string, file: File | null, setter: (f: File | null) => void) => {
    setter(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrls((prev) => ({ ...prev, [key]: url }));
    } else {
      setPreviewUrls((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  async function uploadFileSafe(file: File, prefix: string) {
    const small = await compressImage(file, 1600, 0.85);
    const ext = small.name.split('.').pop()?.toLowerCase() ?? 'jpg';
    const path = `${userId}/onboarding/${prefix}_${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from('driver-documents').upload(path, small);
    if (up.error) throw up.error;
    return path;
  }

    async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!vehicleNumber.trim()) {
      setMsg({ ok: false, text: t('Please enter vehicle number', 'गाड़ी नंबर दर्ज करें') });
      return;
    }

    const finalMake = selectedMake === 'other' ? customMake.trim() : selectedMake.trim();
    const finalModel = selectedModel === 'other' ? customModel.trim() : selectedModel.trim();

    if (!finalMake || !finalModel) {
      setMsg({ ok: false, text: t('Please select vehicle company and model', 'कंपनी और मॉडल चुनें') });
      return;
    }

    setSaving(true);
    setMsg(null);

    try {
      const parsedRegistrationYear = Number.parseInt(regYear, 10);
      if (!Number.isInteger(parsedRegistrationYear)) {
        throw new Error(t('Enter a valid registration year.', 'पंजीकरण का सही वर्ष दर्ज करें।'));
      }

      // 1. सभी दस्तावेज़ों की सूची तैयार करें
      const docList: Array<{
        document_type: string;
        document_number?: string | null;
        expiry_date?: string | null;
        file_url?: string | null;
      }> = [];

      const processDoc = async (
        docType: 'RC' | 'Driving License' | 'Aadhaar' | 'PAN' | 'Insurance' | 'Fitness' | 'Permit',
        docNum?: string,
        expDate?: string,
        frontFile?: File | null,
        backFile?: File | null
      ) => {
        const existing = docs.find((x) => x.document_type === docType);
        let frontPath = '';
        let backPath = '';

        if (existing?.file_url) {
          const parts = existing.file_url.split('|');
          frontPath = parts[0] || '';
          backPath = parts[1] || '';
        }

        if (frontFile) frontPath = await uploadFileSafe(frontFile, `${docType.toLowerCase()}_front`);
        if (backFile) backPath = await uploadFileSafe(backFile, `${docType.toLowerCase()}_back`);

        const combinedUrl = [frontPath, backPath].filter(Boolean).join('|') || null;

        if (!combinedUrl && !docNum && !expDate && !existing) return;

        docList.push({
          document_type: docType,
          document_number: docNum?.trim() || null,
          expiry_date: expDate || null,
          file_url: combinedUrl || existing?.file_url || null,
        });
      };

      // सभी दस्तावेज़ प्रोसेस करें
      await processDoc('RC', rcNumber, undefined, rcFront, rcBack);
      await processDoc('Driving License', dlNumber, dlExpiry, dlFront, dlBack);
      await processDoc('Aadhaar', aadhaarNumber, undefined, aadhaarFront, aadhaarBack);
      await processDoc('PAN', panNumber, undefined, panFront, panBack);
      await processDoc('Insurance', undefined, insuranceExpiry, insuranceFront, insuranceBack);
      if (fitnessExpiry) await processDoc('Fitness', undefined, fitnessExpiry);
      if (permitExpiry) await processDoc('Permit', undefined, permitExpiry);

      // 2. सुरक्षित सर्वर RPC कॉल करें
      const { error: rpcErr } = await supabase.rpc('update_driver_credentials', {
        p_vehicle_category: category,
        p_vehicle_number: vehicleNumber.trim().toUpperCase(),
        p_fuel_type: fuelType,
        p_vehicle_make: finalMake,
        p_vehicle_model: finalModel,
        p_registration_year: parsedRegistrationYear,
        p_documents: docList,
      });

      if (rpcErr) throw rpcErr;

      setMsg({ 
        ok: true, 
        text: t('Details & documents updated! Verification is in progress.', 'गाड़ी की जानकारी व कागज़ात सफलतापूर्वक सेव हो गए! सत्यापन की जाँच जारी है।') 
      });
      setIsEditing(false);
      void qc.invalidateQueries({ queryKey: ['driver-profile', userId] });
      void qc.invalidateQueries({ queryKey: ['my-docs', userId] });
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void docsQuery.refetch();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : t('Save failed', 'सेव नहीं हुआ') });
    } finally {
      setSaving(false);
    }
  }
  // File Upload Row component with non-cropping preview
  const DocUploadField = ({
    label,
    frontKey,
    backKey,
    frontFile,
    backFile,
    onFrontChange,
    onBackChange,
  }: {
    label: string;
    frontKey: string;
    backKey?: string;
    frontFile: File | null;
    backFile?: File | null;
    onFrontChange: (f: File | null) => void;
    onBackChange?: (f: File | null) => void;
  }) => (
    <div className="border rounded-lg p-2.5 bg-slate-50 space-y-2">
      <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
        <ImageIcon size={15} className="text-primary" /> {label}
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Front Photo */}
        <div className="border border-dashed rounded p-2 bg-white flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-slate-600 mb-1">
            {t('📷 Front Photo', '📷 सामने का फ़ोटो (Front)')}
          </span>
          <input
            type="file"
            accept="image/*"
            className="text-[11px] w-full"
            onChange={(e) => handleFileSelect(frontKey, e.target.files?.[0] ?? null, onFrontChange)}
          />
          {previewUrls[frontKey] && (
            <div className="mt-1.5 w-full max-h-32 rounded border bg-slate-100 flex items-center justify-center overflow-hidden p-1">
              <img
                src={previewUrls[frontKey]}
                alt="Front Preview"
                style={{ maxHeight: '120px', maxWidth: '100%', objectFit: 'contain' }}
              />
            </div>
          )}
        </div>

        {/* Back Photo */}
        {backKey && onBackChange && (
          <div className="border border-dashed rounded p-2 bg-white flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-slate-600 mb-1">
              {t('📷 Backside Photo', '📷 पीछे का फ़ोटो (Backside)')}
            </span>
            <input
              type="file"
              accept="image/*"
              className="text-[11px] w-full"
              onChange={(e) => handleFileSelect(backKey, e.target.files?.[0] ?? null, onBackChange)}
            />
            {previewUrls[backKey] && (
              <div className="mt-1.5 w-full max-h-32 rounded border bg-slate-100 flex items-center justify-center overflow-hidden p-1">
                <img
                  src={previewUrls[backKey]}
                  alt="Back Preview"
                  style={{ maxHeight: '120px', maxWidth: '100%', objectFit: 'contain' }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Read-Only Summary Card if not editing */}
      {!isEditing && (
        <div className="panel bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-2 pb-2 border-b">
            <strong className="text-sm flex items-center gap-2 text-slate-800">
              <Car size={18} className="text-primary" /> {t('Vehicle credentials', 'वाहन विवरण')}
            </strong>
            <Button size="sm" variant="outline" onClick={() => { setIsEditing(true); setMsg(null); }}>
              <Pencil size={14} className="mr-1" /> {t('Edit / Update', 'बदलें / एडिट करें')}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500 block">{t('Category', 'गाड़ी श्रेणी')}:</span>
              <strong className="text-slate-800">{d?.vehicle_category ? t(d.vehicle_category, d.vehicle_category) : '—'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">{t('Make / Model', 'कंपनी व मॉडल')}:</span>
              <strong className="text-slate-800">{[d?.vehicle_make, d?.vehicle_model].filter(Boolean).join(' ') || '—'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">{t('Vehicle Number', 'गाड़ी नंबर')}:</span>
              <strong className="text-slate-800 font-mono text-sm">{d?.vehicle_number || '—'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">{t('Fuel Type', 'ईंधन')}:</span>
              <strong className="text-slate-800 capitalize">{d?.fuel_type || '—'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">{t('Reg. Year', 'रजिस्ट्रेशन वर्ष')}:</span>
              <strong className="text-slate-800">{d?.registration_year || '—'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">{t('Status', 'सत्यापन स्थिति')}:</span>
              <span className={d?.is_verified ? 'text-emerald-700 font-semibold' : 'text-amber-600 font-semibold'}>
                {d?.is_verified ? t('✓ Verified (सत्यापित)', '✓ सत्यापित') : t('⏳ Pending Verification', '⏳ जाँच जारी')}
              </span>
            </div>
          </div>

          {/* Document Status Mini-List */}
          {docs.length > 0 && (
            <div className="mt-3 pt-2 border-t space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {t('Uploaded Documents:', 'अपलोड किए गए दस्तावेज़:')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex justify-between items-center text-[11px] bg-slate-50 px-2 py-1 rounded">
                    <span>{doc.document_type}</span>
                    <span className={doc.status === 'approved' ? 'text-emerald-600 font-semibold' : doc.status === 'rejected' ? 'text-red-500' : 'text-amber-600'}>
                      {doc.status === 'approved' ? '✓ पास' : doc.status === 'rejected' ? 'खारिज' : 'जाँच जारी'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Editable Form */}
      {isEditing && (
        <form onSubmit={handleSubmit} className="panel space-y-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center pb-2 border-b">
            <strong className="flex items-center gap-1.5 text-sm">
              <Car size={18} className="text-primary" /> {t('Driver & Vehicle Registration', 'गाड़ी व कागज़ात पंजीकरण')}
            </strong>
            <Button size="sm" variant="ghost" type="button" onClick={() => setIsEditing(false)}>
              <X size={16} /> {t('Cancel', 'रद्द करें')}
            </Button>
          </div>

          {/* 1. Category */}
          <label className="field">
            <span>{t('Vehicle Category', 'गाड़ी की श्रेणी')} *</span>
            <select value={category} onChange={(e) => handleCategoryChange(e.target.value)} className="w-full">
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{t(c.en, c.hi)}</option>
              ))}
            </select>
          </label>

          {/* 2. Vehicle Number */}
          <label className="field">
            <span>{t('Vehicle Number (e.g. MP 09 AB 1234)', 'गाड़ी नंबर (उदा. MP 09 AB 1234)')} *</span>
            <Input
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="MP09AB1234"
              required
            />
          </label>

          {/* 3. Fuel Type - Direct Under Vehicle Number */}
          <label className="field">
            <span className="flex items-center gap-1">
              <Fuel size={14} /> {t('Fuel Type', 'ईंधन का प्रकार')} *
            </span>
            <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="w-full">
              {FUEL_TYPES.map((f) => (
                <option key={f.id} value={f.id}>{t(f.en, f.hi)}</option>
              ))}
            </select>
          </label>

          {/* 4. Company & Model */}
          <div className="grid grid-cols-2 gap-2">
            <label className="field">
              <span>{t('Company / Make', 'कंपनी')} *</span>
              <select
                value={selectedMake}
                onChange={(e) => handleMakeChange(e.target.value)}
                className="w-full border rounded px-2 py-1.5 text-sm"
                required
              >
                <option value="">{t('-- Select Company --', '-- कंपनी चुनें --')}</option>
                {availableMakes.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                <option value="other">{t('Other / Not in list', 'अन्य (लिस्ट में नहीं है)')}</option>
              </select>
              {selectedMake === 'other' && (
                <Input
                  className="mt-1"
                  placeholder={t('Type company name', 'कंपनी का नाम')}
                  value={customMake}
                  onChange={(e) => setCustomMake(e.target.value)}
                  required
                />
              )}
            </label>

            <label className="field">
              <span>{t('Model', 'मॉडल')} *</span>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full border rounded px-2 py-1.5 text-sm"
                disabled={!selectedMake}
                required
              >
                <option value="">{t('-- Select Model --', '-- मॉडल चुनें --')}</option>
                {availableModels.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                <option value="other">{t('Other / Not in list', 'अन्य (मॉडल लिखें)')}</option>
              </select>
              {selectedModel === 'other' && (
                <Input
                  className="mt-1"
                  placeholder={t('Type model name', 'मॉडल का नाम')}
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  required
                />
              )}
            </label>
          </div>

          {/* 5. Registration Year */}
          <label className="field">
            <span className="flex items-center gap-1">
              <Calendar size={14} /> {t('Registration Year', 'रजिस्ट्रेशन वर्ष')}
            </span>
            <Input
              type="number"
              value={regYear}
              onChange={(e) => setRegYear(e.target.value)}
              min="2005"
              max={new Date().getFullYear().toString()}
            />
          </label>

          {/* 6. Documents & Photos Section */}
          <div className="border-t pt-3 mt-3 space-y-3">
            <strong className="text-xs flex items-center gap-1.5 text-slate-800">
              <ShieldCheck size={16} className="text-primary" /> 
              {t('Upload Documents & Numbers (Front & Backside Photos)', 'कागज़ात व नंबर (Front व Back फ़ोटो)')}
            </strong>

            {/* RC Section */}
            <div className="space-y-1.5">
              <label className="field">
                <span>{t('RC Number', 'आर.सी. नंबर')}</span>
                <Input value={rcNumber} onChange={(e) => setRcNumber(e.target.value)} placeholder="MP09AB1234" />
              </label>
              <DocUploadField
                label={t('1. Vehicle RC Photo', '1. वाहन आर.सी. फ़ोटो')}
                frontKey="rc_front"
                backKey="rc_back"
                frontFile={rcFront}
                backFile={rcBack}
                onFrontChange={setRcFront}
                onBackChange={setRcBack}
              />
            </div>

            {/* Driving License Section */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="field">
                  <span>{t('DL Number', 'लाइसेंस नंबर')}</span>
                  <Input value={dlNumber} onChange={(e) => setDlNumber(e.target.value)} placeholder="MP09 20200001234" />
                </label>
                <label className="field">
                  <span>{t('DL Expiry Date', 'समाप्ति तिथि')}</span>
                  <Input type="date" value={dlExpiry} onChange={(e) => setDlExpiry(e.target.value)} />
                </label>
              </div>
              <DocUploadField
                label={t('2. Driving License Photo', '2. ड्राइविंग लाइसेंस फ़ोटो')}
                frontKey="dl_front"
                backKey="dl_back"
                frontFile={dlFront}
                backFile={dlBack}
                onFrontChange={setDlFront}
                onBackChange={setDlBack}
              />
            </div>

            {/* Aadhaar Card Section */}
            <div className="space-y-1.5">
              <label className="field">
                <span>{t('Aadhaar Number (12 digits)', 'आधार कार्ड नंबर (12 अंक)')}</span>
                <Input
                  value={aadhaarNumber}
                  maxLength={12}
                  onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456789012"
                />
              </label>
              <DocUploadField
                label={t('3. Aadhaar Card Photo', '3. आधार कार्ड फ़ोटो')}
                frontKey="aadhaar_front"
                backKey="aadhaar_back"
                frontFile={aadhaarFront}
                backFile={aadhaarBack}
                onFrontChange={setAadhaarFront}
                onBackChange={setAadhaarBack}
              />
            </div>

            {/* PAN Card Section (Front AND Backside) */}
            <div className="space-y-1.5">
              <label className="field">
                <span>{t('PAN Card Number', 'पैन कार्ड नंबर')}</span>
                <Input
                  value={panNumber}
                  maxLength={10}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                />
              </label>
              <DocUploadField
                label={t('4. PAN Card Photo', '4. पैन कार्ड फ़ोटो (Front व Back दोनों)')}
                frontKey="pan_front"
                backKey="pan_back"
                frontFile={panFront}
                backFile={panBack}
                onFrontChange={setPanFront}
                onBackChange={setPanBack}
              />
            </div>

            {/* Insurance Section */}
            <div className="space-y-1.5">
              <label className="field">
                <span>{t('Insurance Expiry Date', 'बीमा समाप्ति तिथि')}</span>
                <Input type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} />
              </label>
              <DocUploadField
                label={t('5. Vehicle Insurance Photo', '5. गाड़ी बीमा फ़ोटो')}
                frontKey="ins_front"
                backKey="ins_back"
                frontFile={insuranceFront}
                backFile={insuranceBack}
                onFrontChange={setInsuranceFront}
                onBackChange={setInsuranceBack}
              />
            </div>

            {/* Commercial Fitness & Permit Expiries */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <label className="field">
                <span>{t('Fitness Expiry', 'फ़िटनेस समाप्ति')}</span>
                <Input type="date" value={fitnessExpiry} onChange={(e) => setFitnessExpiry(e.target.value)} />
              </label>
              <label className="field">
                <span>{t('Commercial Permit Expiry', 'परमिट समाप्ति')}</span>
                <Input type="date" value={permitExpiry} onChange={(e) => setPermitExpiry(e.target.value)} />
              </label>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {saving ? t('Saving…', 'सेव हो रहा है…') : t('Save all details & documents', 'सभी जानकारी व कागज़ात सेव करें')}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setIsEditing(false)}>
              {t('Cancel', 'रद्द')}
            </Button>
          </div>

          {msg && (
            <p className={msg.ok ? 'form-note text-emerald-600 font-semibold text-center' : 'form-error'}>
              {msg.text}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

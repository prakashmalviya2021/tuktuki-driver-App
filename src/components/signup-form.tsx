import { useState, useEffect, useRef, useMemo, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { 
  ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Upload, 
  ShieldCheck, Camera, Image as ImageIcon, Car, FileText, Trash2, Fuel, Calendar 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from './language';
import { phoneEmail } from '@/lib/signup-rules';
import { compressImage } from '@/lib/image-compress';
import type { getSignupData } from '@/lib/onboarding.functions';

type Data = Awaited<ReturnType<typeof getSignupData>>;

// 233 गाड़ियों का संपूर्ण कैटलॉग (Company Make & Model)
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

export function SignupForm({ role }: { role: 'driver' | 'rider'; data?: Data }) {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({
    vehicle_category: 'bike',
    fuel_type: 'petrol',
    registration_year: new Date().getFullYear().toString(),
  });
  
  const [selectedMake, setSelectedMake] = useState('');
  const [customMake, setCustomMake] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [customModel, setCustomModel] = useState('');

  const [files, setFiles] = useState<Record<string, File>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [confirm, setConfirm] = useState(false);

  // यदि यूज़र पहले से लॉगिन है (जैसे सवारी यूज़र जो ड्राइवर बनना चाहता है)
  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setAccount(user.id);
      
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (profile) {
        setValues(v => ({
          ...v,
          full_name: `${profile.first_name || ''} ${profile.last_name || ''}`.trim(),
          mobile: profile.phone || '',
          gender: profile.gender || '',
          dob: profile.dob || '',
        }));
      }

      if (role === 'driver') {
        const { data: dp } = await supabase.from('driver_profiles').select('terms_accepted').eq('user_id', user.id).maybeSingle();
        if (dp?.terms_accepted) {
          setFinished(true);
        } else {
          setStep(1);
        }
      } else {
        setFinished(true);
      }
    });
  }, [role]);

  const change = (key: string, value: string) => {
    setValues(v => {
      const next = { ...v, [key]: value };
      if (key === 'vehicle_category') {
        setSelectedMake('');
        setCustomMake('');
        setSelectedModel('');
        setCustomModel('');
      }
      return next;
    });
  };

  const availableMakes = useMemo(() => {
    const cat = values['vehicle_category'] || 'bike';
    const list = VEHICLE_CATALOG[cat];
    return list ? Object.keys(list) : [];
  }, [values['vehicle_category']]);

  const availableModels = useMemo(() => {
    const cat = values['vehicle_category'] || 'bike';
    if (!selectedMake || selectedMake === 'other') return [];
    return VEHICLE_CATALOG[cat]?.[selectedMake] ?? [];
  }, [values['vehicle_category'], selectedMake]);

  const steps = role === 'driver' 
    ? [t('Account', 'खाता'), t('Personal', 'व्यक्तिगत'), t('Vehicle & Documents', 'गाड़ी व दस्तावेज़')] 
    : [t('Your account', 'आपका खाता')];

  async function handlePhotoSelect(file: File | undefined, key: string) {
    if (!file) return;
    setError('');
    const compressed = await compressImage(file, key === 'driver_photo' ? 800 : 1600, 250);
    setFiles(prev => ({ ...prev, [key]: compressed }));
    const url = URL.createObjectURL(compressed);
    setPreviews(prev => ({ ...prev, [key]: url }));
  }

  function removePhoto(key: string) {
    setFiles(prev => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setPreviews(prev => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }

  async function uploadFileToBucket(file: File, keyName: string, userId: string): Promise<string> {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${userId}/onboarding/${keyName}_${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('driver-documents').upload(path, file);
    if (upErr) throw upErr;
    return path;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);

    try {
      if (step === 0) {
        if (!values['full_name']?.trim()) throw new Error(t('Enter your full name.', 'अपना पूरा नाम दर्ज करें।'));
        const email = phoneEmail(values['mobile'] ?? '');
        if (password.length < 6) throw new Error(t('Use at least 6 characters for your password.', 'पासवर्ड कम से कम 6 अक्षरों का रखें।'));
        if (role === 'rider' && !terms) throw new Error(t('Please accept the declaration.', 'कृपया घोषणा स्वीकार करें।'));

        const [first_name, ...last] = values['full_name'].trim().split(/\s+/);
        const result = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { first_name, last_name: last.join(' '), phone: email.split('@')[0], role, emergency_phone: values['emergency_phone'] }
          }
        });

        if (result.error) throw new Error(result.error.message);
        if (!result.data.session) { setConfirm(true); return; }

        const { data: validated } = await supabase.auth.getUser();
        const createdUser = validated.user;
        if (!createdUser) throw new Error('Please sign in again.');
        setAccount(createdUser.id);
        change('mobile', email.split('@')[0] ?? '');

        if (role === 'rider') {
          await supabase.from('profiles').update({
            dob: values['dob'] || null,
            gender: values['gender'] || null,
            emergency_phone: values['emergency_phone'] || null
          }).eq('id', createdUser.id);
          setFinished(true);
        } else {
          setStep(1);
        }
      } else if (step === 1) {
        if (!values['dob']) throw new Error(t('Date of birth is required.', 'जन्म तिथि अनिवार्य है।'));
        if (!values['gender']) throw new Error(t('Gender is required.', 'लिंग चुनना अनिवार्य है।'));
        if (!files['driver_photo']) {
          throw new Error(t('Driver photo is required.', 'ड्राइवर फोटो अनिवार्य है।'));
        }

        if (account && files['driver_photo']) {
          const ext = files['driver_photo'].name.split('.').pop()?.toLowerCase() || 'jpg';
          const pPath = `${account}/profile-photo/${crypto.randomUUID()}.${ext}`;
          await supabase.storage.from('profile-photos').upload(pPath, files['driver_photo']);
          await supabase.from('profiles').update({
            gender: values['gender'],
            dob: values['dob'],
            photo_path: pPath,
          }).eq('id', account);
        }

        setStep(2);
      } else if (step === 2) {
        if (!values['vehicle_number']?.trim()) throw new Error(t('Vehicle number is required.', 'गाड़ी नंबर अनिवार्य है।'));
        
        const finalMake = selectedMake === 'other' ? customMake.trim() : selectedMake.trim();
        const finalModel = selectedModel === 'other' ? customModel.trim() : selectedModel.trim();

        if (!finalMake || !finalModel) {
          throw new Error(t('Select vehicle company and model.', 'कंपनी और मॉडल चुनना अनिवार्य है।'));
        }

        if (!terms) throw new Error(t('Please accept the declaration.', 'कृपया घोषणा स्वीकार करें।'));
        if (!account) throw new Error('Please sign in again.');

        const regYearNum = Number.parseInt(values['registration_year'] || '2026', 10);

        // फ्रंट और बैक दोनों फ़ोटो अपलोड करके path1|path2 फ़ॉर्मेट में तैयार करें
        const docList: Array<{
          document_type: string;
          document_number?: string | null;
          expiry_date?: string | null;
          file_url?: string | null;
        }> = [];

        const processDocument = async (
          docType: string,
          frontKey: string,
          backKey: string,
          docNumber?: string,
          expDate?: string
        ) => {
          let frontPath = '';
          let backPath = '';
          if (files[frontKey]) {
            frontPath = await uploadFileToBucket(files[frontKey], frontKey, account);
          }
          if (files[backKey]) {
            backPath = await uploadFileToBucket(files[backKey], backKey, account);
          }
          const combined = [frontPath, backPath].filter(Boolean).join('|') || null;

          if (combined || docNumber || expDate) {
            docList.push({
              document_type: docType,
              document_number: docNumber?.trim() || null,
              expiry_date: expDate || null,
              file_url: combined,
            });
          }
        };

        // सभी 7 दस्तावेज़ प्रोसेस करें
        await processDocument('RC', 'rc_front', 'rc_back', values['rc_number']);
        await processDocument('Driving License', 'dl_front', 'dl_back', values['dl_number'], values['dl_expiry']);
        await processDocument('Aadhaar', 'aadhaar_front', 'aadhaar_back', values['aadhaar_number']);
        await processDocument('PAN', 'pan_front', 'pan_back', values['pan_number']);
        await processDocument('Insurance', 'insurance_front', 'insurance_back', undefined, values['insurance_expiry']);
        if (values['fitness_expiry']) await processDocument('Fitness', '', '', undefined, values['fitness_expiry']);
        if (values['permit_expiry']) await processDocument('Permit', '', '', undefined, values['permit_expiry']);

        // सुरक्षित सर्वर RPC कॉल
        const { error: rpcErr } = await supabase.rpc('update_driver_credentials', {
          p_vehicle_category: values['vehicle_category'] || 'bike',
          p_vehicle_number: values['vehicle_number'].trim().toUpperCase(),
          p_fuel_type: values['fuel_type'] || 'petrol',
          p_vehicle_make: finalMake,
          p_vehicle_model: finalModel,
          p_registration_year: regYearNum,
          p_documents: docList,
        });

        if (rpcErr) throw rpcErr;

        await supabase.from('driver_profiles').update({ terms_accepted: true }).eq('user_id', account);
        setFinished(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to save.', 'सहेजा नहीं जा सका।'));
    } finally {
      setBusy(false);
    }
  }

  if (confirm) {
    return (
      <div className="completion">
        <ShieldCheck size={48} />
        <h1>{t('Account confirmation required', 'खाता पुष्टि आवश्यक')}</h1>
        <p>{t('Please check Supabase settings.', 'कृपया Supabase सेटिंग्स देखें।')}</p>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="completion">
        <CheckCircle2 size={56} className="text-emerald-600" />
        <span className="eyebrow">{t('YOU’RE PART OF TUKTUKI', 'टुकटुकी में आपका स्वागत है')}</span>
        <h1>{role === 'driver' ? t('Application received.', 'आवेदन प्राप्त हुआ।') : t('Welcome aboard.', 'आपका स्वागत है।')}</h1>
        <p>{role === 'driver' ? t('Your vehicle details & documents are saved for admin verification.', 'आपकी गाड़ी और दस्तावेज़ एडमिन जाँच के लिए सुरक्षित सहेज दिए गए हैं।') : t('Your rider profile is ready.', 'आपकी राइडर प्रोफ़ाइल तैयार है।')}</p>
        <Button onClick={() => navigate({ to: '/' })}>{t('Back to Home', 'होम पेज पर वापस जाएँ')}<ArrowRight /></Button>
      </div>
    );
  }

  return (
    <div className="signup-layout">
      <aside className="signup-aside">
        <span className="eyebrow">{role === 'driver' ? t('DRIVE WITH TUKTUKI', 'टुकटुकी के साथ जुड़ें') : t('RIDE WITH TUKTUKI', 'टुकटुकी के साथ सफ़र')}</span>
        <h1>{role === 'driver' ? t('Drive and Earn.', 'गाड़ी चलाएँ, कमाई करें।') : t('Better ride.', 'बेहतर सफ़र।')}</h1>
        <div className="signup-trust"><ShieldCheck />{t('Your information stays private.', 'आपकी जानकारी सुरक्षित रहती है।')}</div>
      </aside>

      <section className="signup-main">
        <div className="step-list">
          {steps.map((s, i) => (
            <span key={s} className={i <= step ? 'step-active' : ''}>
              <span>{i < step ? <Check size={12} /> : i + 1}</span>{s}
            </span>
          ))}
        </div>

        <h2>{steps[step]}</h2>

        <form onSubmit={submit} className="signup-fields">
          {/* चरण 0: नया खाता */}
          {step === 0 && (
            <>
              <TextField label={t('Full name', 'पूरा नाम')} name="full_name" value={values['full_name'] ?? ''} onChange={change} required />
              <TextField label={t('Mobile number', 'मोबाइल नंबर')} name="mobile" type="tel" value={values['mobile'] ?? ''} onChange={change} required />
              <label className="field">
                <span>{t('Password', 'पासवर्ड')} *</span>
                <input type="password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} />
              </label>
              {role === 'rider' && (
                <label className="declaration">
                  <input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} />
                  <span>{t('I agree to the terms and privacy policy', 'मैं नियम व गोपनीयता नीति स्वीकार करता हूँ')}</span>
                </label>
              )}
            </>
          )}

          {/* चरण 1: व्यक्तिगत जानकारी */}
          {step === 1 && (
            <>
              <TextField label={t('Full name', 'पूरा नाम')} name="full_name" value={values['full_name'] ?? ''} onChange={change} required />
              <TextField label={t('Mobile number', 'मोबाइल नंबर')} name="mobile" type="tel" value={values['mobile'] ?? ''} onChange={change} required />
              
              <label className="field">
                <span>{t('Gender', 'लिंग')} *</span>
                <select required value={values['gender'] ?? ''} onChange={e => change('gender', e.target.value)}>
                  <option value="">{t('Select', 'चुनें')}</option>
                  <option value="male">{t('Male', 'पुरुष')}</option>
                  <option value="female">{t('Female', 'महिला')}</option>
                  <option value="other">{t('Other', 'अन्य')}</option>
                </select>
              </label>

              <TextField label={t('Date of birth', 'जन्म तिथि')} name="dob" type="date" value={values['dob'] ?? ''} onChange={change} required />

              {/* ड्राइवर सेल्फी / फ़ोटो - कैमरा व गैलरी बटनों के साथ */}
              <div className="field">
                <span>{t('Driver Photo *', 'ड्राइवर फोटो (Selfie) *')}</span>
                <PhotoButtons 
                  frontKey="driver_photo"
                  file={files['driver_photo']}
                  previewUrl={previews['driver_photo']}
                  onSelect={handlePhotoSelect}
                  onRemove={removePhoto}
                  frontLabel={t('Capture / Upload Photo', 'फ़ोटो खींचें या चुनें')}
                  captureMode="user"
                />
              </div>

              <TextField label={t('Email (optional)', 'ईमेल (वैकल्पिक)')} name="email" type="email" value={values['email'] ?? ''} onChange={change} />
            </>
          )}

          {/* चरण 2: संयुक्त गाड़ी व दस्तावेज़ (आपकी तस्वीरों के अनुसार सटीक फ़ॉर्म) */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* गाड़ी विवरण हेडर */}
              <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '8px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '15px', fontWeight: 'bold' }}>
                  <Car size={18} /> {t('Vehicle Details', 'गाड़ी का विवरण')}
                </h3>
              </div>

              {/* गाड़ी की श्रेणी (फ़ोटो 76) */}
              <label className="field">
                <span>{t('Vehicle Category', 'गाड़ी की श्रेणी')} *</span>
                <select value={values['vehicle_category'] ?? 'bike'} onChange={e => change('vehicle_category', e.target.value)} required>
                  <option value="bike">{t('Bike / E-bike', 'बाइक / ई-बाइक')}</option>
                  <option value="auto">{t('E-rickshaw / Auto', 'ई-रिक्शा / ऑटो')}</option>
                  <option value="car">{t('Taxi / Car', 'टैक्सी / कार')}</option>
                  <option value="loading">{t('Loading Vehicle', 'लोडिंग वाहन')}</option>
                </select>
              </label>

              {/* गाड़ी नंबर */}
              <TextField label={t('Vehicle Number (e.g. MP 09 AB 1234)', 'गाड़ी नंबर (जैसे MP 09 AB 1234)')} name="vehicle_number" value={values['vehicle_number'] ?? ''} onChange={change} required />

              {/* ईंधन का प्रकार (फ़ोटो 77) */}
              <label className="field">
                <span>{t('Fuel Type', 'ईंधन का प्रकार')} *</span>
                <select value={values['fuel_type'] ?? 'petrol'} onChange={e => change('fuel_type', e.target.value)} required>
                  <option value="petrol">{t('Petrol', 'पेट्रोल')}</option>
                  <option value="diesel">{t('Diesel', 'डीज़ल')}</option>
                  <option value="cng">{t('CNG', 'सीएनजी')}</option>
                  <option value="electric">{t('Electric', 'इलेक्ट्रिक')}</option>
                </select>
              </label>

              {/* कंपनी / निर्माता (फ़ोटो 78) */}
              <label className="field">
                <span>{t('Company / Make', 'कंपनी / निर्माता')} *</span>
                <select value={selectedMake} onChange={e => { setSelectedMake(e.target.value); setSelectedModel(''); setCustomModel(''); }} required>
                  <option value="">{t('-- Select Company --', '-- कंपनी चुनें --')}</option>
                  {availableMakes.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  <option value="other">{t('Other / Not in list', 'अन्य (Other / लिस्ट में नहीं)')}</option>
                </select>
              </label>

              {selectedMake === 'other' && (
                <TextField label={t('Enter Company Name', 'कंपनी का नाम दर्ज करें')} name="custom_make" value={customMake} onChange={(_, val) => setCustomMake(val)} required />
              )}

              {/* मॉडल */}
              <label className="field">
                <span>{t('Model', 'मॉडल')} *</span>
                {selectedMake === 'other' ? (
                  <input type="text" placeholder={t('Enter model name', 'मॉडल का नाम लिखें')} value={customModel} onChange={e => setCustomModel(e.target.value)} required />
                ) : (
                  <select value={selectedModel} onChange={e => setSelectedModel(e.target.value)} required>
                    <option value="">{t('-- Select Model --', '-- मॉडल चुनें --')}</option>
                    {availableModels.map(mod => (
                      <option key={mod} value={mod}>{mod}</option>
                    ))}
                    <option value="other">{t('Other Model', 'अन्य मॉडल')}</option>
                  </select>
                )}
              </label>

              {selectedMake !== 'other' && selectedModel === 'other' && (
                <TextField label={t('Enter Model Name', 'मॉडल का नाम दर्ज करें')} name="custom_model" value={customModel} onChange={(_, val) => setCustomModel(val)} required />
              )}

              {/* रजिस्ट्रेशन वर्ष */}
              <TextField label={t('Registration Year (e.g. 2026)', 'पंजीकरण वर्ष (जैसे 2026)')} name="registration_year" type="number" value={values['registration_year'] ?? ''} onChange={change} required />

              {/* दस्तावेज़ हेडर (फ़ोटो 79, 80, 81) */}
              <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '8px', marginTop: '10px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '15px', fontWeight: 'bold' }}>
                  <ShieldCheck size={18} /> {t('Upload Documents & Numbers (Front & Backside Photos)', 'दस्तावेज़ व फ़ोटो (आगे व पीछे के दोनों फ़ोटो)')}
                </h3>
              </div>

              {/* 1. आरसी (RC) */}
              <TextField label={t('RC Number', 'आरसी नंबर (RC Number)')} name="rc_number" value={values['rc_number'] ?? ''} onChange={change} />
              <DocItemCard 
                title={t('1. Vehicle RC Photo', '1. गाड़ी की आरसी फ़ोटो (RC Photo)')}
                frontKey="rc_front"
                backKey="rc_back"
                files={files}
                previews={previews}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                t={t}
              />

              {/* 2. ड्राइविंग लाइसेंस */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <TextField label={t('DL Number', 'लाइसेंस नंबर (DL Number) *')} name="dl_number" value={values['dl_number'] ?? ''} onChange={change} required />
                <TextField label={t('DL Expiry Date', 'लाइसेंस समाप्ति तिथि *')} name="dl_expiry" type="date" value={values['dl_expiry'] ?? ''} onChange={change} required />
              </div>
              <DocItemCard 
                title={t('2. Driving License Photo', '2. ड्राइविंग लाइसेंस फ़ोटो (DL Photo)')}
                frontKey="dl_front"
                backKey="dl_back"
                files={files}
                previews={previews}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                t={t}
              />

              {/* 3. आधार कार्ड */}
              <TextField label={t('Aadhaar Number (12 digits)', 'आधार कार्ड नंबर (12 अंक) *')} name="aadhaar_number" value={values['aadhaar_number'] ?? ''} onChange={change} required />
              <DocItemCard 
                title={t('3. Aadhaar Card Photo', '3. आधार कार्ड फ़ोटो (Aadhaar Photo)')}
                frontKey="aadhaar_front"
                backKey="aadhaar_back"
                files={files}
                previews={previews}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                t={t}
              />

              {/* 4. पैन कार्ड */}
              <TextField label={t('PAN Card Number', 'पैन कार्ड नंबर (PAN Number)')} name="pan_number" value={values['pan_number'] ?? ''} onChange={change} />
              <DocItemCard 
                title={t('4. PAN Card Photo', '4. पैन कार्ड फ़ोटो (PAN Photo)')}
                frontKey="pan_front"
                backKey="pan_back"
                files={files}
                previews={previews}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                t={t}
              />

              {/* 5. बीमा (Insurance) */}
              <TextField label={t('Insurance Expiry Date', 'बीमा समाप्ति तिथि (Insurance Expiry)')} name="insurance_expiry" type="date" value={values['insurance_expiry'] ?? ''} onChange={change} />
              <DocItemCard 
                title={t('5. Vehicle Insurance Photo', '5. बीमा फ़ोटो (Insurance Photo)')}
                frontKey="insurance_front"
                backKey="insurance_back"
                files={files}
                previews={previews}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                t={t}
              />

              {/* 6. फिटनेस व परमिट समाप्ति तिथियाँ */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <TextField label={t('Fitness Expiry', 'फिटनेस समाप्ति तिथि')} name="fitness_expiry" type="date" value={values['fitness_expiry'] ?? ''} onChange={change} />
                <TextField label={t('Commercial Permit Expiry', 'परमिट समाप्ति तिथि')} name="permit_expiry" type="date" value={values['permit_expiry'] ?? ''} onChange={change} />
              </div>

              {/* घोषणा चेकबॉक्स */}
              <label className="declaration" style={{ marginTop: '12px' }}>
                <input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} />
                <span>{t('I confirm that my details are correct and consent to verification.', 'मैं पुष्टि करता हूँ कि सभी जानकारी सही है और जाँच की सहमति देता हूँ।')}</span>
              </label>
            </div>
          )}

          {error && <div role="alert" className="form-error">{error}</div>}

          {/* नेविगेशन बटन */}
          <div className="form-actions" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
            {step > 0 && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>
                <ArrowLeft size={16} style={{ marginRight: '6px' }} />
                {t('Back', 'वापस')}
              </Button>
            )}
            <Button type="submit" size="lg" disabled={busy} style={{ marginLeft: 'auto' }}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {step === 2 ? t('Save all details & documents', 'सभी जानकारी व दस्तावेज़ जमा करें') : step === 0 ? t('Create account', 'खाता बनाएँ') : t('Continue', 'आगे बढ़ें')}
              <ArrowRight size={16} style={{ marginLeft: '6px' }} />
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// साधारण टेक्स्ट इनपुट कंपोनेंट
function TextField({ label, name, type = 'text', value, onChange, required = false }: { label: string; name: string; type?: string; value: string; onChange: (key: string, value: string) => void; required?: boolean }) {
  return (
    <label className="field">
      <span>{label}{required ? ' *' : ''}</span>
      <input type={type} value={value} required={required} onChange={e => onChange(name, e.target.value)} />
    </label>
  );
}

// दस्तावेज़ कार्ड कंपोनेंट जिसमें Front और Backside के अलग-अलग बॉक्स हैं (फ़ोटो 79-81)
function DocItemCard({
  title,
  frontKey,
  backKey,
  files,
  previews,
  onSelect,
  onRemove,
  t,
}: {
  title: string;
  frontKey: string;
  backKey: string;
  files: Record<string, File>;
  previews: Record<string, string>;
  onSelect: (file: File | undefined, key: string) => void;
  onRemove: (key: string) => void;
  t: (en: string, hi: string) => string;
}) {
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px', background: '#f8fafc', marginBottom: '8px' }}>
      <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
        <FileText size={15} /> {title}
      </span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
        {/* Front Photo Card */}
        <PhotoButtons 
          frontKey={frontKey}
          file={files[frontKey]}
          previewUrl={previews[frontKey]}
          onSelect={onSelect}
          onRemove={onRemove}
          frontLabel={t('Front Photo', '📷 सामने का फ़ोटो (Front)')}
          captureMode="environment"
        />

        {/* Backside Photo Card */}
        <PhotoButtons 
          frontKey={backKey}
          file={files[backKey]}
          previewUrl={previews[backKey]}
          onSelect={onSelect}
          onRemove={onRemove}
          frontLabel={t('Backside Photo', '📷 पीछे का फ़ोटो (Backside)')}
          captureMode="environment"
        />
      </div>
    </div>
  );
}

// कैमरा व गैलरी चयन सहायक कंपोनेंट (बिना क्रॉप हुए प्रीव्यू के साथ)
function PhotoButtons({
  frontKey,
  file,
  previewUrl,
  onSelect,
  onRemove,
  frontLabel,
  captureMode = 'environment',
}: {
  frontKey: string;
  file?: File | undefined;
  previewUrl?: string | undefined;
  onSelect: (file: File | undefined, key: string) => void;
  onRemove: (key: string) => void;
  frontLabel: string;
  captureMode?: 'user' | 'environment';
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  return (
    <div style={{ border: '1px dashed #cbd5e1', borderRadius: '6px', padding: '8px', background: '#ffffff', textAlign: 'center' }}>
      <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '6px' }}>
        {frontLabel}
      </span>

      {/* हिडन कैमरा इनपुट */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture={captureMode}
        style={{ display: 'none' }}
        onChange={e => onSelect(e.target.files?.[0], frontKey)}
      />
      {/* हिडन गैलरी इनपुट */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*,application/pdf"
        style={{ display: 'none' }}
        onChange={e => onSelect(e.target.files?.[0], frontKey)}
      />

      <div style={{ display: 'flex', gap: '6px' }}>
        <Button 
          type="button" 
          variant="outline" 
          size="sm" 
          onClick={() => cameraRef.current?.click()} 
          style={{ flex: 1, fontSize: '11px', padding: '4px 6px' }}
        >
          <Camera size={13} style={{ marginRight: '4px' }} /> कैमरा
        </Button>
        <Button 
          type="button" 
          variant="outline" 
          size="sm" 
          onClick={() => galleryRef.current?.click()} 
          style={{ flex: 1, fontSize: '11px', padding: '4px 6px' }}
        >
          <Upload size={13} style={{ marginRight: '4px' }} /> गैलरी
        </Button>
      </div>

      {/* प्रीव्यू (Zero Cropping - Object Fit Contain) */}
      {previewUrl && (
        <div style={{ marginTop: '6px', position: 'relative', background: '#f1f5f9', borderRadius: '4px', padding: '4px' }}>
          <img 
            src={previewUrl} 
            alt="Preview" 
            style={{ maxHeight: '90px', width: '100%', objectFit: 'contain', display: 'block', margin: '0 auto' }} 
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
            <span style={{ fontSize: '10px', color: '#16a34a', fontWeight: 'bold' }}>
              ✓ {(file ? file.size / 1024 : 0).toFixed(0)} KB कंप्रेस्ड
            </span>
            <button 
              type="button" 
              onClick={() => onRemove(frontKey)} 
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '2px' }}
              title="हटाएँ"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

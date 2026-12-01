import { compressImage } from '@/lib/image-compress';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { 
  ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Upload, 
  ShieldCheck, Camera, Image as ImageIcon, Car, FileText 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from './language';
import { phoneEmail, missingFields, vehicleYearAllowed, documentGroups, type SignupField } from '@/lib/signup-rules';
import { saveDriverSignup } from '@/lib/onboarding.functions';
import type { getSignupData } from '@/lib/onboarding.functions';

type Data = Awaited<ReturnType<typeof getSignupData>>;

export function SignupForm({ role, data }: { role: 'driver' | 'rider'; data: Data }) {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const save = useServerFn(saveDriverSignup);

  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({
    vehicle_category: 'bike',
    fuel_type: 'Petrol',
  });
  const [files, setFiles] = useState<Record<string, File>>({});
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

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
          // सीधे चरण 1 (व्यक्तिगत) या चरण 2 (गाड़ी व दस्तावेज़) पर ले जाएँ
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
        next['vehicle_make'] = '';
        next['vehicle_model'] = '';
      }
      if (key === 'vehicle_make') next['vehicle_model'] = '';
      return next;
    });
  };

  // अब ड्राइवर के केवल 3 सरल चरण हैं: खाता -> व्यक्तिगत जानकारी -> गाड़ी व दस्तावेज़
  const steps = role === 'driver' 
    ? [t('Account', 'खाता'), t('Personal', 'व्यक्तिगत'), t('Vehicle & Documents', 'गाड़ी व दस्तावेज़')] 
    : [t('Your account', 'आपका खाता')];

  async function handlePhotoSelect(file: File | undefined, key: string) {
    if (!file) return;
    setError('');
    // 200KB - 250KB ऑटो-कंप्रेशन
    const compressed = await compressImage(file, key === 'driver_photo' ? 800 : 1600, 250);
    setFiles(prev => ({ ...prev, [key]: compressed }));
    change(key, compressed.name);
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
        // व्यक्तिगत फ़ॉर्म सत्यापन
        if (!values['dob']) throw new Error(t('Date of birth is required.', 'जन्म तिथि अनिवार्य है।'));
        if (!values['gender']) throw new Error(t('Gender is required.', 'लिंग चुनना अनिवार्य है।'));
        if (!files['driver_photo'] && !values['driver_photo']) {
          throw new Error(t('Driver photo is required.', 'ड्राइवर फोटो अनिवार्य है।'));
        }
        setStep(2); // सीधे संयुक्त गाड़ी व दस्तावेज़ फ़ॉर्म पर जाएँ
      } else if (step === 2) {
        // गाड़ी व दस्तावेज़ सत्यापन
        if (!values['vehicle_number']?.trim()) throw new Error(t('Vehicle number is required.', 'गाड़ी नंबर अनिवार्य है।'));
        if (!terms) throw new Error(t('Please accept the declaration.', 'कृपया घोषणा स्वीकार करें।'));
        if (!account) throw new Error('Please sign in again.');

        // सभी फ़ोटो अपलोड करें
        const uploaded = { ...values };
        for (const [key, raw] of Object.entries(files)) {
          if (!raw) continue;
          const ext = raw.name.split('.').pop()?.toLowerCase() || 'jpg';
          const path = `${account}/${key}/${crypto.randomUUID()}.${ext}`;
          const bucket = key === 'driver_photo' ? 'profile-photos' : 'driver-documents';
          const { error: upErr } = await supabase.storage.from(bucket).upload(path, raw);
          if (upErr) throw upErr;
          uploaded[key] = path;
        }

        const documents: Array<{
          document_type: 'RC' | 'Driving License' | 'Aadhaar' | 'Insurance' | 'PAN';
          file_url?: string;
          document_number?: string;
          expiry_date?: string;
        }> = [
          {
            document_type: 'RC',
            ...(uploaded['rc_photo'] ? { file_url: uploaded['rc_photo'] } : {}),
            ...(values['vehicle_number'] ? { document_number: values['vehicle_number'] } : {}),
          },
          {
            document_type: 'Driving License',
            ...(uploaded['driving_license_photo'] ? { file_url: uploaded['driving_license_photo'] } : {}),
            ...(values['driving_license_number'] ? { document_number: values['driving_license_number'] } : {}),
            ...(values['dl_expiry_date'] ? { expiry_date: values['dl_expiry_date'] } : {}),
          },
          {
            document_type: 'Aadhaar',
            ...(uploaded['aadhaar_photo'] ? { file_url: uploaded['aadhaar_photo'] } : {}),
            ...(values['aadhaar_number'] ? { document_number: values['aadhaar_number'] } : {}),
          },
          {
            document_type: 'Insurance',
            ...(uploaded['insurance_photo'] ? { file_url: uploaded['insurance_photo'] } : {}),
            ...(values['insurance_expiry_date'] ? { expiry_date: values['insurance_expiry_date'] } : {}),
          },
          {
            document_type: 'PAN',
            ...(uploaded['pan_photo'] ? { file_url: uploaded['pan_photo'] } : {}),
            ...(values['pan_number'] ? { document_number: values['pan_number'] } : {}),
          },
        ];
        const presentDocuments = documents.filter(d => d.file_url || d.document_number || d.expiry_date);

        await save({ data: { values: uploaded, terms, documents: presentDocuments } });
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
        {/* स्टेप इंडिकेटर */}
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

              {/* ड्राइवर फोटो - कैमरा व गैलरी बटनों के साथ */}
              <div className="field">
                <span>{t('Driver Photo *', 'ड्राइवर फोटो *')}</span>
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                  {/* कैमरा इनपुट (हिडन) */}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    style={{ display: 'none' }}
                    onChange={e => handlePhotoSelect(e.target.files?.[0], 'driver_photo')}
                  />
                  {/* गैलरी इनपुट (हिडन) */}
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => handlePhotoSelect(e.target.files?.[0], 'driver_photo')}
                  />

                  <Button type="button" variant="outline" onClick={() => cameraInputRef.current?.click()} style={{ flex: 1 }}>
                    <Camera size={16} style={{ marginRight: '6px' }} />
                    {t('Take Photo', 'कैमरा से फोटो लें')}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => galleryInputRef.current?.click()} style={{ flex: 1 }}>
                    <ImageIcon size={16} style={{ marginRight: '6px' }} />
                    {t('Gallery', 'गैलरी से चुनें')}
                  </Button>
                </div>
                {files['driver_photo'] && (
                  <p style={{ fontSize: '12px', color: '#16a34a', marginTop: '4px' }}>
                    ✓ {files['driver_photo'].name} ({(files['driver_photo'].size / 1024).toFixed(0)} KB कंप्रेस्ड)
                  </p>
                )}
              </div>

              <TextField label={t('Email (optional)', 'ईमेल (वैकल्पिक)')} name="email" type="email" value={values['email'] ?? ''} onChange={change} />
            </>
          )}

          {/* चरण 2: संयुक्त गाड़ी व दस्तावेज़ पंजीकरण (एक ही सिंगल फ़ॉर्म) */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '8px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '15px', fontWeight: 'bold' }}>
                  <Car size={18} /> {t('Vehicle Details', 'गाड़ी का विवरण')}
                </h3>
              </div>

              <label className="field">
                <span>{t('Vehicle Category', 'गाड़ी की श्रेणी')} *</span>
                <select value={values['vehicle_category'] ?? 'bike'} onChange={e => change('vehicle_category', e.target.value)} required>
                  <option value="bike">{t('Bike / Motorcycle', 'मोटरसाइकिल / बाइक')}</option>
                  <option value="auto">{t('Three Wheeler Auto (Passenger)', 'ऑटो रिक्शा (सवारी)')}</option>
                  <option value="car">{t('Four Wheeler Car / Cab', 'कार / कैब')}</option>
                  <option value="truck">{t('Commercial Cargo / Loading', 'लोडिंग / मालवाहक')}</option>
                </select>
              </label>

              <TextField label={t('Vehicle Number (e.g. MP 09 AB 1234)', 'गाड़ी नंबर (जैसे MP 09 AB 1234)')} name="vehicle_number" value={values['vehicle_number'] ?? ''} onChange={change} required />

              <label className="field">
                <span>{t('Fuel Type', 'ईंधन का प्रकार')} *</span>
                <select value={values['fuel_type'] ?? 'Petrol'} onChange={e => change('fuel_type', e.target.value)} required>
                  <option value="Petrol">{t('Petrol', 'पेट्रोल')}</option>
                  <option value="Diesel">{t('Diesel', 'डीज़ल')}</option>
                  <option value="CNG">{t('CNG', 'सीएनजी')}</option>
                  <option value="Electric">{t('Electric (EV)', 'इलेक्ट्रिक')}</option>
                </select>
              </label>

              <TextField label={t('Company / Make (e.g. Hero, Bajaj, Honda)', 'कंपनी / निर्माता (जैसे Hero, Bajaj, Honda)')} name="vehicle_make" value={values['vehicle_make'] ?? ''} onChange={change} required />
              <TextField label={t('Model (e.g. Splendor, Pulsar, Activa)', 'मॉडल (जैसे Splendor, Pulsar, Activa)')} name="vehicle_model" value={values['vehicle_model'] ?? ''} onChange={change} required />
              <TextField label={t('Registration Year (e.g. 2022)', 'पंजीकरण वर्ष (जैसे 2022)')} name="registration_year" type="number" value={values['registration_year'] ?? ''} onChange={change} required />

              <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '8px', marginTop: '10px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '15px', fontWeight: 'bold' }}>
                  <FileText size={18} /> {t('Upload Documents', 'दस्तावेज़ फ़ोटो व नंबर')}
                </h3>
              </div>

              {/* RC फ़ोटो */}
              <DocUploadItem label={t('RC Photo *', 'आरसी फ़ोटो (RC) *')} fileKey="rc_photo" files={files} onSelect={handlePhotoSelect} />

              {/* ड्राइविंग लाइसेंस */}
              <TextField label={t('Driving License Number *', 'ड्राइविंग लाइसेंस नंबर *')} name="driving_license_number" value={values['driving_license_number'] ?? ''} onChange={change} required />
              <DocUploadItem label={t('Driving License Photo *', 'ड्राइविंग लाइसेंस फ़ोटो *')} fileKey="driving_license_photo" files={files} onSelect={handlePhotoSelect} />
              <TextField label={t('DL Expiry Date *', 'लाइसेंस समाप्ति तिथि *')} name="dl_expiry_date" type="date" value={values['dl_expiry_date'] ?? ''} onChange={change} required />

              {/* आधार कार्ड */}
              <TextField label={t('Aadhaar Number *', 'आधार कार्ड नंबर *')} name="aadhaar_number" value={values['aadhaar_number'] ?? ''} onChange={change} required />
              <DocUploadItem label={t('Aadhaar Photo *', 'आधार कार्ड फ़ोटो *')} fileKey="aadhaar_photo" files={files} onSelect={handlePhotoSelect} />

              {/* इंश्योरेंस */}
              <DocUploadItem label={t('Insurance Photo', 'बीमा फ़ोटो (Insurance)')} fileKey="insurance_photo" files={files} onSelect={handlePhotoSelect} />
              <TextField label={t('Insurance Expiry Date', 'बीमा समाप्ति तिथि')} name="insurance_expiry_date" type="date" value={values['insurance_expiry_date'] ?? ''} onChange={change} />

              {/* पैन कार्ड */}
              <TextField label={t('PAN Card Number', 'पैन कार्ड नंबर')} name="pan_number" value={values['pan_number'] ?? ''} onChange={change} />
              <DocUploadItem label={t('PAN Card Photo', 'पैन कार्ड फ़ोटो')} fileKey="pan_photo" files={files} onSelect={handlePhotoSelect} />

              {/* घोषणा चेकबॉक्स */}
              <label className="declaration" style={{ marginTop: '10px' }}>
                <input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} />
                <span>{t('I confirm that my details are correct and consent to verification.', 'मैं पुष्टि करता हूँ कि सभी जानकारी सही है और जाँच की सहमति देता हूँ।')}</span>
              </label>
            </div>
          )}

          {error && <div role="alert" className="form-error">{error}</div>}

          {/* नेविगेशन बटन - स्पष्ट बैक (Back) बटन के साथ */}
          <div className="form-actions" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
            {step > 0 && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>
                <ArrowLeft size={16} style={{ marginRight: '6px' }} />
                {t('Back', 'वापस')}
              </Button>
            )}
            <Button type="submit" size="lg" disabled={busy} style={{ marginLeft: 'auto' }}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {step === 2 ? t('Submit application', 'आवेदन जमा करें') : step === 0 ? t('Create account', 'खाता बनाएँ') : t('Continue', 'आगे बढ़ें')}
              <ArrowRight size={16} style={{ marginLeft: '6px' }} />
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// फ़ील्ड सहायक कंपोनेंट
function TextField({ label, name, type = 'text', value, onChange, required = false }: { label: string; name: string; type?: string; value: string; onChange: (key: string, value: string) => void; required?: boolean }) {
  return (
    <label className="field">
      <span>{label}{required ? ' *' : ''}</span>
      <input type={type} value={value} required={required} onChange={e => onChange(name, e.target.value)} />
    </label>
  );
}

// फ़ोटो अपलोड सहायक कंपोनेंट (कैमरा व गैलरी बटन के साथ)
function DocUploadItem({ label, fileKey, files, onSelect }: { label: string; fileKey: string; files: Record<string, File>; onSelect: (f: File | undefined, k: string) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  return (
    <div className="field">
      <span>{label}</span>
      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => onSelect(e.target.files?.[0], fileKey)} />
        <input ref={galleryRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={e => onSelect(e.target.files?.[0], fileKey)} />
        
        <Button type="button" variant="outline" size="sm" onClick={() => cameraRef.current?.click()} style={{ flex: 1, fontSize: '12px' }}>
          <Camera size={14} style={{ marginRight: '4px' }} /> कैमरा
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => galleryRef.current?.click()} style={{ flex: 1, fontSize: '12px' }}>
          <Upload size={14} style={{ marginRight: '4px' }} /> गैलरी / फ़ाइल
        </Button>
      </div>
      {files[fileKey] && (
        <p style={{ fontSize: '11px', color: '#16a34a', marginTop: '3px' }}>
          ✓ {files[fileKey].name} ({(files[fileKey].size / 1024).toFixed(0)} KB)
        </p>
      )}
    </div>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { 
  ArrowLeft, Car, HelpCircle, ShieldCheck, KeyRound, Bell, 
  Phone, LogOut, Trash2, AlertTriangle, Loader2, CheckCircle2, 
  Pencil, Save, X, Lock, ChevronRight, Settings as SettingsIcon,
  Check
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { profileSaveSchema, isPhoneLogin, type ProfileSave as ProfileEdit } from '@/lib/profile-rules';
import { updateMyProfile } from '@/lib/profile.functions';
import { ProfileAvatar } from '@/components/profile-extras';
import { DocReupload } from '@/components/doc-reupload';

export const Route = createFileRoute('/_authenticated/app/profile')({
  head: () => ({ meta: [
    { title: 'My Profile | Tuktuki' },
    { name: 'description', content: 'Manage your Tuktuki profile, vehicle credentials, support and account settings.' },
    { property: 'og:title', content: 'My Profile | Tuktuki' },
    { property: 'og:description', content: 'Manage your Tuktuki profile and vehicle details.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: ProfilePage,
});

const TICKET_CATEGORIES = [
  { value: 'payment', hi: '💳 किराया / ऑनलाइन पेमेंट समस्या', en: 'Payment / Fare Issue' },
  { value: 'lost_item', hi: '🎒 गाड़ी में सामान छूट गया (खोया सामान)', en: 'Lost Item in Vehicle' },
  { value: 'dispute', hi: '🚗 सवारी / ड्राइवर संबंधी विवाद', en: 'Driver / Trip Dispute' },
  { value: 'app_issue', hi: '📱 ऐप में तकनीकी समस्या या बग', en: 'App Technical Issue' },
  { value: 'other', hi: '❓ अन्य पूछताछ या सहायता', en: 'Other Help / Inquiry' },
];

type ViewState = 'main' | 'profile_details' | 'profile_edit' | 'vehicle' | 'help' | 'settings';

function ProfilePage() {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const saveProfile = useServerFn(updateMyProfile);

  // सब-पेज नेविगेशन स्टेट
  const [view, setView] = useState<ViewState>('main');

  // प्रोफ़ाइल एडिट स्टेट
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [values, setValues] = useState<ProfileEdit>({ first_name: '', last_name: '', phone: '', emergency_phone: '' });

  // पासवर्ड चेंज स्टेट (फ़ोटो 2)
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  // नोटिफिकेशन टॉगल स्टेट (फ़ोटो 2)
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // लॉगआउट व अकाउंट डिलीट स्टेट
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // हेल्प व शिकायत स्टेट
  const [ticketCategory, setTicketCategory] = useState('payment');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');

  // यूज़र व ड्राइवर डेटा फेच
  const q = useQuery({ 
    queryKey: ['my-profile'], 
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error('Sign in to view your profile.');
      const id = u.user.id;
      const [p, d] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
        supabase.from('driver_profiles').select('*').eq('user_id', id).maybeSingle(),
      ]);
      if (p.error || d.error) throw new Error('Unable to load profile.');
      const email = u.user.email ?? '';
      return { 
        id, 
        driver: Boolean(d.data), 
        p: p.data, 
        d: d.data, 
        phoneLogin: isPhoneLogin(u.user.email), 
        email: email.endsWith('@tuktuki.local') ? '—' : email 
      };
    } 
  });

  // शिकायत हिस्ट्री फेच
  const myTickets = useQuery({
    queryKey: ['my-support-tickets', q.data?.id],
    enabled: !!q.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', q.data!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    }
  });

  const x = q.data;

  // प्रोफ़ाइल एडिट फॉर्म ओपन करना
  function startEditProfile() {
    if (!x?.p) return;
    setValues({ 
      first_name: x.p.first_name, 
      last_name: x.p.last_name, 
      phone: x.p.phone, 
      emergency_phone: x.p.emergency_phone ?? '' 
    });
    setError(''); 
    setSuccess(''); 
    setView('profile_edit');
  }

  // प्रोफ़ाइल सेव करना
  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); 
    setSuccess('');
    const parsed = profileSaveSchema.safeParse(values);
    if (!parsed.success) {
      setError(t('Enter first and last name, a 10-digit mobile number.', 'नाम और उपनाम भरें, मोबाइल में 10 अंक डालें।'));
      return;
    }
    setSaving(true);
    try {
      const result = await saveProfile({ data: parsed.data });
      if (!result.saved) {
        setError(result.error === 'duplicate_mobile'
          ? t('This mobile number is already registered.', 'यह मोबाइल नंबर पहले से रजिस्टर है।')
          : t('Profile could not be saved.', 'प्रोफ़ाइल सेव नहीं हुई।'));
        return;
      }
      await qc.invalidateQueries({ queryKey: ['my-profile'] });
      setView('profile_details');
      setSuccess(t('Profile saved.', 'प्रोफ़ाइल सफलतापूर्वक सेव हो गई।'));
    } catch {
      setError(t('Profile could not be saved. Please try again.', 'प्रोफ़ाइल सेव नहीं हुई। कृपया फिर कोशिश करें।'));
    } finally { 
      setSaving(false); 
    }
  }

  // पासवर्ड चेंज करना (फ़ोटो 2)
  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPw.length < 6) {
      setPwError(t('New password must be at least 6 characters.', 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'));
      return;
    }
    if (newPw !== confirmPw) {
      setPwError(t('New passwords do not match.', 'दोनों नए पासवर्ड एक जैसे नहीं हैं।'));
      return;
    }

    setSavingPw(true);
    try {
      const phone = x?.p?.phone || '';
      const email = `${phone}@tuktuki.local`;

      // वर्तमान पासवर्ड की पुष्टि
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email,
        password: currentPw
      });
      if (signErr) {
        setPwError(t('Current password is incorrect.', 'वर्तमान पासवर्ड गलत है।'));
        return;
      }

      // नया पासवर्ड सेव
      const { error: updateErr } = await supabase.auth.updateUser({ password: newPw });
      if (updateErr) throw updateErr;

      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwSuccess(t('Password changed successfully!', 'पासवर्ड सफलतापूर्वक बदल गया!'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error';
      setPwError(msg || t('Failed to update password.', 'पासवर्ड नहीं बदला जा सका।'));
    } finally {
      setSavingPw(false);
    }
  }

  // लॉगआउट व्यवस्था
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

  // संपूर्ण अकाउंट डिलीट व्यवस्था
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
      setDeleteError(message || t('Failed to delete account.', 'अकाउंट डिलीट नहीं हो सका।'));
      setDeleting(false);
    }
  }

  // शिकायत दर्ज करना
  async function handleTicketSubmit(e: FormEvent) {
    e.preventDefault();
    if (!x?.p) return;
    if (!ticketSubject.trim() || !ticketDesc.trim()) {
      setTicketMsg(t('Please enter both subject and details.', 'कृपया विषय और समस्या का विवरण दोनों भरें।'));
      return;
    }
    setTicketSubmitting(true);
    setTicketMsg('');
    try {
      const { error: insertErr } = await supabase.from('support_tickets').insert({
        user_id: x.id,
        user_name: `${x.p.first_name} ${x.p.last_name}`.trim(),
        phone: x.p.phone,
        role: 'driver',
        category: ticketCategory,
        subject: ticketSubject.trim(),
        description: ticketDesc.trim(),
        status: 'open'
      });
      if (insertErr) throw insertErr;
      setTicketMsg(t('Your complaint has been registered!', 'आपकी शिकायत सफलतापूर्वक दर्ज हो गई है!'));
      setTicketSubject('');
      setTicketDesc('');
      void myTickets.refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error';
      setTicketMsg(t('Failed to submit: ', 'दर्ज करने में समस्या: ') + msg);
    } finally {
      setTicketSubmitting(false);
    }
  }

  // ==========================================
  // फ़ोटो 3 (image-65) जैसा यूनिवर्सल बैक बटन
  // ==========================================
  const renderBackButton = (onBack: () => void, label = 'Back') => (
    <div className="mb-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#e8f5e9] text-[#1b5e20] border border-[#a5d6a7] shadow-sm hover:bg-[#c8e6c9] active:scale-95 transition-all"
      >
        <ArrowLeft size={15} className="stroke-[2.5]" />
        <span>{t(label, 'वापस')}</span>
      </button>
    </div>
  );

  return (
    <section className="app-page space-y-3.5 max-w-xl mx-auto pb-10">

      {/* ============================================================== */}
      {/* दृश्य 1: मुख्य प्रोफ़ाइल स्क्रीन (4 मॉड्युलर कार्ड्स)            */}
      {/* ============================================================== */}
      {view === 'main' && (
        <>
          {/* कार्ड 1: ड्राइवर सारांश कार्ड (फ़ोटो 49-52 के अनुसार) */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white rounded-2xl p-4 shadow-md border border-slate-700/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {x?.p && (
                  <ProfileAvatar 
                    userId={x.p.id} 
                    path={x.p.photo_path} 
                    name={`${x.p.first_name} ${x.p.last_name}`} 
                    onSaved={() => void qc.invalidateQueries({ queryKey: ['my-profile'] })} 
                  />
                )}
                <div>
                  <h2 className="text-base font-bold text-white tracking-wide">
                    {x?.p ? `${x.p.first_name} ${x.p.last_name}`.trim() : t('Driver Partner', 'ड्राइवर साथी')}
                  </h2>
                  <p className="text-emerald-300 text-xs flex items-center gap-1 mt-0.5 font-medium">
                    <Phone size={12} /> {x?.p?.phone || '—'}
                  </p>
                </div>
              </div>

              {/* सत्यापन स्थिति बैज */}
              <div>
                <span className={`text-[11px] px-2.5 py-1 rounded-full font-bold shadow-sm inline-flex items-center gap-1 ${
                  x?.d?.is_verified 
                    ? 'bg-emerald-500 text-white' 
                    : 'bg-amber-400 text-slate-950'
                }`}>
                  {x?.d?.is_verified ? '✓ Verified' : '⏳ Pending'}
                </span>
              </div>
            </div>

            {/* गाड़ी का विवरण */}
            {x?.d?.vehicle_number && (
              <div className="mt-3 bg-white/10 backdrop-blur-sm rounded-xl p-2.5 text-xs text-slate-100 border border-white/10">
                <div className="font-semibold text-emerald-200">
                  {t('Vehicle Registered:', 'दर्ज गाड़ी:')} <span className="text-white font-mono">{x.d.vehicle_number}</span> ({x.d.vehicle_category})
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {[x.d.vehicle_make, x.d.vehicle_model].filter(Boolean).join(' ') || '—'}
                </div>
              </div>
            )}

            {/* प्रोफ़ाइल विवरण खोलने का बटन */}
            <div className="mt-3 pt-2.5 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setView('profile_details')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg transition-colors"
              >
                <span>{t('View Profile Details', 'प्रोफ़ाइल विवरण')}</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {/* कार्ड 2: Vehicle credentials (फ़ोटो 1 / image-63 जैसा कॉम्पैक्ट कार्ड) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3 hover:border-emerald-300 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                <Car size={20} />
              </div>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  {t('Vehicle credentials', 'वाहन विवरण एवं दस्तावेज़')}
                </strong>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t('Manage vehicle registration, fuel & documents.', 'गाड़ी पंजीकरण, ईंधन व दस्तावेज़ देखें/बदलें।')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setView('vehicle')}
              className="shrink-0 bg-[#044c3c] hover:bg-[#033c2f] active:scale-95 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-all shadow-sm"
            >
              {t('Open', 'खोलें')}
            </button>
          </div>

          {/* कार्ड 3: Help & Complaints (हूबहू फ़ोटो 1 / image-63) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3 hover:border-blue-300 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                <HelpCircle size={22} />
              </div>
              <div>
                <strong className="text-sm font-bold text-[#1e3a8a] block">
                  {t('Help & Complaints', 'सहायता एवं शिकायत')}
                </strong>
                <p className="text-[11px] text-[#4338ca] mt-0.5">
                  {t('Payment issues, lost items, or app support.', 'पेमेंट समस्या, खोया सामान या ऐप सहायता।')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setView('help')}
              className="shrink-0 bg-[#044c3c] hover:bg-[#033c2f] active:scale-95 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-all shadow-sm"
            >
              {t('Report Issue', 'शिकायत दर्ज')}
            </button>
          </div>

          {/* कार्ड 4: Settings & Security (फ़ोटो 1 / image-63 जैसा कॉम्पैक्ट कार्ड) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3 hover:border-slate-300 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <SettingsIcon size={20} />
              </div>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  {t('Settings & Security', 'सेटिंग्स व सुरक्षा')}
                </strong>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t('Password, notifications & account management.', 'पासवर्ड, नोटिफ़िकेशन व खाता प्रबंधन।')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setView('settings')}
              className="shrink-0 bg-[#044c3c] hover:bg-[#033c2f] active:scale-95 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-all shadow-sm"
            >
              {t('Open', 'खोलें')}
            </button>
          </div>
        </>
      )}

      {/* ============================================================== */}
      {/* दृश्य 2: प्रोफ़ाइल विवरण स्क्रीन (फ़ोटो 53 / Photo 5)          */}
      {/* ============================================================== */}
      {view === 'profile_details' && (
        <div className="space-y-3">
          {renderBackButton(() => setView('main'), 'Back to Profile')}

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-3">
              <strong className="text-sm font-bold text-slate-900">
                {t('Personal Profile', 'व्यक्तिगत प्रोफ़ाइल')}
              </strong>
              <Button size="sm" variant="outline" onClick={startEditProfile} disabled={!x?.p}>
                <Pencil size={13} className="mr-1" /> {t('Edit Profile', 'प्रोफ़ाइल बदलें')}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block mb-0.5">{t('Name', 'नाम')}:</span>
                <strong className="text-slate-900 text-sm font-semibold">
                  {x ? `${x.p?.first_name ?? ''} ${x.p?.last_name ?? ''}`.trim() : '—'}
                </strong>
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">{t('Mobile', 'मोबाइल')}:</span>
                <strong className="text-slate-900 font-mono text-sm font-semibold">
                  {x?.p?.phone || '—'}
                </strong>
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">{t('Date of Birth', 'जन्म तिथि')}:</span>
                <strong className="text-slate-900 font-semibold">
                  {x?.p?.dob || '—'}
                </strong>
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">{t('Gender', 'लिंग')}:</span>
                <strong className="text-slate-900 font-semibold capitalize">
                  {x?.p?.gender ? t(x.p.gender, x.p.gender) : '—'}
                </strong>
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">{t('Emergency Mobile', 'आपातकालीन मोबाइल')}:</span>
                <strong className="text-slate-900 font-mono">
                  {x?.p?.emergency_phone || '—'}
                </strong>
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">{t('Account Role', 'खाता प्रकार')}:</span>
                <strong className="text-emerald-700 font-bold">Driver Partner</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* दृश्य 3: प्रोफ़ाइल एडिट फ़ॉर्म (फ़ोटो 54 व 55 के अनुसार)         */}
      {/* ============================================================== */}
      {view === 'profile_edit' && (
        <div className="space-y-3">
          {renderBackButton(() => setView('profile_details'), 'Cancel & Back')}

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            {/* फ़ोटो 55 के अनुसार आवश्यक नियम नोटिस */}
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-xs mb-4">
              <strong className="block font-bold text-amber-950 mb-1">
                ⚠️ {t('Important Notice / आवश्यक नियम:', 'आवश्यक नियम:')}
              </strong>
              <p className="text-[11px] leading-relaxed text-amber-800">
                {t(
                  'For security, Gender, Date of Birth, and Mobile Number are locked and cannot be changed. Only your name and emergency mobile can be updated.',
                  'सुरक्षा कारणों से Gender, Date of birth और Mobile नंबर केवल पहली बार दर्ज होते हैं और लॉक रहते हैं। आप केवल नाम और आपातकालीन मोबाइल में सुधार कर सकते हैं।'
                )}
              </p>
            </div>

            <form onSubmit={submitProfile} className="space-y-3" noValidate>
              <label className="field">
                <span className="text-xs font-semibold text-slate-700">{t('First name', 'नाम')} *</span>
                <Input 
                  value={values.first_name} 
                  onChange={(e) => setValues({ ...values, first_name: e.target.value })} 
                  required 
                />
              </label>

              <label className="field">
                <span className="text-xs font-semibold text-slate-700">{t('Last name', 'उपनाम')} *</span>
                <Input 
                  value={values.last_name} 
                  onChange={(e) => setValues({ ...values, last_name: e.target.value })} 
                  required 
                />
              </label>

              {/* लॉक फ़ील्ड्स */}
              <label className="field">
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                  <Lock size={12} /> {t('Mobile (Locked)', 'मोबाइल नंबर (🔒 लॉक)')}
                </span>
                <Input value={values.phone} readOnly className="bg-slate-100 cursor-not-allowed font-mono text-slate-600" />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="field">
                  <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <Lock size={12} /> {t('Gender (Locked)', 'लिंग (🔒 लॉक)')}
                  </span>
                  <Input value={x?.p?.gender || '—'} readOnly className="bg-slate-100 cursor-not-allowed text-slate-600 capitalize" />
                </label>

                <label className="field">
                  <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <Lock size={12} /> {t('DOB (Locked)', 'जन्म तिथि (🔒 लॉक)')}
                  </span>
                  <Input value={x?.p?.dob || '—'} readOnly className="bg-slate-100 cursor-not-allowed text-slate-600" />
                </label>
              </div>

              <label className="field">
                <span className="text-xs font-semibold text-slate-700">{t('Emergency mobile (optional)', 'आपातकालीन मोबाइल (वैकल्पिक)')}</span>
                <Input 
                  type="tel" 
                  maxLength={10} 
                  value={values.emergency_phone ?? ''} 
                  onChange={(e) => setValues({ ...values, emergency_phone: e.target.value.replace(/\D/g, '') })} 
                  placeholder="10 अंकों का नंबर"
                />
              </label>

              {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}

              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={saving} className="bg-[#044c3c] hover:bg-[#033c2f] text-white">
                  <Save size={14} className="mr-1" /> {saving ? t('Saving…', 'सेव हो रहा है…') : t('Save Changes', 'बदलाव सेव करें')}
                </Button>
                <Button type="button" variant="outline" disabled={saving} onClick={() => setView('profile_details')}>
                  {t('Cancel', 'रद्द करें')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* दृश्य 4: Vehicle credentials (गाड़ी व दस्तावेज़ पंजीकरण)        */}
      {/* ============================================================== */}
      {view === 'vehicle' && (
        <div className="space-y-3">
          {renderBackButton(() => setView('main'), 'Back to Profile')}
          {x?.p?.id && <DocReupload userId={x.p.id} />}
        </div>
      )}

      {/* ============================================================== */}
      {/* दृश्य 5: Help & Complaints स्क्रीन                               */}
      {/* ============================================================== */}
      {view === 'help' && (
        <div className="space-y-3">
          {renderBackButton(() => setView('main'), 'Back to Profile')}

          <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-blue-100">
              <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <HelpCircle size={20} />
              </div>
              <div>
                <strong className="text-sm font-bold text-blue-950 block">
                  {t('Help & Complaints', 'सहायता एवं शिकायत')}
                </strong>
                <p className="text-[11px] text-blue-700">
                  {t('Submit your complaint directly to admin.', 'अपनी समस्या यहाँ विस्तार से लिखें।')}
                </p>
              </div>
            </div>

            <form onSubmit={handleTicketSubmit} className="space-y-3">
              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('Category', 'शिकायत की श्रेणी')} *</span>
                <select 
                  value={ticketCategory} 
                  onChange={(e) => setTicketCategory(e.target.value)} 
                  className="w-full text-xs"
                >
                  {TICKET_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{t(c.en, c.hi)}</option>
                  ))}
                </select>
              </label>

              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('Subject', 'विषय (संक्षेप में)')} *</span>
                <Input 
                  value={ticketSubject} 
                  onChange={(e) => setTicketSubject(e.target.value)} 
                  placeholder="उदा. किराया नहीं मिला / पेमेंट अटक गया" 
                  required 
                />
              </label>

              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('Details', 'समस्या का पूरा विवरण')} *</span>
                <Textarea 
                  rows={3} 
                  value={ticketDesc} 
                  onChange={(e) => setTicketDesc(e.target.value)} 
                  placeholder="यहाँ विस्तार से लिखें कि क्या हुआ था..." 
                  required 
                />
              </label>

              <Button type="submit" size="sm" className="w-full bg-[#044c3c] hover:bg-[#033c2f] text-white" disabled={ticketSubmitting}>
                {ticketSubmitting ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                {ticketSubmitting ? t('Submitting…', 'दर्ज हो रहा है…') : t('Submit Ticket', 'शिकायत सबमिट करें')}
              </Button>

              {ticketMsg && (
                <p className={`text-xs text-center font-semibold p-2 rounded-lg ${
                  ticketMsg.includes('सफलतापूर्वक') ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
                }`}>
                  {ticketMsg}
                </p>
              )}
            </form>

            {/* पिछली शिकायतों की सूची */}
            {myTickets.data && myTickets.data.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-blue-100">
                <span className="text-xs font-bold text-slate-800 block">
                  {t('Your Complaints History:', 'आपकी पिछली शिकायतें:')}
                </span>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {myTickets.data.map((tk) => (
                    <div key={tk.id} className="bg-slate-50 rounded-xl p-2.5 text-xs border border-slate-200">
                      <div className="flex justify-between items-center font-semibold">
                        <span className="text-slate-900">{tk.subject}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full ${
                          tk.status === 'resolved' 
                            ? 'bg-emerald-100 text-emerald-800 font-bold' 
                            : 'bg-amber-100 text-amber-800 font-bold'
                        }`}>
                          {tk.status === 'resolved' ? '✓ हल हुआ' : 'प्रक्रिया में'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">{tk.description}</p>
                      {tk.admin_notes && (
                        <div className="mt-2 text-[11px] bg-white p-2 rounded-lg text-slate-800 border-l-2 border-emerald-600">
                          <strong>एडमिन का उत्तर:</strong> {tk.admin_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* दृश्य 6: Settings & Security स्क्रीन (हूबहू फ़ोटो 2 / image-64)   */}
      {/* ============================================================== */}
      {view === 'settings' && (
        <div className="space-y-4">
          {renderBackButton(() => setView('main'), 'Back to Profile')}

          {/* हेडर: ⚙️ Settings */}
          <div className="flex items-center gap-2 px-1">
            <SettingsIcon size={22} className="text-slate-800" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {t('Settings', 'Settings')}
            </h1>
          </div>

          {/* सेक्शन 1: Ride & App Notifications (टॉगल कार्ड) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                <Bell size={20} />
              </div>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  {t('Ride & App Notifications', 'Ride & App Notifications')}
                </strong>
                <p className="text-xs text-slate-500 mt-0.5">
                  {notificationsEnabled 
                    ? t('Notifications are enabled', 'Notifications are enabled') 
                    : t('Notifications are muted', 'Notifications are muted')}
                </p>
              </div>
            </div>

            {/* टॉगल स्विच */}
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => setNotificationsEnabled(!notificationsEnabled)}
              className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer ${
                notificationsEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="bg-white w-4 h-4 rounded-full shadow-md transform transition-transform" />
            </button>
          </div>

          {/* सेक्शन 2: Change password कार्ड */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <KeyRound size={18} className="text-emerald-700" />
              <strong className="text-sm font-bold text-slate-900">
                {t('Change password', 'Change password')}
              </strong>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('Current password', 'Current password')}</span>
                <Input 
                  type="password" 
                  value={currentPw} 
                  onChange={(e) => setCurrentPw(e.target.value)} 
                  autoComplete="current-password" 
                  required 
                />
              </label>

              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('New password', 'New password')}</span>
                <Input 
                  type="password" 
                  value={newPw} 
                  onChange={(e) => setNewPw(e.target.value)} 
                  autoComplete="new-password" 
                  required 
                />
              </label>

              <label className="field text-xs">
                <span className="font-semibold text-slate-700">{t('Confirm new password', 'Confirm new password')}</span>
                <Input 
                  type="password" 
                  value={confirmPw} 
                  onChange={(e) => setConfirmPw(e.target.value)} 
                  autoComplete="new-password" 
                  required 
                />
              </label>

              {pwError && <p className="text-xs text-red-600 font-semibold">{pwError}</p>}
              {pwSuccess && <p className="text-xs text-emerald-700 font-semibold">{pwSuccess}</p>}

              <button
                type="submit"
                disabled={savingPw}
                className="w-full bg-[#044c3c] hover:bg-[#033c2f] active:scale-[0.99] text-white font-semibold text-xs py-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5"
              >
                {savingPw ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{savingPw ? t('Saving…', 'सेव हो रहा है…') : t('Save password', 'Save password')}</span>
              </button>
            </form>
          </div>

          {/* सेक्शन 3: Log out of account कार्ड */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3">
            <div>
              <strong className="text-sm font-bold text-slate-900 block">
                {t('Log out of account', 'Log out of account')}
              </strong>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('Switch accounts or sign in later.', 'Switch accounts or sign in later.')}
              </p>
            </div>

            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleLogout} 
              disabled={loggingOut}
              className="text-xs font-semibold rounded-xl border-slate-300 hover:bg-slate-50 shrink-0"
            >
              {loggingOut ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} className="mr-1.5" />}
              <span>{t('Log out', 'Log out')}</span>
            </Button>
          </div>

          {/* सेक्शन 4: Delete Account (लाल वार्निंग कार्ड) */}
          <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 shadow-sm space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle size={18} className="text-[#b91c1c] shrink-0 mt-0.5" />
              <div>
                <strong className="text-xs font-bold text-[#b91c1c] block">
                  {t('Delete Account', 'Delete Account')}
                </strong>
                <p className="text-[11px] text-[#7f1d1d] mt-0.5 leading-relaxed">
                  {t(
                    'Once deleted, all your profile data and wallet records will be permanently removed.',
                    'Once deleted, all your profile data and wallet records will be permanently removed.'
                  )}
                </p>
              </div>
            </div>

            {deleteError && (
              <p className="text-xs text-red-700 font-semibold bg-white p-2 rounded-lg border border-red-200">
                {deleteError}
              </p>
            )}

            {!confirmDelete ? (
              <div className="pt-1">
                <Button 
                  variant="destructive" 
                  size="sm" 
                  onClick={() => setConfirmDelete(true)}
                  className="bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold rounded-xl"
                >
                  <Trash2 size={13} className="mr-1.5" />
                  {t('Delete My Account', 'Delete My Account')}
                </Button>
              </div>
            ) : (
              <div className="pt-2 flex items-center gap-2 flex-wrap">
                <Button 
                  variant="destructive" 
                  size="sm" 
                  onClick={handleDeleteAccount} 
                  disabled={deleting}
                  className="bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold rounded-xl"
                >
                  {deleting ? <Loader2 size={14} className="animate-spin mr-1" /> : <Trash2 size={13} className="mr-1" />}
                  {t('Yes, Delete Permanently', 'हाँ, हमेशा के लिए हटाएं')}
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setConfirmDelete(false)} 
                  disabled={deleting}
                  className="text-xs rounded-xl"
                >
                  {t('Cancel', 'रद्द करें')}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

    </section>
  );
}

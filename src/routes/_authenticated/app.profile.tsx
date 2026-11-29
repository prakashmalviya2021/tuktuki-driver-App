import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { 
  Pencil, Save, X, LogOut, Trash2, AlertTriangle, Loader2, 
  HelpCircle, CheckCircle2, Car, Phone, ShieldCheck, KeyRound, Bell
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { profileSaveSchema, isPhoneLogin, type ProfileSave as ProfileEdit } from '@/lib/profile-rules';
import { updateMyProfile } from '@/lib/profile.functions';
import { ProfileAvatar, ChangePassword } from '@/components/profile-extras';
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

function ProfilePage() {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const saveProfile = useServerFn(updateMyProfile);
  
  const [editingProfile, setEditingProfile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [values, setValues] = useState<ProfileEdit>({ first_name: '', last_name: '', phone: '', emergency_phone: '' });

  // सहायता और शिकायत
  const [showSupport, setShowSupport] = useState(false);
  const [ticketCategory, setTicketCategory] = useState('payment');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');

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
      return { id, driver: Boolean(d.data), p: p.data, d: d.data, phoneLogin: isPhoneLogin(u.user.email), email: email.endsWith('@tuktuki.local') ? '—' : email };
    } 
  });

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

  function edit() {
    if (!x?.p) return;
    setValues({ 
      first_name: x.p.first_name, 
      last_name: x.p.last_name, 
      phone: x.p.phone, 
      emergency_phone: x.p.emergency_phone ?? '' 
    });
    setError(''); 
    setSuccess(''); 
    setEditingProfile(true);
  }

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
      setEditingProfile(false);
      setSuccess(t('Profile saved.', 'प्रोफ़ाइल सेव हो गई।'));
    } catch {
      setError(t('Profile could not be saved.', 'प्रोफ़ाइल सेव नहीं हुई। कृपया फिर कोशिश करें।'));
    } finally { 
      setSaving(false); 
    }
  }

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

  return (
    <section className="app-page space-y-4">
      {/* 1. TOP MAIN DRIVER & VEHICLE SUMMARY CARD */}
      <div className="panel bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-2xl p-4 shadow-md">
        <div className="flex items-center gap-3">
          {x?.p && (
            <ProfileAvatar 
              userId={x.p.id} 
              path={x.p.photo_path} 
              name={`${x.p.first_name} ${x.p.last_name}`} 
              onSaved={() => void qc.invalidateQueries({ queryKey: ['my-profile'] })} 
            />
          )}
          <div className="flex-1">
            <h2 className="text-lg font-bold text-white leading-tight">
              {x?.p ? `${x.p.first_name} ${x.p.last_name}`.trim() : t('Driver Partner', 'ड्राइवर साथी')}
            </h2>
            <p className="text-emerald-100 text-xs flex items-center gap-1 mt-0.5">
              <Phone size={12} /> {x?.p?.phone || '—'}
            </p>
            {x?.d?.vehicle_number && (
              <div className="mt-1.5 bg-black/20 backdrop-blur-sm rounded-lg px-2 py-1 text-xs text-emerald-50">
                <span className="font-semibold">{t('Vehicle Registered:', 'दर्ज गाड़ी:')}</span> {x.d.vehicle_number} ({x.d.vehicle_category})
                <br />
                <span className="text-[11px] opacity-90">{[x.d.vehicle_make, x.d.vehicle_model].filter(Boolean).join(' ')}</span>
              </div>
            )}
          </div>
          <div>
            <span className={`text-[11px] px-2.5 py-1 rounded-full font-bold shadow-sm ${x?.d?.is_verified ? 'bg-white text-emerald-700' : 'bg-amber-400 text-slate-900'}`}>
              {x?.d?.is_verified ? '✓ Active' : '⏳ Pending'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. PERSONAL DETAILS (READ OR EDIT FORM) */}
      <div className="panel bg-white border rounded-xl p-4">
        {editingProfile ? (
          <form onSubmit={submitProfile} className="signup-fields space-y-3" noValidate>
            <div className="flex justify-between items-center pb-2 border-b">
              <strong className="text-sm">{t('Edit Personal Details', 'व्यक्तिगत जानकारी बदलें')}</strong>
              <Button size="sm" variant="ghost" type="button" onClick={() => setEditingProfile(false)}>
                <X size={16} />
              </Button>
            </div>

            <label className="field">
              <span>{t('First name', 'नाम')} *</span>
              <Input value={values.first_name} onChange={(e) => setValues({ ...values, first_name: e.target.value })} required />
            </label>

            <label className="field">
              <span>{t('Last name', 'उपनाम')} *</span>
              <Input value={values.last_name} onChange={(e) => setValues({ ...values, last_name: e.target.value })} required />
            </label>

            <label className="field">
              <span>{t('Mobile (Locked)', 'मोबाइल नंबर (बदला नहीं जा सकता)')}</span>
              <Input value={values.phone} readOnly className="bg-slate-100 cursor-not-allowed" />
            </label>

            <label className="field">
              <span>{t('Emergency mobile (optional)', 'आपातकालीन मोबाइल (वैकल्पिक)')}</span>
              <Input 
                type="tel" 
                maxLength={10} 
                value={values.emergency_phone ?? ''} 
                onChange={(e) => setValues({ ...values, emergency_phone: e.target.value.replace(/\D/g, '') })} 
              />
            </label>

            {error && <p className="form-error text-xs">{error}</p>}

            <div className="flex gap-2">
              <Button type="submit" disabled={saving}>
                <Save size={14} className="mr-1" /> {saving ? t('Saving…', 'सेव हो रहा है…') : t('Save Changes', 'बदलाव सेव करें')}
              </Button>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditingProfile(false)}>
                {t('Cancel', 'रद्द करें')}
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <div className="flex justify-between items-center pb-2 border-b mb-3">
              <strong className="text-sm text-slate-800">{t('Personal Profile', 'व्यक्तिगत प्रोफ़ाइल')}</strong>
              <Button size="sm" variant="outline" onClick={edit} disabled={!x?.p}>
                <Pencil size={13} className="mr-1" /> {t('Edit', 'बदलें')}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500 block">{t('Name', 'नाम')}:</span>
                <strong className="text-slate-800">{x ? `${x.p?.first_name ?? ''} ${x.p?.last_name ?? ''}`.trim() : '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">{t('Mobile', 'मोबाइल')}:</span>
                <strong className="text-slate-800">{x?.p?.phone || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">{t('Emergency Mobile', 'आपातकालीन मोबाइल')}:</span>
                <strong className="text-slate-800">{x?.p?.emergency_phone || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">{t('Account Type', 'खाता प्रकार')}:</span>
                <strong className="text-slate-800 text-emerald-700">Driver Partner</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. VEHICLE CREDENTIALS CARD & FORM */}
      {x?.p?.id && <DocReupload userId={x.p.id} />}

      {/* 4. HELP & COMPLAINTS SECTION */}
      <div className="panel bg-blue-50/70 border border-blue-200 rounded-xl p-4">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <HelpCircle size={22} className="text-blue-600" />
            <div>
              <strong className="text-sm text-blue-900 block">{t('Help & Complaints', 'सहायता एवं शिकायत')}</strong>
              <p className="text-[11px] text-blue-700">{t('Payment issues, lost items, or app support.', 'पेमेंट समस्या, खोया सामान या कोई भी शिकायत।')}</p>
            </div>
          </div>
          <Button size="sm" variant={showSupport ? 'outline' : 'default'} onClick={() => setShowSupport(!showSupport)}>
            {showSupport ? t('Close', 'बंद करें') : t('Report Issue', 'शिकायत दर्ज करें')}
          </Button>
        </div>

        {showSupport && (
          <div className="mt-3 pt-3 border-t border-blue-200 space-y-3">
            <form onSubmit={handleTicketSubmit} className="space-y-2">
              <label className="field text-xs">
                <span>{t('Category', 'शिकायत की श्रेणी')} *</span>
                <select value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value)} className="w-full">
                  {TICKET_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{t(c.en, c.hi)}</option>
                  ))}
                </select>
              </label>

              <label className="field text-xs">
                <span>{t('Subject', 'विषय (संक्षेप में)')} *</span>
                <Input value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} placeholder="उदा. किराया नहीं मिला" required />
              </label>

              <label className="field text-xs">
                <span>{t('Details', 'समस्या का पूरा विवरण')} *</span>
                <Textarea rows={3} value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} placeholder="यहाँ विस्तार से लिखें..." required />
              </label>

              <Button type="submit" size="sm" className="w-full" disabled={ticketSubmitting}>
                {ticketSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
                {ticketSubmitting ? t('Submitting…', 'दर्ज हो रहा है…') : t('Submit Ticket', 'शिकायत सबमिट करें')}
              </Button>
              {ticketMsg && <p className="text-xs text-blue-800 font-medium text-center">{ticketMsg}</p>}
            </form>

            {/* Past Complaints List */}
            {myTickets.data && myTickets.data.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-blue-200">
                <span className="text-[11px] font-semibold text-blue-900 block">{t('Your Complaints History:', 'आपकी पिछली शिकायतें:')}</span>
                {myTickets.data.map((tk) => (
                  <div key={tk.id} className="bg-white rounded p-2 text-xs border border-blue-100">
                    <div className="flex justify-between items-center font-medium">
                      <span>{tk.subject}</span>
                      <span className={tk.status === 'resolved' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                        {tk.status === 'resolved' ? '✓ हल हुआ' : 'प्रक्रिया में'}
                      </span>
                    </div>
                    {tk.admin_notes && (
                      <p className="mt-1 text-[11px] bg-slate-50 p-1.5 rounded text-slate-700 border-l-2 border-blue-500">
                        <strong>एडमिन उत्तर:</strong> {tk.admin_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. SETTINGS & ACCOUNT MANAGEMENT CARD */}
      <div className="panel bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <strong className="text-sm flex items-center gap-2 text-slate-800 pb-2 border-b">
          <ShieldCheck size={18} className="text-primary" /> {t('Settings & Security', 'सेटिंग्स व सुरक्षा')}
        </strong>

        {/* Change Password Component */}
        {x?.p && <ChangePassword phone={x.p.phone} />}

        {/* Log Out */}
        <div className="flex justify-between items-center pt-2 border-t">
          <div>
            <strong className="text-xs block text-slate-800">{t('Log out', 'लॉग आउट')}</strong>
            <span className="text-[11px] text-slate-500">{t('Sign out from this device', 'इस फ़ोन से खाता लॉग आउट करें')}</span>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout} disabled={loggingOut}>
            {loggingOut ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
            <span className="ml-1">{t('Log out', 'लॉग आउट')}</span>
          </Button>
        </div>

        {/* Delete Account */}
        <div className="pt-2 border-t">
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <strong className="text-xs text-red-700 flex items-center gap-1.5">
              <AlertTriangle size={15} /> {t('Delete Account Permanently', 'खाता हमेशा के लिए हटाएं')}
            </strong>
            <p className="text-[11px] text-red-600 mt-0.5">
              {t('Once deleted, all your profile data and documents will be permanently wiped.', 'खाता डिलीट होने पर आपकी प्रोफ़ाइल व कागज़ात हमेशा के लिए मिट जाएँगे।')}
            </p>

            {deleteError && <p className="text-xs text-red-600 mt-1 font-semibold">{deleteError}</p>}

            {!confirmDelete ? (
              <Button variant="destructive" size="sm" className="mt-2 text-xs" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={13} className="mr-1" /> {t('Delete My Account', 'मेरा खाता डिलीट करें')}
              </Button>
            ) : (
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <Button variant="destructive" size="sm" onClick={handleDeleteAccount} disabled={deleting}>
                  {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  <span className="ml-1">{t('Yes, Delete', 'हाँ, हमेशा के लिए हटाएं')}</span>
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  {t('Cancel', 'रद्द करें')}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

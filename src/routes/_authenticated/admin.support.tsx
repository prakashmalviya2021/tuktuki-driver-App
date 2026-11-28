import { createFileRoute } from '@tanstack/react-router';
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Headphones,
  Search,
  UserCheck,
  ShieldAlert,
  AlertTriangle,
  UserMinus,
  Trash2,
  PhoneCall,
  CheckCircle2,
  Loader2,
  Calendar,
  Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/_authenticated/admin/support')({
  head: () => ({
    meta: [
      { title: 'Support & User Management · Tuktuki admin' },
      { name: 'description', content: 'Manage customer complaints and user accounts.' },
      { property: 'og:title', content: 'Tuktuki Support & Management' },
      { property: 'og:description', content: 'Manage complaints and users.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AdminSupportPage,
});

interface FoundUser {
  id: string;
  name: string;
  phone: string;
  isAdmin: boolean;
  isDriver: boolean;
  roles: string[];
}

type DateFilterType = 'today' | 'range' | 'month' | 'year' | 'all';

function AdminSupportPage() {
  const { t } = useLanguage();

  /* ========================================================
   * 1. यूज़र अकाउंट व रोल मैनेजमेंट स्टेट (ऊपर रहेगा)
   * ======================================================== */
  const [adminDeletePhone, setAdminDeletePhone] = useState('');
  const [searchingUser, setSearchingUser] = useState(false);
  const [foundUser, setFoundUser] = useState<FoundUser | null>(null);
  const [confirmAction, setConfirmAction] = useState<'remove_driver' | 'delete_entire' | null>(null);
  const [adminDeleteBusy, setAdminDeleteBusy] = useState(false);
  const [adminDeleteMsg, setAdminDeleteMsg] = useState('');

  /* ========================================================
   * 2. शिकायतें व फ़िल्टर स्टेट (नीचे रहेगा)
   * ======================================================== */
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterType>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notesState, setNotesState] = useState<Record<string, string>>({});

  // मोबाइल नंबर से यूज़र खोजना
  async function searchUserByPhone() {
    const clean = adminDeletePhone.trim().replace(/\D/g, '');
    if (clean.length < 10) {
      setAdminDeleteMsg('कृपया पूरा 10 अंकों का मोबाइल नंबर डालें।');
      return;
    }
    setSearchingUser(true);
    setFoundUser(null);
    setConfirmAction(null);
    setAdminDeleteMsg('');

    try {
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('id, full_name, mobile')
        .eq('mobile', clean)
        .maybeSingle();

      if (profErr) throw profErr;
      if (!profile) {
        setAdminDeleteMsg(`मोबाइल नंबर ${clean} से कोई यूज़र नहीं मिला।`);
        return;
      }

      const { data: rolesData, error: rolesErr } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', profile.id);

      if (rolesErr) throw rolesErr;

      const roles = (rolesData || []).map((r) => r.role);
      const isAdmin = roles.includes('admin');
      const isDriver = roles.includes('driver');

      setFoundUser({
        id: profile.id,
        name: profile.full_name || 'अज्ञात नाम',
        phone: profile.mobile,
        isAdmin,
        isDriver,
        roles,
      });
    } catch (err) {
      setAdminDeleteMsg('यूज़र खोजने में गड़बड़: ' + (err instanceof Error ? err.message : 'Error'));
    } finally {
      setSearchingUser(false);
    }
  }

  // रोल हटाना या अकाउंट डिलीट करना
  async function executeAction(action: 'remove_driver' | 'delete_entire') {
    if (!foundUser) return;
    setAdminDeleteBusy(true);
    setAdminDeleteMsg('');

    try {
      const { data, error } = await (supabase.rpc as any)('admin_manage_user_account', {
        p_mobile: adminDeletePhone.trim().replace(/\D/g, ''),
        p_action: action,
      });

      if (error) throw error;
      setAdminDeleteMsg(data || 'सफलतापूर्वक कार्य पूरा हुआ!');
      setFoundUser(null);
      setConfirmAction(null);
      setAdminDeletePhone('');
    } catch (err) {
      setAdminDeleteMsg('त्रुटि: ' + (err instanceof Error ? err.message : 'Action failed'));
    } finally {
      setAdminDeleteBusy(false);
    }
  }

  // शिकायतें लोड करना
  const tickets = useQuery({
    queryKey: ['admin-support-tickets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // शिकायत की स्थिति व नोट अपडेट करना
  async function updateTicket(id: string, status: string, notes?: string) {
    setUpdatingId(id);
    try {
      const updatePayload: { status: string; updated_at: string; admin_notes?: string } = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (notes !== undefined) updatePayload.admin_notes = notes;

      const { error } = await supabase.from('support_tickets').update(updatePayload).eq('id', id);
      if (error) throw error;
      void tickets.refetch();
    } catch (err) {
      alert('अपडेट करने में समस्या आई: ' + (err instanceof Error ? err.message : 'Error'));
    } finally {
      setUpdatingId(null);
    }
  }

  const categoryMap: Record<string, string> = {
    payment: '💳 किराया / पेमेंट समस्या',
    lost_item: '🎒 गाड़ी में सामान छूटा',
    dispute: '🚗 सवारी / ड्राइवर विवाद',
    app_issue: '📱 ऐप में समस्या',
    other: '❓ अन्य पूछताछ',
  };

  // तारीख और स्थिति के अनुसार फ़िल्टरिंग (Photo 5 Dropdown Logic)
  const filteredTickets = useMemo(() => {
    const raw = tickets.data ?? [];
    const now = new Date();

    return raw.filter((tk) => {
      const tDate = new Date(tk.created_at);

      // 1. तारीख फ़िल्टर
      if (dateFilter === 'today') {
        const isToday =
          tDate.getDate() === now.getDate() &&
          tDate.getMonth() === now.getMonth() &&
          tDate.getFullYear() === now.getFullYear();
        if (!isToday) return false;
      } else if (dateFilter === 'month') {
        const isThisMonth =
          tDate.getMonth() === now.getMonth() && tDate.getFullYear() === now.getFullYear();
        if (!isThisMonth) return false;
      } else if (dateFilter === 'year') {
        if (tDate.getFullYear() !== now.getFullYear()) return false;
      } else if (dateFilter === 'range') {
        if (startDate) {
          const s = new Date(startDate);
          s.setHours(0, 0, 0, 0);
          if (tDate < s) return false;
        }
        if (endDate) {
          const e = new Date(endDate);
          e.setHours(23, 59, 59, 999);
          if (tDate > e) return false;
        }
      }

      // 2. स्थिति फ़िल्टर
      if (statusFilter !== 'all' && tk.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [tickets.data, dateFilter, startDate, endDate, statusFilter]);

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* ========================================================
       * ऊपर: यूज़र अकाउंट व रोल मैनेजमेंट (Photo 4)
       * ======================================================== */}
      <section
        className="admin-card"
        style={{
          border: '2px solid hsl(var(--destructive) / 0.35)',
          borderRadius: '10px',
          padding: '1.25rem',
          background: '#fff',
        }}
      >
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'hsl(var(--destructive))', margin: '0 0 0.5rem 0', fontSize: '1.25rem' }}>
          <Trash2 size={22} />
          {t('User Account & Role Management', 'यूज़र खाता व रोल प्रबंधन (मोबाइल नंबर द्वारा)')}
        </h2>
        <p className="muted small" style={{ marginBottom: '1rem' }}>
          {t(
            'Enter 10-digit mobile number. You can either remove only the Driver role (keeping Rider account intact) or delete the entire account.',
            'मोबाइल नंबर डालें। आप चाहें तो केवल ड्राइवर पद हटा सकते हैं (सवारी चालू रहेगी) या पूरा खाता हमेशा के लिए हटा सकते हैं।'
          )}
        </p>

        {/* 1. मोबाइल नंबर इनपुट और खोज */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="tel"
            placeholder="10 अंकों का मोबाइल नंबर (उदा. 9589293530)"
            maxLength={10}
            value={adminDeletePhone}
            onChange={(e) => {
              setAdminDeletePhone(e.target.value.replace(/\D/g, ''));
              setFoundUser(null);
              setConfirmAction(null);
              setAdminDeleteMsg('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void searchUserByPhone();
              }
            }}
            style={{ padding: '0.6rem 0.85rem', borderRadius: '6px', border: '1px solid #ccc', minWidth: '260px', fontSize: '0.95rem' }}
          />
          <Button type="button" onClick={() => void searchUserByPhone()} disabled={searchingUser || adminDeletePhone.length < 10}>
            {searchingUser ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            यूज़र खोजें (Verify User)
          </Button>
        </div>

        {/* 2. यूज़र सत्यापन कार्ड */}
        {foundUser && (
          <div style={{ marginTop: '1.25rem', padding: '1.2rem', borderRadius: '8px', background: foundUser.isAdmin ? '#ffeeee' : 'hsl(var(--accent) / 0.12)', border: '1px solid hsl(var(--border))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
              {foundUser.isAdmin ? <ShieldAlert size={22} color="red" /> : <UserCheck size={22} color="green" />}
              <strong style={{ fontSize: '1.1rem' }}>खाता सत्यापन (User Details):</strong>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.4rem 1.2rem', fontSize: '0.95rem', margin: '0.6rem 0' }}>
              <span className="muted">यूज़र का नाम:</span>
              <strong style={{ fontSize: '1.05rem' }}>{foundUser.name}</strong>
              <span className="muted">मोबाइल नंबर:</span>
              <span>{foundUser.phone}</span>
              <span className="muted">वर्तमान भूमिकाएँ:</span>
              <span style={{ fontWeight: 600 }}>{foundUser.roles.join(', ') || 'rider'}</span>
            </div>

            {/* यदि एडमिन है तो ब्लॉक */}
            {foundUser.isAdmin ? (
              <div style={{ marginTop: '0.85rem', padding: '0.6rem 0.85rem', background: 'red', color: 'white', borderRadius: '6px', fontWeight: 600 }}>
                सुरक्षा लॉक: यह एडमिन खाता है! इसे यहाँ से कभी डिलीट या संशोधित नहीं किया जा सकता।
              </div>
            ) : (
              /* यदि सामान्य यूज़र है तो 2 अलग विकल्प */
              <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px dashed #ccc' }}>
                {!confirmAction ? (
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {foundUser.isDriver && (
                      <Button
                        variant="secondary"
                        type="button"
                        onClick={() => setConfirmAction('remove_driver')}
                        style={{ background: '#e07a00', color: '#fff' }}
                      >
                        <UserMinus size={16} />
                        सिर्फ ड्राइवर पद हटाएं (सवारी रखें)
                      </Button>
                    )}

                    <Button
                      variant="destructive"
                      type="button"
                      onClick={() => setConfirmAction('delete_entire')}
                    >
                      <Trash2 size={16} />
                      पूरा अकाउंट हमेशा के लिए हटाएं
                    </Button>
                  </div>
                ) : (
                  <div style={{ background: '#fff2f2', padding: '1rem', borderRadius: '8px', border: '1px solid red' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'red', fontWeight: 600, marginBottom: '0.75rem' }}>
                      <AlertTriangle size={20} />
                      {confirmAction === 'remove_driver'
                        ? `क्या आप वाकई ${foundUser.name} का 'ड्राइवर' पद हटाना चाहते हैं? (सवारी खाता चलता रहेगा)`
                        : `क्या आप वाकई ${foundUser.name} का 'पूरा अकाउंट' हमेशा के लिए हटाना चाहते हैं? यह वापस नहीं आएगा!`}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button
                        variant="destructive"
                        type="button"
                        disabled={adminDeleteBusy}
                        onClick={() => void executeAction(confirmAction)}
                      >
                        {adminDeleteBusy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                        हाँ, पुष्टि करें
                      </Button>
                      <Button
                        variant="outline"
                        type="button"
                        disabled={adminDeleteBusy}
                        onClick={() => setConfirmAction(null)}
                      >
                        रद्द करें (Cancel)
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {adminDeleteMsg && (
          <p
            style={{
              marginTop: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: '6px',
              fontWeight: 600,
              background: adminDeleteMsg.startsWith('सफलता') ? '#e6f9e6' : '#fde8e8',
              color: adminDeleteMsg.startsWith('सफलता') ? '#0f6f0f' : '#c51a1a',
              border: `1px solid ${adminDeleteMsg.startsWith('सफलता') ? '#99e599' : '#fca5a5'}`,
            }}
          >
            {adminDeleteMsg}
          </p>
        )}
      </section>

      {/* ========================================================
       * नीचे: सहायता एवं शिकायत प्रबंधन (Photo 2, 3, 5)
       * ======================================================== */}
      <section
        className="admin-card"
        style={{
          border: '1px solid #bfdbfe',
          background: '#f8fafc',
          borderRadius: '10px',
          padding: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.8rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Headphones size={26} style={{ color: '#2563eb' }} />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#1e3a8a' }}>
                {t('Support & Complaints Management', 'सहायता एवं शिकायत प्रबंधन')}
              </h2>
              <p className="muted small" style={{ margin: '0.15rem 0 0' }}>
                {t('Review customer and driver complaints, call them, and mark resolved.', 'सवारियों व ड्राइवरों की शिकायतें देखें, सीधे कॉल करें और हल करें।')}
              </p>
            </div>
          </div>

          {/* फ़िल्टर कंट्रोल्स (तारीख ड्रॉपडाउन + स्थिति बटन) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {/* तारीख ड्रॉपडाउन (Photo 5) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.2rem 0.5rem' }}>
              <Filter size={15} style={{ color: '#0f766e' }} />
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateFilterType)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  color: '#0f172a',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="today">Today (Daily)</option>
                <option value="range">Date to Date</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
                <option value="all">All Complaints</option>
              </select>
            </div>

            {/* स्थिति फ़िल्टर टैब्स (Photo 3) */}
            <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((f) => (
                <Button
                  key={f}
                  size="sm"
                  variant={statusFilter === f ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(f)}
                >
                  {f === 'all' && `सभी (${tickets.data?.length ?? 0})`}
                  {f === 'open' && `🟡 लंबित (${tickets.data?.filter((x) => x.status === 'open').length ?? 0})`}
                  {f === 'in_progress' && `🔵 प्रक्रिया में (${tickets.data?.filter((x) => x.status === 'in_progress').length ?? 0})`}
                  {f === 'resolved' && `🟢 हल हुए (${tickets.data?.filter((x) => x.status === 'resolved').length ?? 0})`}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* यदि Date to Date चुना है तो कस्टम तारीख चुनने का इनपुट */}
        {dateFilter === 'range' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#e0f2fe', padding: '0.6rem 0.9rem', borderRadius: '6px', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <Calendar size={16} style={{ color: '#0284c7' }} />
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0369a1' }}>शुरुआती तारीख:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid #94a3b8', fontSize: '0.85rem' }}
            />
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0369a1' }}>अंतिम तारीख:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid #94a3b8', fontSize: '0.85rem' }}
            />
          </div>
        )}

        {tickets.isLoading && <p className="small muted">शिकायतें लोड हो रही हैं…</p>}
        {tickets.isError && <p className="form-error">शिकायतें लोड करने में समस्या आई।</p>}

        {filteredTickets.length === 0 && !tickets.isLoading && (
          <p className="muted" style={{ padding: '1.5rem', textAlign: 'center', background: '#fff', borderRadius: '8px' }}>
            इस फ़िल्टर में कोई शिकायत नहीं मिली।
          </p>
        )}

        {/* शिकायतों की सूची */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredTickets.map((tk) => {
            const isBusy = updatingId === tk.id;
            const currentNotes = notesState[tk.id] !== undefined ? notesState[tk.id] : (tk.admin_notes ?? '');

            return (
              <div
                key={tk.id}
                style={{
                  background: '#fff',
                  borderRadius: '8px',
                  padding: '1rem 1.25rem',
                  border: `1px solid ${tk.status === 'resolved' ? '#bbf7d0' : tk.status === 'in_progress' ? '#bfdbfe' : '#fde047'}`,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: '#f1f5f9',
                        color: '#334155',
                        marginRight: '0.5rem',
                      }}
                    >
                      {categoryMap[tk.category] || tk.category}
                    </span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: tk.role === 'driver' ? '#ffedd5' : '#e0e7ff',
                        color: tk.role === 'driver' ? '#9a3412' : '#3730a3',
                      }}
                    >
                      {tk.role === 'driver' ? '🛺 ड्राइवर' : '🚶 सवारी'}
                    </span>
                    <h3 style={{ margin: '0.4rem 0 0.2rem', fontSize: '1.05rem', color: '#0f172a' }}>
                      {tk.subject}
                    </h3>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <a
                      href={`tel:${tk.phone}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: '#16a34a',
                        color: '#fff',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <PhoneCall size={14} />
                      कॉल करें ({tk.phone})
                    </a>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {new Date(tk.created_at).toLocaleString('hi-IN')}
                    </span>
                  </div>
                </div>

                {/* यूज़र का विवरण व समस्या (Photo 3) */}
                <div style={{ margin: '0.6rem 0', background: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                  <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '0.35rem' }}>
                    <strong>नाम:</strong> {tk.user_name || 'अज्ञात'} | <strong>मोबाइल:</strong> {tk.phone}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#1e293b', whiteSpace: 'pre-wrap' }}>
                    {tk.description}
                  </p>
                </div>

                {/* एडमिन समाधान इनपुट व ऐक्शन बटन (Photo 3) */}
                <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="एडमिन समाधान नोट लिखें (उदा. पैसे वापस कर दिए गए या सामान ड्राइवर से दिलवा दिया)..."
                      value={currentNotes}
                      onChange={(e) => setNotesState({ ...notesState, [tk.id]: e.target.value })}
                      style={{
                        flex: 1,
                        minWidth: '240px',
                        padding: '0.4rem 0.75rem',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                      }}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => updateTicket(tk.id, tk.status, currentNotes)}
                    >
                      नोट सेव करें
                    </Button>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>स्थिति बदलें:</span>
                    <Button
                      size="sm"
                      variant={tk.status === 'open' ? 'secondary' : 'ghost'}
                      disabled={isBusy}
                      onClick={() => updateTicket(tk.id, 'open', currentNotes)}
                    >
                      🟡 लंबित (Open)
                    </Button>
                    <Button
                      size="sm"
                      variant={tk.status === 'in_progress' ? 'secondary' : 'ghost'}
                      disabled={isBusy}
                      onClick={() => updateTicket(tk.id, 'in_progress', currentNotes)}
                    >
                      🔵 प्रक्रिया में
                    </Button>
                    <Button
                      size="sm"
                      variant={tk.status === 'resolved' ? 'default' : 'outline'}
                      disabled={isBusy}
                      style={tk.status === 'resolved' ? { background: '#16a34a', color: '#fff' } : { borderColor: '#16a34a', color: '#16a34a' }}
                      onClick={() => updateTicket(tk.id, 'resolved', currentNotes)}
                    >
                      <CheckCircle2 size={14} style={{ marginRight: '4px' }} />
                      🟢 हल हुआ (Mark Resolved)
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

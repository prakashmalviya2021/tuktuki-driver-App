import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { addChangeToRiderWallet } from '@/lib/wallet.functions';
import { Filter, Calendar } from 'lucide-react';

export const Route = createFileRoute('/_authenticated/app/wallet')({
  head: () => ({
    meta: [
      { title: 'My Wallet | Tuktuki' },
      { name: 'description', content: 'View your Tuktuki balance, earnings, and trip ledger.' },
      { property: 'og:title', content: 'My Wallet | Tuktuki' },
      { property: 'og:description', content: 'View your Tuktuki balance, earnings, and trip ledger.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: WalletPage,
});

type DateFilterType = 'today' | 'range' | 'month' | 'year' | 'all';

function WalletPage() {
  const { t } = useLanguage();
  const qc = useQueryClient();

  const [dateFilter, setDateFilter] = useState<DateFilterType>('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [trip, setTrip] = useState('');
  const [amt, setAmt] = useState('');
  const [msg, setMsg] = useState('');

  const w = useQuery({
    queryKey: ['wallet'],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const id = u.user!.id;
      const [wal, led, roles, trips] = await Promise.all([
        supabase.from('user_wallets').select('balance').eq('user_id', id).maybeSingle(),
        supabase.from('ledger').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(200),
        supabase.from('user_roles').select('role').eq('user_id', id),
        supabase
          .from('trips')
          .select('id,pickup_address,drop_address,fare,created_at,status,payment_mode,driver_id,rider_id,vehicle_category')
          .or(`driver_id.eq.${id},rider_id.eq.${id}`)
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      const all = trips.data ?? [];
      return {
        id,
        history: all,
        balance: Number(wal.data?.balance ?? 0),
        ledger: led.data ?? [],
        driver: !!roles.data?.some((r) => r.role === 'driver'),
        trips: all.filter((x) => x.driver_id === id && x.payment_mode === 'cash' && x.status === 'completed'),
      };
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel(`wallet-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_wallets' }, () =>
        void qc.invalidateQueries({ queryKey: ['wallet'] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [qc]);

  async function adjust() {
    setMsg('');
    try {
      await addChangeToRiderWallet({ data: { tripId: trip, amount: Number(amt) } });
      setMsg(t('Change added to rider wallet.', 'छुट्टे पैसे वॉलेट में डाल दिए।'));
      setAmt('');
      void qc.invalidateQueries({ queryKey: ['wallet'] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    }
  }

  const d = w.data;
  const dues = d && d.balance < 0 ? -d.balance : 0;

  // फ़िल्टर के अनुसार सफ़र सूची
  const filteredHistory = useMemo(() => {
    const raw = d?.history ?? [];
    const now = new Date();

    return raw.filter((x) => {
      const tDate = new Date(x.created_at);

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
      return true;
    });
  }, [d?.history, dateFilter, startDate, endDate]);

  // चुने गए फ़िल्टर के अनुसार कुल कमाई (Earnings)
  const totalEarnings = useMemo(() => {
    return filteredHistory
      .filter((x) => x.status === 'completed' && (d?.driver ? x.driver_id === d.id : true))
      .reduce((sum, x) => sum + Number(x.fare || 0), 0);
  }, [filteredHistory, d?.driver, d?.id]);

  return (
    <section className="app-page">
      <h1>{t('My Wallet', 'बटुआ')}</h1>

      {/* Photo 2 जैसे रंगीन कार्ड: बैलेंस (गहरा हरा) और बकाया (गहरा लाल) */}
      <div className="wallet-cards" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '1.25rem' }}>
        <div
          className="stat-card"
          style={{
            background: '#047857',
            border: 'none',
            borderRadius: '16px',
            padding: '16px',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(4, 120, 87, 0.25)',
          }}
        >
          <span style={{ color: '#d1fae5', fontSize: '13px', fontWeight: 600 }}>{t('Balance', 'बैलेंस')}</span>
          <strong style={{ display: 'block', fontSize: '28px', color: '#ffffff', marginTop: '6px' }}>
            ₹{d ? Math.max(d.balance, 0).toFixed(2) : '—'}
          </strong>
        </div>

        <div
          className="stat-card"
          style={{
            background: '#991b1b',
            border: 'none',
            borderRadius: '16px',
            padding: '16px',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(153, 27, 27, 0.25)',
          }}
        >
          <span style={{ color: '#fee2e2', fontSize: '13px', fontWeight: 600 }}>{t('Dues', 'बकाया')}</span>
          <strong style={{ display: 'block', fontSize: '28px', color: '#ffffff', marginTop: '6px' }}>
            ₹{dues.toFixed(2)}
          </strong>
        </div>
      </div>

      {/* ड्राइवर के लिए: छुट्टे पैसे वॉलेट में डालें */}
      {d?.driver && (
        <div className="panel" style={{ marginBottom: '1.5rem' }}>
          <h2>{t('Add Change to Rider Wallet', 'छुट्टे पैसे वॉलेट में डालें')}</h2>
          <label className="field">
            <span>{t('Cash trip', 'नकद सवारी')}</span>
            <select value={trip} onChange={(e) => setTrip(e.target.value)}>
              <option value="">{t('Select trip', 'सवारी चुनें')}</option>
              {d.trips.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.pickup_address} → {x.drop_address} · ₹{x.fare}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('Amount (₹, max 500)', 'राशि (₹, अधिकतम 500)')}</span>
            <input
              type="number"
              min={1}
              max={500}
              value={amt}
              onChange={(e) => setAmt(e.target.value)}
            />
          </label>
          <Button disabled={!trip || !(Number(amt) > 0)} onClick={adjust}>
            {t('Add to wallet', 'वॉलेट में डालें')}
          </Button>
          {msg && <p role="status" className="form-note">{msg}</p>}
        </div>
      )}

      {/* सफ़र इतिहास हेडर: Photo 3 व Photo 4 अनुसार + बीच में फ़िल्टर अनुसार कमाई */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          marginTop: '1.5rem',
          marginBottom: '0.75rem',
        }}
      >
        {/* बाएँ: शीर्षक और काउंट बैज (Photo 3) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
            {t('Ride history', 'सफ़र का इतिहास')}
          </h2>
          <span
            style={{
              background: '#dcfce7',
              color: '#15803d',
              fontWeight: 700,
              fontSize: '0.82rem',
              padding: '2px 9px',
              borderRadius: '9999px',
              border: '1px solid #86efac',
            }}
          >
            {filteredHistory.length}
          </span>
        </div>

        {/* बीच में: फ़िल्टर अनुसार कुल कमाई (आपका नया अपडेट) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: '#ecfdf5',
            border: '1.5px solid #6ee7b7',
            padding: '5px 12px',
            borderRadius: '10px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#065f46', fontWeight: 600 }}>
            {d?.driver ? t('Earnings', 'कुल कमाई') : t('Total Fare', 'कुल किराया')}:
          </span>
          <strong style={{ fontSize: '1.05rem', color: '#047857', fontWeight: 800 }}>
            ₹{totalEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </strong>
        </div>

        {/* दाएँ: तारीख फ़िल्टर ड्रॉपडाउन (Photo 3 & Photo 4) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: '#ffffff',
            border: '1.5px solid #0f766e',
            borderRadius: '9999px',
            padding: '4px 12px',
          }}
        >
          <Filter size={15} style={{ color: '#0f766e' }} />
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilterType)}
            style={{
              border: 'none',
              background: 'transparent',
              fontWeight: 600,
              fontSize: '0.88rem',
              color: '#0f172a',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="today">Today (Daily)</option>
            <option value="range">Date to Date</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
            <option value="all">All Rides</option>
          </select>
        </div>
      </div>

      {/* यदि Date to Date चुना है तो तारीख इनपुट */}
      {dateFilter === 'range' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            padding: '8px 12px',
            borderRadius: '10px',
            marginBottom: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <Calendar size={16} style={{ color: '#047857' }} />
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#065f46' }}>
            {t('From', 'शुरुआत')}:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #86efac', fontSize: '0.85rem' }}
          />
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#065f46' }}>
            {t('To', 'समाप्ति')}:
          </span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #86efac', fontSize: '0.85rem' }}
          />
        </div>
      )}

      {/* सफ़र की सूची */}
      {filteredHistory.length ? (
        filteredHistory.map((x) => (
          <div key={x.id} className="list-row">
            <div>
              <strong>
                {x.pickup_address} → {x.drop_address}
              </strong>
              <span className="muted">
                {new Date(x.created_at).toLocaleString()} ·{' '}
                {x.driver_id === d?.id ? t('As driver', 'ड्राइवर के रूप में') : t('As rider', 'सवारी के रूप में')} ·{' '}
                {x.vehicle_category} ·{' '}
                {(
                  {
                    completed: t('Completed', 'पूरी'),
                    cancelled: t('Cancelled', 'रद्द'),
                    requested: t('Requested', 'अनुरोधित'),
                    accepted: t('Accepted', 'स्वीकृत'),
                    in_progress: t('In progress', 'जारी'),
                  } as Record<string, string>
                )[x.status] ?? x.status}
              </span>
            </div>
            <b>₹{x.fare}</b>
          </div>
        ))
      ) : (
        <p className="muted">{t('No rides found for this filter.', 'इस फ़िल्टर में कोई सफ़र नहीं मिला।')}</p>
      )}

      {/* लेन-देन इतिहास */}
      <h2 style={{ marginTop: '1.75rem' }}>{t('Ledger history', 'लेन-देन इतिहास')}</h2>
      {d?.ledger.length ? (
        d.ledger.map((l) => (
          <div key={l.id} className="list-row">
            <div>
              <strong>{l.note ?? l.kind}</strong>
              <span className="muted">
                {new Date(l.created_at).toLocaleString()}
                {l.trip_id ? ` · ${t('Trip', 'सवारी')} ${l.trip_id.slice(0, 8)}` : ''}
              </span>
            </div>
            <b className={Number(l.amount) < 0 ? 'neg' : 'pos'}>
              {Number(l.amount) < 0 ? '-' : '+'}₹{Math.abs(Number(l.amount)).toFixed(2)}
            </b>
          </div>
        ))
      ) : (
        <p className="muted">{t('No transactions yet.', 'अभी कोई लेन-देन नहीं।')}</p>
      )}
    </section>
  );
}

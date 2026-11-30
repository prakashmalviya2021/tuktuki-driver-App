import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
import { Filter, Calendar } from 'lucide-react';
import { DriverUpiCard } from '@/components/trip-extras';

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
      };
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel('wallet-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ledger' }, () => {
        void qc.invalidateQueries({ queryKey: ['wallet'] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [qc]);

  const filteredHistory = useMemo(() => {
    const list = w.data?.history ?? [];
    const now = new Date();

    return list.filter((item) => {
      const itemDate = new Date(item.created_at);

      if (dateFilter === 'today') {
        return (
          itemDate.getFullYear() === now.getFullYear() &&
          itemDate.getMonth() === now.getMonth() &&
          itemDate.getDate() === now.getDate()
        );
      }

      if (dateFilter === 'month') {
        return (
          itemDate.getFullYear() === now.getFullYear() &&
          itemDate.getMonth() === now.getMonth()
        );
      }

      if (dateFilter === 'year') {
        return itemDate.getFullYear() === now.getFullYear();
      }

      if (dateFilter === 'range') {
        if (!startDate && !endDate) return true;
        const start = startDate ? new Date(startDate + 'T00:00:00') : new Date(0);
        const end = endDate ? new Date(endDate + 'T23:59:59') : new Date(8640000000000000);
        return itemDate >= start && itemDate <= end;
      }

      return true;
    });
  }, [w.data?.history, dateFilter, startDate, endDate]);

  const totalFilteredEarnings = useMemo(() => {
    return filteredHistory
      .filter((t) => t.status === 'completed')
      .reduce((sum, item) => sum + Number(item.fare || 0), 0);
  }, [filteredHistory]);

  const balance = w.data?.balance ?? 0;
  const greenBalance = balance > 0 ? balance : 0;
  const redDues = balance < 0 ? Math.abs(balance) : 0;

  return (
    <section className="app-page" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}>
      <h1>{t('My Wallet', 'बटुआ')}</h1>

      {/* पेमेंट लेने के लिए ड्राइवर की UPI ID व QR कोड (बैलेंस कार्ड के ऊपर) */}
      {w.data?.driver && w.data?.id && (
        <div style={{ marginBottom: '1.25rem', width: '100%', maxWidth: '100%' }}>
          <DriverUpiCard userId={w.data.id} name="Driver Partner" />
        </div>
      )}

      {/* बैलेंस (हरा) और बकाया (लाल) कार्ड */}
      <div className="wallet-cards" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1.25rem', width: '100%' }}>
        <div
          className="stat-card"
          style={{
            background: '#047857',
            border: 'none',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '1rem',
            textAlign: 'center',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          <div style={{ fontSize: '0.85rem', fontWeight: 500, opacity: 0.9 }}>
            {t('Balance', 'बैलेंस')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '4px' }}>
            ₹{greenBalance}
          </div>
        </div>

        <div
          className="stat-card"
          style={{
            background: '#b91c1c',
            border: 'none',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '1rem',
            textAlign: 'center',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          <div style={{ fontSize: '0.85rem', fontWeight: 500, opacity: 0.9 }}>
            {t('Dues', 'बकाया')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '4px' }}>
            ₹{redDues}
          </div>
        </div>
      </div>

      {/* राइड हिस्ट्री व फ़िल्टर हेडर */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginTop: '1.25rem',
          marginBottom: '0.75rem',
          width: '100%',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
          {t('Ride history', 'राइड हिस्ट्री')} ({filteredHistory.length})
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Filter size={16} className="text-muted-foreground" />
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilterType)}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--background)',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            <option value="today">{t('Today', 'आज')}</option>
            <option value="range">{t('Date to Date', 'तारीख से तारीख')}</option>
            <option value="month">{t('This Month', 'इस महीने')}</option>
            <option value="year">{t('This Year', 'इस वर्ष')}</option>
            <option value="all">{t('All Rides', 'सभी राइड्स')}</option>
          </select>
        </div>
      </div>

      {/* तारीख से तारीख (Date Range) इनपुट बॉक्सेज़ */}
      {dateFilter === 'range' && (
        <div
          className="panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            marginBottom: '1rem',
            padding: '0.75rem',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
            <Calendar size={16} className="text-muted-foreground shrink-0" />
            <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>{t('From', 'से')}:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '5px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                fontSize: '0.85rem',
                background: 'var(--background)',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
            <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>{t('To', 'तक')}:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '5px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                fontSize: '0.85rem',
                background: 'var(--background)',
              }}
            />
          </div>
        </div>
      )}

      {/* चुने हुए समय की कुल कमाई (Total Earnings) */}
      <div
        className="panel"
        style={{
          background: 'hsl(var(--muted) / 0.5)',
          padding: '0.75rem 1rem',
          borderRadius: '10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>
          {t('Total Earnings in selected period', 'चुने हुए समय की कुल कमाई')}:
        </span>
        <strong style={{ fontSize: '1.2rem', color: '#047857', flexShrink: 0 }}>
          ₹{totalFilteredEarnings}
        </strong>
      </div>

      {/* राइड लिस्ट - 100% मोबाइल फिटिंग कार्ड्स */}
      {filteredHistory.length === 0 ? (
        <p className="muted">{t('No rides found for this period.', 'इस समय में कोई राइड नहीं मिली।')}</p>
      ) : (
        <div className="history-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
          {filteredHistory.map((trip) => {
            const isCompleted = trip.status === 'completed';
            const isCancelled = trip.status === 'cancelled';
            return (
              <div
                key={trip.id}
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '0.85rem 1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  width: '100%',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                {/* ऊपरी पंक्ति: स्टेटस बैज + तारीख/समय और दाईं ओर किराया राशि */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontWeight: 600,
                        background: isCompleted ? '#dcfce7' : isCancelled ? '#fee2e2' : '#fef3c7',
                        color: isCompleted ? '#15803d' : isCancelled ? '#b91c1c' : '#b45309',
                        textTransform: 'capitalize',
                      }}
                    >
                      {trip.status}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--muted-foreground)' }}>
                      {new Date(trip.created_at).toLocaleDateString()} {new Date(trip.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: isCompleted ? '#047857' : 'inherit', lineHeight: 1.1 }}>
                      ₹{trip.fare}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted-foreground)', textTransform: 'capitalize', marginTop: '2px' }}>
                      {trip.payment_mode || 'cash'}
                    </div>
                  </div>
                </div>

                {/* पता पंक्ति: पिकअप व ड्रॉप अलग-अलग लाइनों में जो कभी स्क्रीन से बाहर नहीं जाएँगी */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82rem', marginTop: '2px', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.35 }}>
                    <span style={{ color: '#16a34a', flexShrink: 0, marginTop: '2px' }}>🟢</span>
                    <span style={{ color: 'var(--foreground)' }}>
                      {trip.pickup_address || t('Pickup location', 'पिकअप स्थान')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.35 }}>
                    <span style={{ color: '#dc2626', flexShrink: 0, marginTop: '2px' }}>🔴</span>
                    <span style={{ color: 'var(--muted-foreground)' }}>
                      {trip.drop_address || t('Drop location', 'ड्रॉप स्थान')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

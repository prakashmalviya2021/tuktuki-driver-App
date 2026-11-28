import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { Megaphone, IndianRupee, ListChecks, FileCheck2, Wallet, Bell, Headphones } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/_authenticated/admin')({
  ssr: false,
  beforeLoad: async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data } = await supabase.rpc('has_role', { _user_id: u.user!.id, _role: 'admin' });
    if (!data) throw redirect({ to: '/app' });
  },
  head: () => ({
    meta: [
      { title: 'Admin · Tuktuki' },
      { name: 'description', content: 'Tuktuki admin panel.' },
      { property: 'og:title', content: 'Tuktuki admin' },
      { property: 'og:description', content: 'Tuktuki admin panel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { t } = useLanguage();
  const tabs = [
    { to: '/admin' as const, i: Megaphone, l: t('Ads', 'विज्ञापन') },
    { to: '/admin/fares' as const, i: IndianRupee, l: t('Fares', 'किराया') },
    { to: '/admin/fields' as const, i: ListChecks, l: t('Form rules', 'फॉर्म नियम कंट्रोलर') },
    { to: '/admin/documents' as const, i: FileCheck2, l: t('Documents', 'दस्तावेज़') },
    { to: '/admin/wallet' as const, i: Wallet, l: t('Wallet', 'वॉलेट') },
    { to: '/admin/broadcasts' as const, i: Bell, l: t('Announcements', 'घोषणा') },
    { to: '/admin/support' as const, i: Headphones, l: t('Support & Complaints', 'सहायता व शिकायत') },
  ];

  return (
    <div className="admin-shell">
      <nav className="admin-tabs">
        {tabs.map((x) => (
          <Link key={x.to} to={x.to} activeOptions={{ exact: true }} activeProps={{ className: 'active' }}>
            <x.i size={16} />
            {x.l}
          </Link>
        ))}
      </nav>
      <div className="admin-body">
        <Outlet />
      </div>
    </div>
  );
}

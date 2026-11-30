import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';

export const Route = createFileRoute('/_authenticated')({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    // यदि यूज़र लॉग इन नहीं है, तो सीधे होम पेज पर भेजें (सवारी लॉगिन पर कभी नहीं)
    if (!data.user) {
      throw redirect({ to: '/' });
    }
  },
  component: () => <Outlet />,
});

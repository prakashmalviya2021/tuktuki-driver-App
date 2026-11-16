import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { profileSaveSchema, isDuplicateMobile, isPhoneLogin } from '@/lib/profile-rules';

export const updateMyProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileSaveSchema)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const phoneLogin = isPhoneLogin(authUser?.user?.email);
    const names = { first_name: data.first_name.trim(), last_name: data.last_name.trim(), emergency_phone: data.emergency_phone ? data.emergency_phone : null, updated_at: new Date().toISOString() };

    if (!phoneLogin) {
      // Email-login accounts (admin): keep their login and phone, save the rest directly.
      const { data: row } = await supabaseAdmin.from('profiles').select('phone').eq('id', context.userId).maybeSingle();
      const { error } = await supabaseAdmin.from('profiles').upsert({ id: context.userId, phone: row?.phone ?? 'admin', ...names });
      if (error) console.error('profile save failed', error.message);
      return error ? { saved: false, error: 'unavailable' } as const : { saved: true } as const;
    }
    if (!data.phone) return { saved: false, error: 'unavailable' } as const;
    const { data: existing, error: lookupError } = await supabaseAdmin.from('profiles').select('id').eq('phone', data.phone).neq('id', context.userId).maybeSingle();
    if (lookupError) return { saved: false, error: 'unavailable' } as const;
    if (existing) return { saved: false, error: 'duplicate_mobile' } as const;
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      email: `${data.phone}@tuktuki.local`, email_confirm: true,
      user_metadata: { ...authUser?.user?.user_metadata, ...data, profile_edit: { ...data, revision: crypto.randomUUID() } },
    });
    if (error) return { saved: false, error: isDuplicateMobile(error) ? 'duplicate_mobile' : 'unavailable' } as const;
    const { error: upError } = await supabaseAdmin.from('profiles').upsert({ id: context.userId, ...names, phone: data.phone });
    if (upError) console.error('profile save failed', upError.message);
    if (upError) return { saved: false, error: isDuplicateMobile(upError) ? 'duplicate_mobile' : 'unavailable' } as const;
    return { saved: true } as const;
  });

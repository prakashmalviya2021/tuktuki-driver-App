import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { profileEditSchema, isDuplicateMobile } from '@/lib/profile-rules';

export const updateMyProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileEditSchema)
  .handler(async ({ data, context }) => {
    const { data: own, error: readError } = await context.supabase.from('profiles').select('id').eq('id', context.userId).single();
    if (readError || !own) return { saved: false, error: 'unavailable' } as const;
    // Privileged Auth updates are restricted to the verified caller's own ID.
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: existing, error: lookupError } = await supabaseAdmin.from('profiles').select('id').eq('phone', data.phone).neq('id', context.userId).maybeSingle();
    if (lookupError) return { saved: false, error: 'unavailable' } as const;
    if (existing) return { saved: false, error: 'duplicate_mobile' } as const;
    // The Auth lifecycle trigger saves profile fields in the same transaction.
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      email: `${data.phone}@tuktuki.local`, email_confirm: true,
      user_metadata: { ...data, profile_edit: { ...data, revision: crypto.randomUUID() } },
    });
    if (error) return { saved: false, error: isDuplicateMobile(error) ? 'duplicate_mobile' : 'unavailable' } as const;
    // Direct write so the profile is saved even if the Auth sync trigger is absent.
    const { error: upError } = await supabaseAdmin.from('profiles').update({
      first_name: data.first_name.trim(), last_name: data.last_name.trim(), phone: data.phone,
      emergency_phone: data.emergency_phone ? data.emergency_phone : null, updated_at: new Date().toISOString(),
    }).eq('id', context.userId);
    if (upError) return { saved: false, error: isDuplicateMobile(upError) ? 'duplicate_mobile' : 'unavailable' } as const;
    return { saved: true } as const;
  });
import type { SupabaseClient } from '@supabase/supabase-js';
import { planFromStatus } from './_stripeSync.js';

/**
 * サーバー側で「この人は Pro か」を決める（ブラウザの申告は信じない）。
 * subscriptions テーブルの plan と status の両方が Pro を示すときだけ true。
 * 読めなかったときは安全側（false）に倒す。
 */
export async function isProUser(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('plan, status')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return false;
  return data.plan === 'pro' && planFromStatus(String(data.status)) === 'pro';
}

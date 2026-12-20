import { adminRoute, json, fail } from '@/lib/api';
import { runDaily } from '@/lib/daily';

export const dynamic = 'force-dynamic';

// Runs the once-a-day call list check. Safe to call often: it only does work once per Texas day.
export const POST = adminRoute(async () => {
  try { return json(await runDaily()); } catch (e) { return fail(e.message || 'Daily check failed.', 500); }
});

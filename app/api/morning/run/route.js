import { json, fail } from '@/lib/api';
import { runMorning, scheduleKeyOk } from '@/lib/morning';

export const dynamic = 'force-dynamic';

// Called by the scheduled GitHub workflow every 15 minutes in the early morning.
// It needs the schedule key made in Settings, sent as "Authorization: Bearer <key>".
export async function POST(req) {
  const key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  try {
    if (!(await scheduleKeyOk(key))) return fail('Not allowed.', 401);
    return json(await runMorning());
  } catch (e) {
    return fail(e.message || 'Sending failed.', 502);
  }
}

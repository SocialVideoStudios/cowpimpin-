import { adminRoute, json, fail, body } from '@/lib/api';
import { getSetting } from '@/lib/db';
import { twilioStatus, saveTwilio, clearTwilio, sendMorningNow, newScheduleKey, scheduleKeyMade } from '@/lib/morning';

export const dynamic = 'force-dynamic';

// Morning text status for Settings. Never includes the Twilio auth token.
export const GET = adminRoute(async () => {
  return json({ twilio: await twilioStatus(), last: (await getSetting('morning_last')) || null, keyMade: await scheduleKeyMade() });
}, { roles: ['owner', 'admin'] });

export const POST = adminRoute(async (req, { user }) => {
  const b = await body(req);
  const ownerOnly = ['connect', 'disconnect', 'key'];
  if (ownerOnly.includes(b.action) && user.role !== 'owner') return fail('Only the owner can do that.', 403);
  try {
    if (b.action === 'connect') { await saveTwilio(b); return json({ ok: true, twilio: await twilioStatus() }); }
    if (b.action === 'disconnect') { await clearTwilio(); return json({ ok: true, twilio: await twilioStatus() }); }
    if (b.action === 'key') return json({ ok: true, key: await newScheduleKey() });
    if (b.action === 'test') { await sendMorningNow(); return json({ ok: true }); }
    return fail('Unknown action.');
  } catch (e) {
    return fail(e.message || 'That didn’t work.', 400);
  }
}, { roles: ['owner', 'admin'] });

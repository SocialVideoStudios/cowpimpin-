import { adminRoute, json, fail, body } from '@/lib/api';
import { syncListings } from '@/lib/herdyard';

export const dynamic = 'force-dynamic';

// Pull Clay's listings from his HerdYard store into the manager.
// { force: true } syncs right away; otherwise it skips if it ran in the last few minutes.
export const POST = adminRoute(async (req) => {
  const b = await body(req);
  try {
    return json(await syncListings({ force: Boolean(b.force) }));
  } catch (e) {
    return fail(e.message || "Couldn't reach HerdYard right now.", 502);
  }
});

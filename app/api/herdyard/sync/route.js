import { adminRoute, json, fail, body } from '@/lib/api';
import { syncListings } from '@/lib/herdyard';
import { syncPipeline } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

// Pull Clay's listings from his HerdYard store into the manager.
// { force: true } syncs right away; otherwise it skips if it ran in the last few minutes.
export const POST = adminRoute(async (req) => {
  const b = await body(req);
  try {
    const r = await syncListings({ force: Boolean(b.force) });
    await syncPipeline().catch(() => {});
    return json(r);
  } catch (e) {
    return fail(e.message || "Couldn't reach HerdYard right now.", 502);
  }
});

import { adminRoute, json, fail, body } from '@/lib/api';
import { demoStatus, seedDemo, clearDemo } from '@/lib/demo';
import { syncPipeline } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

// Whether example data is on. Anyone signed in can see it; only Clay or an admin can change it.
export const GET = adminRoute(async () => json(await demoStatus()));

export const POST = adminRoute(async (req) => {
  const b = await body(req);
  try {
    if (b.on) { await seedDemo(); await syncPipeline().catch(() => {}); }
    else await clearDemo();
    return json(await demoStatus());
  } catch (e) {
    return fail(e.message || 'That didn’t work.', 400);
  }
}, { roles: ['owner', 'admin'] });

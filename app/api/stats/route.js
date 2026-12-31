import { adminRoute, json, fail } from '@/lib/api';
import { siteStats, heatPoints, pruneStats, RANGES } from '@/lib/stats';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async (req) => {
  const u = new URL(req.url);
  const range = RANGES[u.searchParams.get('range')] !== undefined ? u.searchParams.get('range') : '30d';
  if (u.searchParams.get('heat')) {
    const path = String(u.searchParams.get('path') || '/').slice(0, 300);
    return json(await heatPoints(range, path, u.searchParams.get('device') === 'Phone' ? 'Phone' : 'Computer'));
  }
  if (Math.random() < 0.02) pruneStats().catch(() => {});
  return json(await siteStats(range));
});

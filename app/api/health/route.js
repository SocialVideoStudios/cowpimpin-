import { NextResponse } from 'next/server';
import { pool, ensureSchema, hasDatabase } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const out = { ok: true, db: 'missing', time: new Date().toISOString() };
  if (hasDatabase()) {
    try {
      await ensureSchema();
      await pool().query('SELECT 1');
      out.db = 'ok';
    } catch (e) {
      out.db = 'error';
      out.ok = false;
    }
  }
  return NextResponse.json(out, { status: out.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}

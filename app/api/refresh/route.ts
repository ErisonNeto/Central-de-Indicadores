import { timingSafeEqual } from 'node:crypto';
import { invalidateDirectResults } from '../../../lib/direct.js';
import { invalidateMonthlyResults } from '../../../lib/monthly.js';
import { invalidateAgingCache } from '../../../lib/aging.js';
import { invalidateClaimsCache } from '../../../lib/claims.js';
import { bumpRefreshState } from '../../../lib/refresh-state.js';

function authorized(request: Request) {
 const expected = process.env.JT_REFRESH_TOKEN?.trim();
 const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
 if (!expected || !supplied) return false;
 const a = Buffer.from(expected);
 const b = Buffer.from(supplied);
 return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
 if (!authorized(request)) return Response.json({ error: 'Não autorizado' }, { status: 401 });
 invalidateDirectResults();
 invalidateMonthlyResults();
 invalidateAgingCache();
 invalidateClaimsCache();
 const state = bumpRefreshState();
 return Response.json({ ok: true, ...state }, { headers: { 'Cache-Control': 'no-store' } });
}

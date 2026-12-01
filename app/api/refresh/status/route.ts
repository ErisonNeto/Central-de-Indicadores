import { refreshState } from '../../../../lib/refresh-state.js';

export async function GET() {
 return Response.json(refreshState(), { headers: { 'Cache-Control': 'no-store' } });
}

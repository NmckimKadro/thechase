/**
 * The one Vercel function behind the crew boards: POST /api/chase?op=...
 * with a JSON body. The database is Neon Postgres from the Vercel
 * marketplace (DATABASE_URL). The installed phone apps call it from another
 * origin, so it answers CORS.
 */
import { neon } from '@neondatabase/serverless';
import { ApiError, handle, type Db } from '../src/online/server.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function db(): Db {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) throw new ApiError(503, 'no database');
  const sql = neon(url);
  return { query: async (text, params) => ({ rows: await sql.query(text, params ?? []) }) };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS },
  });

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

/** The race log, readable in a browser: GET /api/chase?op=pace. */
export async function GET(request: Request): Promise<Response> {
  const op = new URL(request.url).searchParams.get('op') ?? '';
  if (op !== 'pace') return json(404, { error: 'no such call' });
  try {
    return json(200, await handle(db(), op, {}));
  } catch (e) {
    if (e instanceof ApiError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'server' });
  }
}

export async function POST(request: Request): Promise<Response> {
  const op = new URL(request.url).searchParams.get('op') ?? '';
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 64_000) return json(413, { error: 'too big' });
    body = JSON.parse(text || '{}') as Record<string, unknown>;
  } catch {
    return json(400, { error: 'bad json' });
  }
  try {
    return json(200, await handle(db(), op, body));
  } catch (e) {
    if (e instanceof ApiError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'server' });
  }
}

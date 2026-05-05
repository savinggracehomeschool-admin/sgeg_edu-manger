/**
 * Shared utilities for all Base44 serverless functions.
 * Import with: import { ... } from '../_shared/utils.ts';
 */

// ── Types ────────────────────────────────────────────────────────────────────

export interface CanvasClient {
  host: string;
  baseUrl: string;
  headers: Record<string, string>;
}

export class HttpError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'HttpError';
  }
}

type Handler = (req: Request, base44: any) => Promise<Response | Record<string, unknown>>;

// ── Core helpers ─────────────────────────────────────────────────────────────

export const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

// Validates that a value is a safe positive-integer Canvas ID (prevents URL path injection).
export function assertCanvasId(value: unknown, name: string): string {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s) || s === '0') throw new HttpError(`Invalid ${name}: must be a positive integer`, 400);
  return s;
}

// ── Canvas client ─────────────────────────────────────────────────────────────

export function getCanvas(): CanvasClient {
  const domain = Deno.env.get('CANVAS_DOMAIN');
  const token  = Deno.env.get('CANVAS_API_TOKEN');
  if (!domain || !token) throw new HttpError('Canvas credentials not configured', 500);
  const host = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    host,
    baseUrl: `https://${host}/api/v1`,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  };
}

// ── Canvas paginated fetch with rate-limit retry ───────────────────────────────

async function canvasFetch(url: string, headers: Record<string, string>, retries = 4): Promise<Response> {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers });
    if (res.status !== 429 && res.status !== 403) return res;
    if (i === retries) return res;
    await sleep(2000 * Math.pow(2, i));
  }
  return fetch(url, { headers });
}

function parseNext(link: string | null): string | null {
  if (!link) return null;
  const m = link.match(/<([^>]+)>;\s*rel="next"/);
  return m ? m[1] : null;
}

export async function fetchAll(
  url: string,
  headers: Record<string, string>,
  maxPages = 50,
): Promise<any[]> {
  const out: any[] = [];
  let next: string | null = url;
  let page = 0;
  while (next && page < maxPages) {
    const res = await canvasFetch(next, headers);
    if (!res.ok) { console.warn(`[fetchAll] ${res.status} — ${next}`); break; }
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) break;
    out.push(...data);
    next = parseNext(res.headers.get('Link'));
    page++;
  }
  return out;
}

// ── Base44 SDK retry (handles 429 rate limits) ────────────────────────────────

export async function withRetry<T>(fn: () => Promise<T>, retries = 4): Promise<T> {
  for (let i = 0; i <= retries; i++) {
    try { return await fn(); } catch (err: any) {
      const msg = String(err?.message ?? '').toLowerCase();
      const isRate = msg.includes('rate') || msg.includes('429') || msg.includes('too many');
      if (!isRate || i === retries) throw err;
      await sleep(1000 * Math.pow(2, i));
    }
  }
  throw new Error('unreachable');
}

// ── Entity upsert ──────────────────────────────────────────────────────────────

export async function upsertOne(
  entity: any,
  key: string,
  value: string,
  payload: Record<string, any>,
  pace = 0,
): Promise<'created' | 'updated'> {
  const rows = await entity.filter({ [key]: value });
  if (rows?.length > 0) {
    await entity.update(rows[0].id, payload);
    if (pace) await sleep(pace);
    return 'updated';
  }
  await entity.create(payload);
  if (pace) await sleep(pace);
  return 'created';
}

// ── Auth ───────────────────────────────────────────────────────────────────────

export async function requireAuth(
  base44: any,
  opts: { admin?: boolean; scheduled?: boolean } = {},
): Promise<any | null> {
  try {
    const user = await base44.auth.me();
    if (!user) {
      if (opts.scheduled) return null;
      throw new HttpError('Unauthorized', 401);
    }
    if (opts.admin && user.role !== 'admin') {
      if (opts.scheduled) return null;
      throw new HttpError('Admin access required', 403);
    }
    return user;
  } catch (e: any) {
    if (e instanceof HttpError) throw e;
    if (opts.scheduled) return null;
    throw new HttpError('Unauthorized', 401);
  }
}

// ── Curriculum / phase detection ───────────────────────────────────────────────

export function curriculumPhase(name: string): { curriculum: string; phase: string } {
  const n = (name ?? '').toLowerCase();
  if (n.includes('special needs caps'))  return { curriculum: 'Special Needs CAPS', phase: 'Special Needs' };
  if (n.includes('special needs'))       return { curriculum: 'Special Needs',       phase: 'Special Needs' };
  if (n.includes('remedial'))            return { curriculum: 'Remedial',             phase: 'Remedial CAPS' };
  if (n.includes('cambridge'))           return { curriculum: 'Cambridge',            phase: 'Cambridge' };
  if (n.includes('caps')) {
    const phase = n.includes('foundation')   ? 'Foundation Phase'
      : n.includes('intermediate')           ? 'Intermediate Phase'
      : n.includes('senior')                 ? 'Senior Phase'
      : n.includes('fet')                    ? 'FET'
      :                                        'CAPS';
    return { curriculum: 'CAPS', phase };
  }
  return { curriculum: 'Other', phase: 'Other' };
}

// ── Cache save helper ─────────────────────────────────────────────────────────

export async function saveCache(base44: any, key: string, data: unknown): Promise<void> {
  const file = new File([JSON.stringify(data)], `${key}.json`, { type: 'application/json' });
  const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });
  await upsertOne(
    base44.asServiceRole.entities.CanvasCache,
    'cache_key', key,
    { cache_key: key, data_json: file_url, updated_at: new Date().toISOString() },
  );
}

// ── Serve wrapper (standard error handling for every function) ─────────────────

export function serve(createClient: (req: Request) => any, handler: Handler): void {
  Deno.serve(async (req: Request) => {
    const base44 = createClient(req);
    try {
      const result = await handler(req, base44);
      if (result instanceof Response) return result;
      return Response.json(result);
    } catch (err: any) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = err?.message ?? 'Internal server error';
      console.error(`[${status}] ${message}`);
      return Response.json({ error: message }, { status });
    }
  });
}

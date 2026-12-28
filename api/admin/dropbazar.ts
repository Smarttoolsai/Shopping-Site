import { handleDropbazarAdminRequest } from '../../server/services/supplier/dropbazarApiHandlers';

interface VercelReq {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  setHeader(name: string, value: string): void;
  status(code: number): VercelRes;
  json(payload: unknown): void;
  end(): void;
}

function getSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

function normalizeQuery(req: VercelReq): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  if (req.query) {
    for (const [k, v] of Object.entries(req.query)) {
      out[k] = Array.isArray(v) ? v[0] : v;
    }
  }
  if (req.url) {
    const parsed = new URL(req.url, 'https://www.bazarmartbd.com');
    for (const [k, v] of parsed.searchParams.entries()) {
      if (out[k] === undefined) out[k] = v;
    }
  }
  return out;
}

function normalizeBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Consolidated Vercel Serverless proxy for DropbazarBD Partner API v1.
 * All actions require a verified enabled-admin Firebase ID token.
 * No DropbazarBD secrets ever leave the server.
 */
export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
      return;
    }

    const query = normalizeQuery(req);
    const body = normalizeBody(req.body);
    const action = String(query.action || body.action || 'status');

    const result = await handleDropbazarAdminRequest({
      method,
      action,
      query,
      body,
      authHeader: getSingleHeader(req.headers, 'authorization'),
    });

    res.status(result.statusCode).json(result.body);
  } catch (err) {
    console.error('[api/admin/dropbazar] Unhandled error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'DropbazarBD proxy failed on the server. Check Vercel Function Logs.',
      },
    });
  }
}

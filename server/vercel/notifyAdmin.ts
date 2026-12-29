import { handleNotifyAdminRequest } from '../services/courierAndNotifyHandlers';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  setHeader(name: string, value: string): void;
  status(code: number): VercelRes;
  json(payload: unknown): void;
}

function getHeader(headers: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const val = headers[key] ?? headers[key.toLowerCase()];
  return Array.isArray(val) ? val[0] : val;
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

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
    const body = parseBody(req.body);
    const qAction = req.query?.action;
    const action = String((Array.isArray(qAction) ? qAction[0] : qAction) || body.action || 'status');
    const result = await handleNotifyAdminRequest({
      method,
      action,
      body,
      authHeader: getHeader(req.headers, 'authorization'),
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Notification endpoint error.' } });
  }
}

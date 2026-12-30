import { handleAiProductDraftRequest } from '../services/aiProductGenerator';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  setHeader(name: string, value: string): void;
  status(code: number): VercelRes;
  json(payload: unknown): void;
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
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
    const method = (req.method || 'POST').toUpperCase();
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' } });
      return;
    }
    const result = await handleAiProductDraftRequest({
      method,
      body: parseBody(req.body),
      authHeader: getHeader(req.headers, 'authorization'),
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[api/admin/ai-product-draft] unexpected failure:', errName);
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'AI draft endpoint error.' },
    });
  }
}

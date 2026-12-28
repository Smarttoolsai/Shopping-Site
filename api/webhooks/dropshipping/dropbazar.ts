import type { IncomingMessage } from 'node:http';
import { handleDropbazarWebhookRequest } from '../../../server/services/supplier/dropbazarApiHandlers';

export const config = {
  api: {
    bodyParser: false,
  },
};

interface VercelWebhookReq extends IncomingMessage {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  setHeader(name: string, value: string): void;
  status(code: number): VercelRes;
  json(payload: unknown): void;
}

function getSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

async function readRawBody(req: IncomingMessage, maxBytes = 1_048_576): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('Webhook payload exceeds 1 MB limit.');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/**
 * DropbazarBD Real-Time Webhook Endpoint:
 * POST https://www.bazarmartbd.com/api/webhooks/dropshipping/dropbazar
 *
 * Verifies X-Webhook-Signature (HMAC-SHA256 on exact raw body) and deduplicates
 * deliveries via X-Webhook-Id before updating order status.
 */
export default async function handler(req: VercelWebhookReq, res: VercelRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if ((req.method || '').toUpperCase() !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ received: false, error: 'method_not_allowed' });
    return;
  }

  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch {
    res.status(413).json({ received: false, error: 'payload_too_large' });
    return;
  }

  try {
    const result = await handleDropbazarWebhookRequest({
      rawBody,
      signatureHeader: getSingleHeader(req.headers, 'x-webhook-signature'),
      webhookIdHeader: getSingleHeader(req.headers, 'x-webhook-id'),
    });

    res.status(result.statusCode).json(result.body);
  } catch (err) {
    console.error('[api/webhooks/dropshipping/dropbazar] Unhandled error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ received: false, error: 'internal_error' });
  }
}

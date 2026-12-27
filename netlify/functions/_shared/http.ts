import crypto from 'node:crypto';
import { AppError, toSafeErrorResponse } from '../../../server/backend/errors';
import { loadServerBackendConfig, type ServerBackendConfig } from '../../../server/backend/config';
import { createStructuredLogger } from '../../../server/backend/logger';

/**
 * Shared Netlify Function (Web Request/Response) security & validation helpers.
 *
 * Enforces:
 * - Explicit HTTP method allowlist (405)
 * - Safe CORS (NEVER emits wildcard '*' on authenticated endpoints)
 * - Content-Type: application/json validation on POST/PUT/PATCH (415)
 * - Request body byte limit (default 64 KB, 413)
 * - Timeout-safe promise execution (default 8s, 504)
 * - Controlled JSON responses with no-store & nosniff headers and zero stack traces
 */
export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;
export const DEFAULT_TIMEOUT_MS = 8_000;

export function getRequestId(req: Request): string {
  const headerId = req.headers.get('x-request-id');
  if (headerId && /^[a-zA-Z0-9_-]{6,64}$/.test(headerId)) return headerId;
  return crypto.randomUUID().slice(0, 12);
}

export function buildCorsHeaders(
  req: Request,
  config: ServerBackendConfig,
  allowedMethods: string[],
  allowCredentials = false
): Record<string, string> {
  const headers: Record<string, string> = {
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    vary: 'Origin',
    'access-control-allow-methods': [...allowedMethods, 'OPTIONS'].join(', '),
    'access-control-allow-headers': 'Content-Type, Authorization, X-Request-Id, Idempotency-Key',
  };

  const origin = req.headers.get('origin');
  if (origin && config.allowedOrigins.length > 0 && config.allowedOrigins.includes(origin)) {
    headers['access-control-allow-origin'] = origin;
    if (allowCredentials) {
      headers['access-control-allow-credentials'] = 'true';
    }
  }
  return headers;
}

export function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export function handleOptionsIfPreflight(
  req: Request,
  config: ServerBackendConfig,
  allowedMethods: string[]
): Response | null {
  if (req.method.toUpperCase() !== 'OPTIONS') return null;
  const origin = req.headers.get('origin');
  const cors = buildCorsHeaders(req, config, allowedMethods);
  if (origin && config.allowedOrigins.length > 0 && !config.allowedOrigins.includes(origin)) {
    return jsonResponse(403, { error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin is not allowed.' } }, cors);
  }
  return new Response(null, { status: 204, headers: cors });
}

export function assertHttpMethod(req: Request, allowedMethods: string[]): void {
  const method = req.method.toUpperCase();
  if (!allowedMethods.includes(method)) {
    throw new AppError(405, 'METHOD_NOT_ALLOWED', `Method ${method} is not allowed on this endpoint.`, true);
  }
}

export async function readJsonBodyWithLimit(
  req: Request,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES
): Promise<unknown> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.', true);
  }
  const declaredLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBytes} bytes.`, true);
  }
  const rawText = await req.text();
  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBytes} bytes.`, true);
  }
  if (!rawText.trim()) {
    throw new AppError(400, 'EMPTY_BODY', 'Request body must be valid JSON.', true);
  }
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Request body contains malformed JSON.', true);
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AppError(504, 'REQUEST_TIMEOUT', 'The request timed out. Please retry safely.', true));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createFunctionRunner(
  name: string,
  allowedMethods: string[],
  work: (req: Request, ctx: { config: ServerBackendConfig; requestId: string; corsHeaders: Record<string, string> }) => Promise<Response>,
  envProvider: () => NodeJS.ProcessEnv = () => process.env
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    const config = loadServerBackendConfig(envProvider());
    const logger = createStructuredLogger(config.logLevel);
    const requestId = getRequestId(req);
    const corsHeaders = buildCorsHeaders(req, config, allowedMethods);

    const preflight = handleOptionsIfPreflight(req, config, allowedMethods);
    if (preflight) return preflight;

    try {
      assertHttpMethod(req, allowedMethods);
      return await withTimeout(work(req, { config, requestId, corsHeaders }));
    } catch (err) {
      // Never log raw request bodies or tokens; only safe metadata and error class.
      logger.warn(`${name}_error`, {
        requestId,
        method: req.method,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
      const safe = toSafeErrorResponse(err, requestId);
      return jsonResponse(safe.statusCode, safe.body, corsHeaders);
    }
  };
}

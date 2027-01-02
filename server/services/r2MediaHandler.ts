import crypto from 'node:crypto';
import { verifyFirebaseIdToken } from '../firebaseToken';
import { createLiveDropbazarAdminAuthDeps } from './supplier/dropbazarApiHandlers';

export interface R2HandlerResult {
  statusCode: number;
  body: Record<string, unknown>;
}

export type MediaKind = 'image' | 'video' | 'pdf';

export type MediaFolder =
  | 'products'
  | 'categories'
  | 'banners'
  | 'blog'
  | 'videos'
  | 'documents'
  | 'media'
  | 'reviews'
  | 'returns';

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

const ALLOWED_VIDEO_MIMES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/x-m4v': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const ALLOWED_PDF_MIMES: Record<string, string> = {
  'application/pdf': 'pdf',
};

const ALL_ADMIN_FOLDERS = new Set<MediaFolder>([
  'products',
  'categories',
  'banners',
  'blog',
  'videos',
  'documents',
  'media',
  'reviews',
  'returns',
]);

const CUSTOMER_FOLDERS = new Set<MediaFolder>(['reviews', 'returns']);

export const R2_MAX_BYTES = {
  imageAdmin: 10 * 1024 * 1024, // 10 MB
  imageCustomer: 5 * 1024 * 1024, // 5 MB
  video: 100 * 1024 * 1024, // 100 MB
  pdf: 25 * 1024 * 1024, // 25 MB
} as const;

const PRESIGN_EXPIRES_SECONDS = 300; // 5 minutes
const ACCOUNT_ID_RE = /^[a-f0-9]{32}$/i;
const BUCKET_NAME_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
}

function normalizePublicBaseUrl(raw: string | undefined): string {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getR2MissingEnvVars(env: NodeJS.ProcessEnv = process.env): string[] {
  const missing: string[] = [];
  const accountId = String(env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = String(env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = String(env.R2_BUCKET_NAME || '').trim();
  const publicBaseUrl = normalizePublicBaseUrl(env.R2_PUBLIC_BASE_URL);

  if (!ACCOUNT_ID_RE.test(accountId)) missing.push('R2_ACCOUNT_ID');
  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
  if (!BUCKET_NAME_RE.test(bucketName)) missing.push('R2_BUCKET_NAME');
  if (!publicBaseUrl) missing.push('R2_PUBLIC_BASE_URL');
  return missing;
}

function readR2Config(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  if (getR2MissingEnvVars(env).length > 0) return null;
  return {
    accountId: String(env.R2_ACCOUNT_ID).trim().toLowerCase(),
    accessKeyId: String(env.R2_ACCESS_KEY_ID).trim(),
    secretAccessKey: String(env.R2_SECRET_ACCESS_KEY).trim(),
    bucketName: String(env.R2_BUCKET_NAME).trim(),
    publicBaseUrl: normalizePublicBaseUrl(env.R2_PUBLIC_BASE_URL),
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Generates an AWS Signature Version 4 presigned PUT URL for Cloudflare R2
 * using only Node's built-in crypto module (zero external SDK dependencies).
 */
export function createR2PresignedPutUrl(params: {
  config: R2Config;
  objectKey: string;
  contentType: string;
  expiresInSeconds?: number;
  now?: Date;
}): string {
  const { config, objectKey, contentType } = params;
  const expires = Math.max(60, Math.min(900, Math.round(params.expiresInSeconds ?? PRESIGN_EXPIRES_SECONDS)));
  const region = 'auto';
  const service = 's3';
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const encodedKey = objectKey.split('/').map(rfc3986Encode).join('/');
  const canonicalUri = `/${rfc3986Encode(config.bucketName)}/${encodedKey}`;

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'content-type;host'],
  ];
  queryParams.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
    .join('&');

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const signedHeaders = 'content-type;host';
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function classifyMime(rawMime: string): { kind: MediaKind; ext: string; normalizedMime: string } | null {
  const mime = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_IMAGE_MIMES[mime]) {
    return {
      kind: 'image',
      ext: ALLOWED_IMAGE_MIMES[mime],
      normalizedMime: mime === 'image/jpg' ? 'image/jpeg' : mime,
    };
  }
  if (ALLOWED_VIDEO_MIMES[mime]) {
    return {
      kind: 'video',
      ext: ALLOWED_VIDEO_MIMES[mime],
      normalizedMime: mime === 'video/x-m4v' ? 'video/mp4' : mime,
    };
  }
  if (ALLOWED_PDF_MIMES[mime]) {
    return { kind: 'pdf', ext: ALLOWED_PDF_MIMES[mime], normalizedMime: mime };
  }
  return null;
}

function extractBearer(authHeader?: string | null): string | null {
  const raw = String(authHeader || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) return null;
  const token = raw.slice(7).trim();
  return token || null;
}

export interface R2MediaDeps {
  verifyTokenAndCheckAdmin: (authHeader?: string | null) => Promise<{
    ok: boolean;
    statusCode: number;
    uid?: string;
    message?: string;
  }>;
  verifyCustomerToken: (token: string) => Promise<{ uid: string } | null>;
}

const defaultDeps: R2MediaDeps = {
  verifyTokenAndCheckAdmin: (authHeader) =>
    createLiveDropbazarAdminAuthDeps().verifyTokenAndCheckAdmin(authHeader),
  verifyCustomerToken: async (token) => {
    const verified = await verifyFirebaseIdToken(token);
    const isPhoneUser =
      typeof verified?.email === 'string' &&
      /^8801[3-9][0-9]{8}@phone\.bazarmartbd\.com$/i.test(verified.email.trim());
    return verified?.uid && (verified.emailVerified || isPhoneUser) ? { uid: verified.uid } : null;
  },
};

export async function handleR2MediaRequest(params: {
  method: string;
  action?: string;
  body?: Record<string, unknown>;
  authHeader?: string | null;
  env?: NodeJS.ProcessEnv;
  deps?: R2MediaDeps;
}): Promise<R2HandlerResult> {
  const method = params.method.toUpperCase();
  const env = params.env ?? process.env;
  const deps = params.deps ?? defaultDeps;
  const config = readR2Config(env);

  if (method === 'GET') {
    const missingEnvVars = getR2MissingEnvVars(env);
    let isAdmin = false;
    if (params.authHeader) {
      const adminCheck = await deps.verifyTokenAndCheckAdmin(params.authHeader);
      isAdmin = adminCheck.ok;
    }
    return {
      statusCode: 200,
      body: {
        configured: Boolean(config),
        provider: config ? 'r2' : null,
        maxBytes: R2_MAX_BYTES,
        ...(isAdmin ? { missingEnvVars } : {}),
      },
    };
  }

  if (method !== 'POST') {
    return {
      statusCode: 405,
      body: { error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } },
    };
  }

  if (!config) {
    return {
      statusCode: 503,
      body: {
        error: {
          code: 'R2_NOT_CONFIGURED',
          message: 'Cloudflare R2 storage is not configured on the server yet.',
        },
      },
    };
  }

  const token = extractBearer(params.authHeader);
  if (!token) {
    return {
      statusCode: 401,
      body: { error: { code: 'UNAUTHORIZED', message: 'Please sign in to upload files.' } },
    };
  }

  const body = params.body ?? {};
  const rawFolder = String(body.folder || 'media').trim().toLowerCase() as MediaFolder;
  const rawContentType = String(body.contentType || '');
  const sizeBytes = Number(body.sizeBytes);

  const mimeInfo = classifyMime(rawContentType);
  if (!mimeInfo) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'UNSUPPORTED_FILE_TYPE',
          message: 'Allowed types: JPG, PNG, WebP, GIF, AVIF images; MP4, WebM, MOV videos; PDF documents.',
        },
      },
    };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      statusCode: 400,
      body: { error: { code: 'INVALID_FILE_SIZE', message: 'File size must be a positive number.' } },
    };
  }

  const adminCheck = await deps.verifyTokenAndCheckAdmin(params.authHeader);
  let isAdmin = adminCheck.ok;

  if (!isAdmin) {
    const customer = await deps.verifyCustomerToken(token);
    if (!customer) {
      return {
        statusCode: 401,
        body: { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session token.' } },
      };
    }
    if (!CUSTOMER_FOLDERS.has(rawFolder)) {
      return {
        statusCode: 403,
        body: {
          error: {
            code: 'FORBIDDEN_FOLDER',
            message: 'Customers can only upload review or return photos.',
          },
        },
      };
    }
    if (mimeInfo.kind !== 'image') {
      return {
        statusCode: 403,
        body: {
          error: {
            code: 'FORBIDDEN_FILE_TYPE',
            message: 'Only image uploads are allowed for customer accounts.',
          },
        },
      };
    }
    if (sizeBytes > R2_MAX_BYTES.imageCustomer) {
      return {
        statusCode: 413,
        body: {
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'Customer photo uploads must be 5 MB or smaller.',
          },
        },
      };
    }
  } else {
    if (!ALL_ADMIN_FOLDERS.has(rawFolder)) {
      return {
        statusCode: 400,
        body: { error: { code: 'INVALID_FOLDER', message: 'Unsupported upload folder.' } },
      };
    }
    const maxAllowed =
      mimeInfo.kind === 'image'
        ? R2_MAX_BYTES.imageAdmin
        : mimeInfo.kind === 'video'
          ? R2_MAX_BYTES.video
          : R2_MAX_BYTES.pdf;
    if (sizeBytes > maxAllowed) {
      const maxMb = Math.round(maxAllowed / (1024 * 1024));
      return {
        statusCode: 413,
        body: {
          error: {
            code: 'FILE_TOO_LARGE',
            message: `Maximum allowed ${mimeInfo.kind} size is ${maxMb} MB.`,
          },
        },
      };
    }
  }

  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const randomId = crypto.randomUUID();
  const objectKey = `${rawFolder}/${ym}/${randomId}.${mimeInfo.ext}`;

  const uploadUrl = createR2PresignedPutUrl({
    config,
    objectKey,
    contentType: mimeInfo.normalizedMime,
    expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    now,
  });
  const publicUrl = `${config.publicBaseUrl}/${objectKey}`;

  return {
    statusCode: 200,
    body: {
      provider: 'r2',
      uploadUrl,
      publicUrl,
      objectKey,
      contentType: mimeInfo.normalizedMime,
      kind: mimeInfo.kind,
      expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    },
  };
}

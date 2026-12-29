import { createLiveDropbazarAdminAuthDeps } from './supplier/dropbazarApiHandlers';

export interface HandlerResult {
  statusCode: number;
  body: Record<string, unknown>;
}

const ALLOWED_COURIER_HOSTS = new Set([
  'portal.packzy.com',
  'portal.steadfast.com.bd',
  'api-hermes.pathao.com',
  'hermes-api.pathao.com',
  'openapi.redx.com.bd',
  'sandbox.redx.com.bd',
]);

function safeHttpsBase(raw: string | undefined, fallback: string): string {
  const candidate = (raw || fallback).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !ALLOWED_COURIER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return fallback;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function cleanStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function cleanBdPhone(val: unknown): string {
  const digits = String(val ?? '').replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) return '0' + digits.slice(3);
  if (digits.startsWith('01') && digits.length === 11) return digits;
  return '';
}

export function getCourierStatuses() {
  const steadfastMissing: string[] = [];
  if (!process.env.STEADFAST_API_KEY?.trim()) steadfastMissing.push('STEADFAST_API_KEY');
  if (!process.env.STEADFAST_SECRET_KEY?.trim()) steadfastMissing.push('STEADFAST_SECRET_KEY');

  const pathaoMissing: string[] = [];
  for (const key of [
    'PATHAO_CLIENT_ID',
    'PATHAO_CLIENT_SECRET',
    'PATHAO_USERNAME',
    'PATHAO_PASSWORD',
    'PATHAO_STORE_ID',
  ]) {
    if (!process.env[key]?.trim()) pathaoMissing.push(key);
  }

  const redxMissing: string[] = [];
  if (!process.env.REDX_API_TOKEN?.trim()) redxMissing.push('REDX_API_TOKEN');

  return {
    steadfast: {
      provider: 'steadfast',
      label: 'Steadfast Courier',
      configured: steadfastMissing.length === 0,
      missingEnvVars: steadfastMissing,
    },
    pathao: {
      provider: 'pathao',
      label: 'Pathao Courier',
      configured: pathaoMissing.length === 0,
      missingEnvVars: pathaoMissing,
    },
    redx: {
      provider: 'redx',
      label: 'RedX Courier',
      configured: redxMissing.length === 0,
      missingEnvVars: redxMissing,
    },
  };
}

export function getNotifyStatuses() {
  const resendMissing: string[] = [];
  if (!process.env.RESEND_API_KEY?.trim()) resendMissing.push('RESEND_API_KEY');
  if (!process.env.RESEND_FROM_EMAIL?.trim()) resendMissing.push('RESEND_FROM_EMAIL');

  const smsMissing: string[] = [];
  if (!process.env.BULKSMSBD_API_KEY?.trim()) smsMissing.push('BULKSMSBD_API_KEY');
  if (!process.env.BULKSMSBD_SENDER_ID?.trim()) smsMissing.push('BULKSMSBD_SENDER_ID');

  const telegramMissing: string[] = [];
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) telegramMissing.push('TELEGRAM_BOT_TOKEN');
  if (!process.env.TELEGRAM_ADMIN_CHAT_ID?.trim()) telegramMissing.push('TELEGRAM_ADMIN_CHAT_ID');

  return {
    email: { configured: resendMissing.length === 0, missingEnvVars: resendMissing },
    sms: { configured: smsMissing.length === 0, missingEnvVars: smsMissing },
    telegram: { configured: telegramMissing.length === 0, missingEnvVars: telegramMissing },
  };
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10_000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = { raw: text.slice(0, 300) };
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleCourierAdminRequest(params: {
  method: string;
  action: string;
  body: Record<string, unknown>;
  authHeader?: string | null;
}): Promise<HandlerResult> {
  const authResult = await createLiveDropbazarAdminAuthDeps().verifyTokenAndCheckAdmin(params.authHeader);
  if (!authResult.ok) {
    return {
      statusCode: authResult.statusCode,
      body: { error: { code: 'UNAUTHORIZED', message: authResult.message } },
    };
  }

  const statuses = getCourierStatuses();
  if (params.action === 'status' || params.method === 'GET') {
    return { statusCode: 200, body: { couriers: statuses } };
  }

  const provider = cleanStr(params.body.provider, 20).toLowerCase();
  if (provider !== 'steadfast' && provider !== 'pathao' && provider !== 'redx') {
    return {
      statusCode: 400,
      body: { error: { code: 'INVALID_PROVIDER', message: 'Choose steadfast, pathao, or redx.' } },
    };
  }

  const info = statuses[provider];
  if (!info.configured) {
    return {
      statusCode: 503,
      body: {
        error: {
          code: 'COURIER_NOT_CONFIGURED',
          message: `Missing environment variables: ${info.missingEnvVars.join(', ')}`,
          missingEnvVars: info.missingEnvVars,
        },
      },
    };
  }

  if (params.action === 'create-parcel') {
    const orderNumber = cleanStr(params.body.orderNumber, 40);
    const recipientName = cleanStr(params.body.recipientName, 100);
    const recipientPhone = cleanBdPhone(params.body.recipientPhone);
    const recipientAddress = cleanStr(params.body.recipientAddress, 250);
    const codAmount = Math.max(0, Math.round(Number(params.body.codAmount) || 0));
    const note = cleanStr(params.body.note, 200);

    if (!orderNumber || recipientName.length < 2 || !recipientPhone || recipientAddress.length < 6) {
      return {
        statusCode: 400,
        body: { error: { code: 'INVALID_INPUT', message: 'Provide valid order number, name, BD phone, and address.' } },
      };
    }

    if (provider === 'steadfast') {
      const base = safeHttpsBase(process.env.STEADFAST_BASE_URL, 'https://portal.packzy.com/api/v1');
      const res = await fetchJsonWithTimeout(`${base}/create_order`, {
        method: 'POST',
        headers: {
          'Api-Key': process.env.STEADFAST_API_KEY!.trim(),
          'Secret-Key': process.env.STEADFAST_SECRET_KEY!.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          invoice: orderNumber,
          recipient_name: recipientName,
          recipient_phone: recipientPhone,
          recipient_address: recipientAddress,
          cod_amount: codAmount,
          note,
        }),
      });
      if (!res.ok) {
        return {
          statusCode: 502,
          body: { error: { code: 'COURIER_ERROR', message: 'Steadfast API rejected parcel creation.' }, detail: res.data },
        };
      }
      const consignment = (res.data.consignment || res.data) as Record<string, unknown>;
      return {
        statusCode: 200,
        body: {
          provider: 'steadfast',
          consignmentId: String(consignment.consignment_id || ''),
          trackingCode: String(consignment.tracking_code || ''),
          status: String(consignment.status || 'in_review'),
        },
      };
    }

    if (provider === 'redx') {
      const base = safeHttpsBase(process.env.REDX_BASE_URL, 'https://openapi.redx.com.bd/v1.0.0-beta');
      const res = await fetchJsonWithTimeout(`${base}/parcel`, {
        method: 'POST',
        headers: {
          'API-ACCESS-TOKEN': `Bearer ${process.env.REDX_API_TOKEN!.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customer_name: recipientName,
          customer_phone: recipientPhone,
          delivery_area: cleanStr(params.body.area || 'Dhaka', 80),
          delivery_area_id: Number(params.body.areaId) || 1,
          customer_address: recipientAddress,
          merchant_invoice_id: orderNumber,
          cash_collection_amount: codAmount,
          parcel_weight: Math.max(100, Math.round(Number(params.body.weightGrams) || 500)),
          instruction: note,
        }),
      });
      if (!res.ok) {
        return {
          statusCode: 502,
          body: { error: { code: 'COURIER_ERROR', message: 'RedX API rejected parcel creation.' }, detail: res.data },
        };
      }
      return {
        statusCode: 200,
        body: {
          provider: 'redx',
          consignmentId: String(res.data.tracking_id || ''),
          trackingCode: String(res.data.tracking_id || ''),
          status: 'pickup-pending',
        },
      };
    }

    // Pathao Courier
    const base = safeHttpsBase(process.env.PATHAO_BASE_URL, 'https://api-hermes.pathao.com');
    const tokenRes = await fetchJsonWithTimeout(`${base}/aladdin/api/v1/issue-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.PATHAO_CLIENT_ID!.trim(),
        client_secret: process.env.PATHAO_CLIENT_SECRET!.trim(),
        username: process.env.PATHAO_USERNAME!.trim(),
        password: process.env.PATHAO_PASSWORD!.trim(),
        grant_type: 'password',
      }),
    });
    const accessToken = typeof tokenRes.data.access_token === 'string' ? tokenRes.data.access_token : '';
    if (!tokenRes.ok || !accessToken) {
      return {
        statusCode: 502,
        body: { error: { code: 'PATHAO_AUTH_FAILED', message: 'Failed to authenticate with Pathao API.' } },
      };
    }
    const orderRes = await fetchJsonWithTimeout(`${base}/aladdin/api/v1/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        store_id: Number(process.env.PATHAO_STORE_ID),
        merchant_order_id: orderNumber,
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        recipient_address: recipientAddress,
        delivery_type: 48,
        item_type: 2,
        item_quantity: Math.max(1, Number(params.body.itemQuantity) || 1),
        item_weight: Math.max(0.2, Number(params.body.weightKg) || 0.5),
        amount_to_collect: codAmount,
        special_instruction: note,
      }),
    });
    if (!orderRes.ok) {
      return {
        statusCode: 502,
        body: { error: { code: 'COURIER_ERROR', message: 'Pathao API rejected parcel creation.' }, detail: orderRes.data },
      };
    }
    const pData = (orderRes.data.data || orderRes.data) as Record<string, unknown>;
    return {
      statusCode: 200,
      body: {
        provider: 'pathao',
        consignmentId: String(pData.consignment_id || ''),
        trackingCode: String(pData.consignment_id || ''),
        status: String(pData.order_status || 'Pending'),
      },
    };
  }

  return {
    statusCode: 400,
    body: { error: { code: 'UNKNOWN_ACTION', message: `Unknown courier action: ${params.action}` } },
  };
}

export async function handleNotifyAdminRequest(params: {
  method: string;
  action: string;
  body: Record<string, unknown>;
  authHeader?: string | null;
}): Promise<HandlerResult> {
  const authResult = await createLiveDropbazarAdminAuthDeps().verifyTokenAndCheckAdmin(params.authHeader);
  if (!authResult.ok) {
    return {
      statusCode: authResult.statusCode,
      body: { error: { code: 'UNAUTHORIZED', message: authResult.message } },
    };
  }

  const statuses = getNotifyStatuses();
  if (params.action === 'status' || params.method === 'GET') {
    return { statusCode: 200, body: { channels: statuses } };
  }

  const channel = cleanStr(params.body.channel, 20).toLowerCase();
  const message = cleanStr(params.body.message, 600);
  const subject = cleanStr(params.body.subject, 120) || 'BazarMart BD Order Update';
  const to = cleanStr(params.body.to, 180);

  if (channel === 'telegram') {
    if (!statuses.telegram.configured) {
      return {
        statusCode: 503,
        body: { error: { code: 'NOT_CONFIGURED', message: 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID.' } },
      };
    }
    const tgToken = process.env.TELEGRAM_BOT_TOKEN!.trim();
    const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID!.trim();
    const res = await fetchJsonWithTimeout(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message || 'BazarMart BD admin alert test.' }),
    });
    return {
      statusCode: res.ok ? 200 : 502,
      body: { sent: res.ok, channel: 'telegram' },
    };
  }

  if (channel === 'sms') {
    if (!statuses.sms.configured) {
      return {
        statusCode: 503,
        body: { error: { code: 'NOT_CONFIGURED', message: 'Set BULKSMSBD_API_KEY and BULKSMSBD_SENDER_ID.' } },
      };
    }
    const phone = cleanBdPhone(to);
    if (!phone || !message) {
      return { statusCode: 400, body: { error: { code: 'INVALID_INPUT', message: 'Valid BD mobile and message required.' } } };
    }
    const url = new URL('https://bulksmsbd.net/api/smsapi');
    url.searchParams.set('api_key', process.env.BULKSMSBD_API_KEY!.trim());
    url.searchParams.set('type', 'text');
    url.searchParams.set('number', `88${phone}`);
    url.searchParams.set('senderid', process.env.BULKSMSBD_SENDER_ID!.trim());
    url.searchParams.set('message', message);
    const res = await fetchJsonWithTimeout(url.toString(), { method: 'GET' });
    return { statusCode: res.ok ? 200 : 502, body: { sent: res.ok, channel: 'sms' } };
  }

  if (channel === 'email') {
    if (!statuses.email.configured) {
      return {
        statusCode: 503,
        body: { error: { code: 'NOT_CONFIGURED', message: 'Set RESEND_API_KEY and RESEND_FROM_EMAIL.' } },
      };
    }
    const targetEmail = to || (process.env.ADMIN_ALERT_EMAIL || '').trim();
    if (!targetEmail || !targetEmail.includes('@') || !message) {
      return { statusCode: 400, body: { error: { code: 'INVALID_INPUT', message: 'Valid recipient email and message required.' } } };
    }
    const res = await fetchJsonWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL!.trim(),
        to: [targetEmail],
        subject,
        text: message,
      }),
    });
    return { statusCode: res.ok ? 200 : 502, body: { sent: res.ok, channel: 'email' } };
  }

  return {
    statusCode: 400,
    body: { error: { code: 'INVALID_CHANNEL', message: 'Choose email, sms, or telegram.' } },
  };
}

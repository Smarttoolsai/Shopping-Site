import { SITE_CONFIG } from '../config/siteConfig';

export interface ContactEmailInput {
  name: string;
  email: string;
  mobile?: string;
  subject: string;
  message: string;
}

export type ContactEmailStatus = 'sent' | 'needs_activation' | 'failed';

export interface ContactEmailResult {
  status: ContactEmailStatus;
}

const DEFAULT_TIMEOUT_MS = 10_000;

function clipField(value: string | undefined, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

/**
 * Builds the FormSubmit.co AJAX endpoint for the configured support inbox.
 */
export function buildFormSubmitAjaxUrl(recipientEmail: string = SITE_CONFIG.contact.emailText): string {
  const email = recipientEmail.trim();
  return `https://formsubmit.co/ajax/${encodeURIComponent(email)}`;
}

/**
 * Builds a clean, clipped payload formatted for FormSubmit.co AJAX delivery.
 */
export function buildFormSubmitPayload(input: ContactEmailInput): Record<string, string> {
  const name = clipField(input.name, 120);
  const email = clipField(input.email, 180);
  const mobile = clipField(input.mobile, 24);
  const subject = clipField(input.subject, 160);
  const message = clipField(input.message, 2000);

  return {
    name,
    email,
    phone: mobile || 'Not provided',
    subject,
    message,
    _subject: `[BazarMart BD] ${subject || 'New Contact Inquiry'}`,
    _replyto: email,
    _template: 'table',
    _captcha: 'false',
    _honey: '',
  };
}

/**
 * Sends a contact inquiry email through FormSubmit.co AJAX API.
 * Designed to run alongside Firestore persistence without throwing.
 */
export async function sendContactEmailViaFormSubmit(
  input: ContactEmailInput,
  options?: {
    recipientEmail?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  }
): Promise<ContactEmailResult> {
  const recipient = (options?.recipientEmail ?? SITE_CONFIG.contact.emailText).trim();
  if (!recipient || !recipient.includes('@')) {
    return { status: 'failed' };
  }

  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchFn) {
    return { status: 'failed' };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(buildFormSubmitAjaxUrl(recipient), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(buildFormSubmitPayload(input)),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean | string;
      message?: string;
    };

    const isSuccess = data.success === true || data.success === 'true';
    if (res.ok && isSuccess) {
      return { status: 'sent' };
    }

    const msg = String(data.message ?? '').toLowerCase();
    if (msg.includes('activat')) {
      return { status: 'needs_activation' };
    }

    return { status: 'failed' };
  } catch {
    return { status: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

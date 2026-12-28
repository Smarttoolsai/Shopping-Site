import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFormSubmitAjaxUrl,
  buildFormSubmitPayload,
  sendContactEmailViaFormSubmit,
} from './contactEmail';

describe('FormSubmit.co Contact Email Helper', () => {
  it('builds encoded FormSubmit AJAX URL for configured support inbox', () => {
    assert.equal(
      buildFormSubmitAjaxUrl('bazarmartbds@gmail.com'),
      'https://formsubmit.co/ajax/bazarmartbds%40gmail.com'
    );
  });

  it('formats payload cleanly with reply-to, table template, and clipped values', () => {
    const payload = buildFormSubmitPayload({
      name: '  Rahim Uddin  ',
      email: 'rahim@example.com',
      mobile: '',
      subject: 'Order Status',
      message: 'Please share delivery update.',
    });

    assert.equal(payload.name, 'Rahim Uddin');
    assert.equal(payload.email, 'rahim@example.com');
    assert.equal(payload.phone, 'Not provided');
    assert.equal(payload._subject, '[BazarMart BD] Order Status');
    assert.equal(payload._replyto, 'rahim@example.com');
    assert.equal(payload._template, 'table');
    assert.equal(payload._captcha, 'false');
    assert.equal(payload._honey, '');
  });

  it('returns sent on string or boolean success responses', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: 'true', message: 'Email sent' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const result = await sendContactEmailViaFormSubmit(
      {
        name: 'Amina',
        email: 'amina@example.com',
        subject: 'Question',
        message: 'Hello',
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(result.status, 'sent');
  });

  it('detects activation-required response without throwing', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: 'false',
          message: 'This form needs Activation. We have sent you an email.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const result = await sendContactEmailViaFormSubmit(
      {
        name: 'Karim',
        email: 'karim@example.com',
        subject: 'Test',
        message: 'Activating inbox',
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(result.status, 'needs_activation');
  });

  it('returns failed gracefully on network error', async () => {
    const mockFetch: typeof fetch = async () => {
      throw new Error('Network down');
    };

    const result = await sendContactEmailViaFormSubmit(
      {
        name: 'Test',
        email: 'test@example.com',
        subject: 'Offline',
        message: 'Check',
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(result.status, 'failed');
  });
});

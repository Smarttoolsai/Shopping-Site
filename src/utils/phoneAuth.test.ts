import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractPhoneFromSyntheticEmail,
  formatBangladeshPhoneInternational,
  formatBangladeshPhoneLocal,
  getDisplayContactLabel,
  isPhoneAuthEmail,
  isUserAuthVerified,
  normalizeBangladeshPhoneDigits,
  phoneToSyntheticEmail,
} from './phoneAuth';

test('normalizes valid Bangladeshi phone formats including Bengali digits', () => {
  assert.equal(normalizeBangladeshPhoneDigits('01712345678'), '8801712345678');
  assert.equal(normalizeBangladeshPhoneDigits('1712345678'), '8801712345678');
  assert.equal(normalizeBangladeshPhoneDigits('+880 1712-345678'), '8801712345678');
  assert.equal(normalizeBangladeshPhoneDigits('8801912345678'), '8801912345678');
  assert.equal(normalizeBangladeshPhoneDigits('+88001812345678'), '8801812345678');
  assert.equal(normalizeBangladeshPhoneDigits('০১৭১২৩৪৫৬৭৮'), '8801712345678');
});

test('rejects invalid phone numbers', () => {
  assert.equal(normalizeBangladeshPhoneDigits('01212345678'), null);
  assert.equal(normalizeBangladeshPhoneDigits('0171234567'), null);
  assert.equal(normalizeBangladeshPhoneDigits('017123456789'), null);
  assert.equal(normalizeBangladeshPhoneDigits('not-a-phone'), null);
  assert.equal(phoneToSyntheticEmail('12345'), null);
});

test('maps phone numbers to deterministic synthetic emails and formats display labels', () => {
  assert.equal(phoneToSyntheticEmail('01712345678'), '8801712345678@phone.bazarmartbd.com');
  assert.equal(isPhoneAuthEmail('8801712345678@phone.bazarmartbd.com'), true);
  assert.equal(isPhoneAuthEmail('admin@phone.bazarmartbd.com'), false);
  assert.equal(isPhoneAuthEmail('user@gmail.com'), false);
  assert.equal(extractPhoneFromSyntheticEmail('8801712345678@phone.bazarmartbd.com'), '01712345678');
  assert.equal(formatBangladeshPhoneLocal('+8801712345678'), '01712345678');
  assert.equal(formatBangladeshPhoneInternational('01712345678'), '+880 1712-345678');
});

test('isUserAuthVerified and getDisplayContactLabel behave safely', () => {
  assert.equal(
    isUserAuthVerified({ emailVerified: false, email: '8801712345678@phone.bazarmartbd.com' }),
    true
  );
  assert.equal(
    isUserAuthVerified({ emailVerified: false, email: 'someone@gmail.com' }),
    false
  );
  assert.equal(
    isUserAuthVerified({ emailVerified: true, email: 'someone@gmail.com' }),
    true
  );
  assert.equal(
    getDisplayContactLabel(
      { email: '8801712345678@phone.bazarmartbd.com', mobile: '01712345678' },
      null
    ),
    '+880 1712-345678'
  );
  assert.equal(
    getDisplayContactLabel({ email: 'alice@gmail.com', mobile: '01712345678' }, null),
    'alice@gmail.com'
  );
});

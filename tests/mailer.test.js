'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { getEmailConfigStatus, sendRegistrationConfirmation } = require('../server/mailer');

test('member confirmation uses the configured sender and excludes private registration details', async () => {
  const savedEnv = { ...process.env };
  const savedFetch = global.fetch;
  try {
    process.env.RESEND_API_KEY = 'test-key';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_FROM = 'LEE Gym <registrations@example.com>';
    process.env.OWNER_NOTIFICATION_EMAIL = 'owner@example.com';
    process.env.RESEND_API_URL = 'https://api.resend.com/emails';
    let payload;
    global.fetch = async (_url, options) => {
      payload = JSON.parse(options.body);
      return new Response(JSON.stringify({ id: 'test-message' }), { status: 200 });
    };
    const result = await sendRegistrationConfirmation({
      full_name: '<Member>', email: 'member@example.com', registration_code: 'MEM-123',
      membership_plan: 'Monthly Membership', medical_note: 'Private note', phone: 'Private phone'
    });
    assert.equal(result.sent, true);
    assert.deepEqual(payload.to, ['member@example.com']);
    assert.equal(payload.from, process.env.EMAIL_FROM);
    assert.equal(payload.reply_to, 'owner@example.com');
    assert.match(payload.html, /&lt;Member&gt;/);
    assert.doesNotMatch(JSON.stringify(payload), /Private note|Private phone/);
  } finally {
    global.fetch = savedFetch;
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  }
});

test('member email is skipped without a configured sender domain', async () => {
  const savedEnv = { ...process.env };
  try {
    process.env.RESEND_API_KEY = 'test-key';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_FROM = 'LEE Gym <onboarding@resend.dev>';
    assert.equal(getEmailConfigStatus().memberConfirmationConfigured, false);
    const result = await sendRegistrationConfirmation({ email: 'member@example.com', registration_code: 'MEM-123' });
    assert.equal(result.skipped, true);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  }
});

test('placeholder keys and malformed sender addresses are reported', () => {
  const savedEnv = { ...process.env };
  try {
    process.env.RESEND_API_KEY = 'your_resend_api_key';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_FROM = 'LEE Gym invalid@example.com';
    process.env.OWNER_NOTIFICATION_EMAIL = 'owner@example.com';
    const status = getEmailConfigStatus();
    assert.equal(status.configured, false);
    assert.equal(status.memberConfirmationConfigured, false);
    assert.ok(status.missing.includes('RESEND_API_KEY'));
    assert.ok(status.missing.some(value => value.includes('invalid sender address')));
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  }
});

test('Gmail SMTP sends member and owner messages with the configured account', async () => {
  const savedEnv = { ...process.env };
  const nodemailer = require('nodemailer');
  const original = nodemailer.createTransport;
  const messages = [];
  try {
    Object.assign(process.env, {
      EMAIL_PROVIDER: 'gmail', GMAIL_USER: 'owner@gmail.com',
      GMAIL_APP_PASSWORD: 'abcdefghijklmnop', EMAIL_FROM: 'LEE Gym <owner@gmail.com>',
      OWNER_NOTIFICATION_EMAIL: 'owner@gmail.com'
    });
    nodemailer.createTransport = options => {
      assert.equal(options.host, 'smtp.gmail.com');
      assert.equal(options.secure, true);
      return { sendMail: async message => { messages.push(message); return { accepted: [message.to], messageId: 'test' }; }, close() {} };
    };
    const { sendRegistrationNotification } = require('../server/mailer');
    const registration = { full_name: 'Member', email: 'member@example.com', registration_code: 'MEM-1',
      membership_plan: 'Monthly Membership', duration_months: 1 };
    assert.equal(getEmailConfigStatus().memberConfirmationConfigured, true);
    assert.equal((await sendRegistrationConfirmation(registration)).sent, true);
    assert.equal((await sendRegistrationNotification(registration)).sent, true);
    assert.deepEqual(messages.map(m => m.to), ['member@example.com', 'owner@gmail.com']);
  } finally {
    nodemailer.createTransport = original;
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  }
});

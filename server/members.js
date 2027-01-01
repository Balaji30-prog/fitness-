'use strict';

const crypto = require('node:crypto');
const { hashPassword, verifyPassword, generateSessionToken, hashToken } = require('./auth');
const { sendEmail, escapeHtml, getEmailConfigStatus } = require('./mailer');

const SESSION_MS = 24 * 60 * 60 * 1000;
const LINK_MS = 30 * 60 * 1000;
const COOKIE = 'lee_member_session';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUrl() {
  const configured = process.env.MEMBER_PUBLIC_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL ? 'https://fitness-ruddy-ten.vercel.app' : 'http://127.0.0.1:' + (process.env.PORT || 3000));
  const url = new URL(configured);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) throw new Error('Invalid member public URL');
  return url.origin;
}

function memberCookie(token, age, req) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' || req.headers['x-forwarded-proto'] === 'https';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
}

function cookieToken(req) {
  return (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}

function createMemberStore(database, { send = sendEmail, mailConfigured = () => getEmailConfigStatus().memberConfirmationConfigured } = {}) {
  const members = database.collection('member_accounts');
  const sessions = database.collection('member_sessions');
  async function createSession(email, req) {
    const token = generateSessionToken();
    await sessions.insertOne({ _id: hashToken(token), email, expiresAt: new Date(Date.now() + SESSION_MS) });
    return memberCookie(token, SESSION_MS / 1000, req);
  }
  return {
    async requestLink({ email, name, recovery }) {
      if (!mailConfigured()) return { unavailable: true };
      const existing = await members.findOne({ _id: email });
      if (recovery && !existing?.passwordHash) return { accepted: true };
      const token = generateSessionToken();
      const update = { $set: { linkHash: hashToken(token), linkExpiresAt: new Date(Date.now() + LINK_MS) },
        $setOnInsert: { name, createdAt: new Date() } };
      await members.findOneAndUpdate({ _id: email }, update, { upsert: true, returnDocument: 'after' });
      const link = publicUrl() + '/member#verify=' + encodeURIComponent(token) + '&email=' + encodeURIComponent(email);
      const result = await send({ to: email, subject: 'Set your LEE Gym member password',
        text: 'Open this link to verify your email and set your member password. It expires in 30 minutes.\n\n' + link + '\n\nIf you did not request this, ignore this email.',
        html: '<p>Verify your email and set your LEE Gym member password.</p><p><a href="' + escapeHtml(link) + '">Set member password</a></p><p>This link expires in 30 minutes. If you did not request it, ignore this email.</p>' });
      return result.sent ? { accepted: true } : { unavailable: true };
    },
    async finish({ email, token, password }, req) {
      const account = await members.findOneAndUpdate({ _id: email, linkHash: hashToken(token), linkExpiresAt: { $gt: new Date() } },
        { $set: { passwordHash: hashPassword(password), verifiedAt: new Date() }, $unset: { linkHash: '', linkExpiresAt: '' } },
        { returnDocument: 'after' });
      if (!account) return null;
      await sessions.deleteMany({ email });
      return createSession(email, req);
    },
    async login(email, password, req) {
      const account = await members.findOne({ _id: email });
      if (!account?.passwordHash || !verifyPassword(password, account.passwordHash)) return null;
      return createSession(email, req);
    },
    async profile(req) {
      const token = cookieToken(req);
      if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
      const session = await sessions.findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
      if (!session) return null;
      const account = await members.findOne({ _id: session.email });
      if (!account?.verifiedAt) return null;
      const registrations = await database.collection('registrations').find({ email: session.email })
        .sort({ created_at: -1 }).limit(20).toArray();
      return { name: account.name, email: session.email, registrations: registrations.map(r => ({
        reference: r.registration_code, plan: r.membership_plan, status: r.status, createdAt: r.created_at
      })) };
    },
    async logout(req) {
      const token = cookieToken(req);
      if (token) await sessions.deleteOne({ _id: hashToken(token) });
      return memberCookie('', 0, req);
    }
  };
}

function validateEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

module.exports = { createMemberStore, validateEmail };

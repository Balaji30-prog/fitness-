'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { parseEnv } = require('node:util');
const LOCAL_EMAIL_KEYS = [
  'EMAIL_PROVIDER', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'EMAIL_FROM',
  'OWNER_NOTIFICATION_EMAIL', 'RESEND_API_KEY'
];
const externalEmailKeys = new Set(LOCAL_EMAIL_KEYS.filter(key => process.env[key] !== undefined));

// Load local .env file when present (Node 22+); does not override existing env vars.
const ENV_FILE = path.resolve(__dirname, '..', '.env');
if (typeof process.loadEnvFile === 'function' && fs.existsSync(ENV_FILE)) {
  try {
    process.loadEnvFile(ENV_FILE);
  } catch (err) {
    console.warn(`[FITZONE ENV] Failed to load .env file: ${err.message}`);
  }
}

const { generateCode } = require('./db');
const { initMongoDatabase } = require('./mongo-db');
const { validateEmail } = require('./members');
const {
  SESSION_TTL_MS,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashToken,
  extractToken,
  buildSessionCookie,
  clearSessionCookie
} = require('./auth');
const {
  ENQUIRY_STATUSES,
  REGISTRATION_STATUSES,
  PAYMENT_STATUSES,
  cleanString,
  validateEnquiryPayload,
  validateRegistrationPayload,
  toCsv
} = require('./validation');
const {
  getEmailConfigStatus,
  sendRegistrationNotification,
  sendRegistrationConfirmation,
  sendEnquiryNotification
} = require('./mailer');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_DIR = path.resolve(__dirname, '..');
const MAX_BODY_BYTES = 1024 * 256; // 256 KB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2'
};

const BLOCKED_PREFIXES = ['/server', '/supabase', '/node_modules', '/.git'];

let db, dbPath, bootstrapInfo, databaseInitialization;

function ensureDatabase() {
  if (!databaseInitialization) {
    databaseInitialization = initMongoDatabase().then(initialized => {
      ({ db, dbPath, bootstrapInfo } = initialized);
      return initialized;
    }).catch(error => {
      databaseInitialization = undefined;
      throw error;
    });
  }
  return databaseInitialization;
}

function setSecurityHeaders(res, isApi = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: https:; media-src 'self' https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; script-src 'self'; frame-src 'self' https://www.google.com https://maps.google.com; connect-src 'self'"
    );
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  // Vercel's Node runtime may already have parsed the request body.
  if (req.body !== undefined) {
    try {
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
      const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw);
      if (Buffer.byteLength(serialized || '') > MAX_BODY_BYTES) {
        return Promise.reject(Object.assign(new Error('Request body too large.'), { statusCode: 413 }));
      }
      return Promise.resolve(typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {});
    } catch {
      return Promise.reject(Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 }));
    }
  }
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Request body too large.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (process.env.TRUST_PROXY === '1' && typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',').at(-1).trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

const SUBMISSION_WINDOW_MS = 10 * 60 * 1000;

async function pruneExpiredSessions() {
  (await db.prepare("DELETE FROM sessions WHERE datetime(expires_at) <= datetime('now')").run());
}

async function getAuthenticatedAdmin(req) {
  const token = extractToken(req);
  if (!token) return null;
  (await pruneExpiredSessions());
  const tokenHash = hashToken(token);
  const row = (await db
    .prepare(`
      SELECT a.id, a.email, a.name, a.role, a.is_default_password, a.last_login_at, s.expires_at
      FROM sessions s
      JOIN admins a ON a.id = s.admin_id
      WHERE s.token_hash = ? AND datetime(s.expires_at) > datetime('now')
    `)
    .get(tokenHash));
  return row ? { admin: row, tokenHash } : null;
}

async function requireAdmin(req, res) {
  const session = (await getAuthenticatedAdmin(req));
  if (!session) {
    sendJson(res, 401, { error: 'Authentication required. Please sign in.' });
    return null;
  }
  return session;
}

async function logAudit(adminId, action, entityType = '', entityId = '', details = '') {
  (await db.prepare(`
    INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(adminId || null, action, entityType, String(entityId || ''), details));
}

async function recordEmailAudit(entityType, entityId, code, result, audience = 'owner') {
  try {
    const prefix = audience === 'member' ? 'member_confirmation' : 'email_notification';
    if (result && result.sent) {
      (await logAudit(
        null,
        prefix + '_sent',
        entityType,
        entityId,
        `${code} -> sent via ${result.provider} (id: ${result.id || 'n/a'}, to: ${result.to || 'owner'})`
      ));
    } else if (result && result.skipped) {
      (await logAudit(null, prefix + '_skipped', entityType, entityId, `${code} -> ${result.reason}`));
    } else {
      (await logAudit(
        null,
        prefix + '_failed',
        entityType,
        entityId,
        `${code} -> ${result?.reason || 'Unknown error'}`
      ));
    }
  } catch (err) {
    console.error('[FITZONE AUDIT ERROR] Could not record email notification audit log:', err.message);
  }
}

function serveStaticFile(req, res, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: 'Malformed URL path.' });
    return;
  }

  if (decodedPath === '/' || decodedPath === '') {
    decodedPath = '/index.html';
  } else if (decodedPath === '/admin' || decodedPath === '/admin/') {
    decodedPath = '/admin.html';
  } else if (decodedPath === '/member' || decodedPath === '/member/') {
    decodedPath = '/member.html';
  }

  // Block hidden files and backend directories
  const segments = decodedPath.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.') || seg === '..')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const lowerPath = decodedPath.toLowerCase();
  const publicFile = ['/index.html', '/admin.html', '/member.html', '/robots.txt', '/sitemap.xml',
    '/services/enquiry-service.js'].includes(lowerPath) || /^\/(assets|css|js)\//.test(lowerPath);
  if (
    !publicFile || decodedPath.includes('\\') || decodedPath.includes('\0') ||
    BLOCKED_PREFIXES.some((prefix) => lowerPath === prefix || lowerPath.startsWith(prefix + '/')) ||
    lowerPath.endsWith('.db') ||
    lowerPath.endsWith('.sqlite') ||
    lowerPath.endsWith('.env')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const resolved = path.resolve(ROOT_DIR, '.' + decodedPath);
  if (!resolved.startsWith(ROOT_DIR + path.sep) && resolved !== ROOT_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isAsset = decodedPath.startsWith('/assets/');
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': isAsset ? 'public, max-age=86400' : 'no-cache'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(resolved);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
}

async function handleApiRequest(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method.toUpperCase();

  try {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const origin = req.headers.origin;
      let sameOrigin = true;
      if (origin) {
        try { sameOrigin = new URL(origin).host === req.headers.host; }
        catch { sameOrigin = false; }
      }
      if (!sameOrigin || req.headers['sec-fetch-site'] === 'cross-site') {
        return sendJson(res, 403, { error: 'Cross-site requests are not allowed.' });
      }
    }
    // Health check
    if (method === 'GET' && pathname === '/api/site-content') {
      try {
        const content = await db.getSiteContent();
        return sendJson(res, 200, content);
      } catch {
        return sendJson(res, 503, { error: 'Website content is temporarily unavailable.' });
      }
    }
    if (method === 'GET' && pathname === '/api/health') {
      try { await db.ping(); }
      catch { return sendJson(res, 503, { status: 'unavailable', storage: 'mongodb' }); }
      return sendJson(res, 200, {
        status: 'ok',
        service: 'fitzone-backend',
        storage: 'mongodb',
        timestamp: new Date().toISOString()
      });
    }

    // ---- AUTH ----
    if (pathname.startsWith('/api/member/')) {
      const route = pathname.slice('/api/member/'.length);
      if (method === 'GET' && route === 'profile') {
        const profile = await db.members.profile(req);
        return profile ? sendJson(res, 200, profile) : sendJson(res, 401, { error: 'Please sign in.' });
      }
      if (method === 'POST' && route === 'logout') {
        const cookie = await db.members.logout(req);
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      }
      if (method === 'POST' && ['request-link', 'finish', 'login'].includes(route)) {
        const limit = await db.consumeRateLimit('member-' + route, getClientIp(req), 15, 15 * 60 * 1000);
        if (!limit.allowed) return sendJson(res, 429, { error: 'Too many attempts. Please try again later.' });
        const body = await readJsonBody(req);
        const email = validateEmail(body?.email);
        if (!email) return sendJson(res, 400, { error: 'Enter a valid email address.' });
        if (route === 'request-link') {
          const recovery = body.recovery === true;
          const name = typeof body.name === 'string' ? body.name.trim() : '';
          if (!recovery && (name.length < 2 || name.length > 100)) return sendJson(res, 400, { error: 'Enter your name.' });
          const recipientLimit = await db.consumeRateLimit('member-link-email', email, 3, 60 * 60 * 1000);
          if (!recipientLimit.allowed) return sendJson(res, 429, { error: 'Please wait before requesting another link.' });
          const result = await db.members.requestLink({ email, name, recovery });
          if (result.unavailable) return sendJson(res, 503, { error: 'Email delivery is unavailable. Please contact the gym.' });
          return sendJson(res, 200, { ok: true, message: 'If eligible, a password link has been sent to your email.' });
        }
        const password = typeof body.password === 'string' ? body.password : '';
        if (password.length < 12 || password.length > 128) return sendJson(res, 400, { error: 'Use a password of 12 to 128 characters.' });
        let cookie;
        if (route === 'finish') {
          if (typeof body.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.token)) return sendJson(res, 400, { error: 'Invalid or expired link.' });
          cookie = await db.members.finish({ email, token: body.token, password }, req);
        } else {
          cookie = await db.members.login(email, password, req);
        }
        if (!cookie) return sendJson(res, 401, { error: route === 'finish' ? 'Invalid or expired link.' : 'Invalid email or password.' });
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      }
      return sendJson(res, 404, { error: 'Not found.' });
    }
    if (method === 'POST' && pathname === '/api/auth/login') {
      const ip = getClientIp(req);
      const limit = await db.consumeRateLimit('login', ip, 8, 15 * 60 * 1000);
      if (!limit.allowed) {
        return sendJson(res, 429, {
          error: `Too many login attempts. Please wait ${limit.retryAfterSec} seconds and try again.`
        });
      }

      const body = await readJsonBody(req);
      const email = cleanString(body?.email, 254).toLowerCase();
      const password = typeof body?.password === 'string' ? body.password : '';

      if (!email || !password || password.length > 1024) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }

      const admin = (await db
        .prepare('SELECT id, email, name, password_hash, role, is_default_password FROM admins WHERE email = ?')
        .get(email));

      if (!admin || !verifyPassword(password, admin.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      await db.clearRateLimit('login', ip);
      (await pruneExpiredSessions());

      const token = generateSessionToken();
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString().replace('T', ' ').slice(0, 19);
      const userAgent = cleanString(req.headers['user-agent'] || '', 250);

      (await db.prepare(`
        INSERT INTO sessions (token_hash, admin_id, expires_at, user_agent)
        VALUES (?, ?, ?, ?)
      `).run(tokenHash, admin.id, expiresAt, userAgent));

      (await db.prepare("UPDATE admins SET last_login_at = datetime('now') WHERE id = ?").run(admin.id));
      (await logAudit(admin.id, 'admin_login', 'admin', admin.id, `Signed in from ${ip}`));

      return sendJson(
        res,
        200,
        {
          admin: {
            id: admin.id,
            email: admin.email,
            name: admin.name,
            role: admin.role,
            isDefaultPassword: Boolean(admin.is_default_password)
          },
          token,
          expiresAt
        },
        { 'Set-Cookie': buildSessionCookie(token, SESSION_TTL_MS / 1000, req) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const session = (await getAuthenticatedAdmin(req));
      if (session) {
        (await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(session.tokenHash));
        (await logAudit(session.admin.id, 'admin_logout', 'admin', session.admin.id, 'Signed out'));
      }
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': clearSessionCookie(req) }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const session = (await requireAdmin(req, res));
      if (!session) return;
      return sendJson(res, 200, {
        admin: {
          id: session.admin.id,
          email: session.admin.email,
          name: session.admin.name,
          role: session.admin.role,
          isDefaultPassword: Boolean(session.admin.is_default_password),
          lastLoginAt: session.admin.last_login_at
        }
      });
    }

    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const session = (await requireAdmin(req, res));
      if (!session) return;
      const body = await readJsonBody(req);
      const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

      if (!currentPassword || newPassword.length < 8) {
        return sendJson(res, 400, {
          error: 'Current password is required and new password must be at least 8 characters.'
        });
      }

      const row = (await db
        .prepare('SELECT id, password_hash FROM admins WHERE id = ?')
        .get(session.admin.id));

      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        return sendJson(res, 401, { error: 'Current password is incorrect.' });
      }

      (await db.prepare(`
        UPDATE admins
        SET password_hash = ?, is_default_password = 0, updated_at = datetime('now')
        WHERE id = ?
      `).run(hashPassword(newPassword), session.admin.id));

      // Invalidate other sessions for security
      (await db.prepare('DELETE FROM sessions WHERE admin_id = ? AND token_hash != ?').run(
        session.admin.id,
        session.tokenHash
      ));

      (await logAudit(session.admin.id, 'password_changed', 'admin', session.admin.id, 'Admin password updated'));
      return sendJson(res, 200, { ok: true, message: 'Password updated successfully.' });
    }

    // ---- PUBLIC SUBMISSIONS ----
    if (method === 'POST' && pathname === '/api/enquiries') {
      if (!(await db.consumeRateLimit('submission', getClientIp(req), 20, SUBMISSION_WINDOW_MS)).allowed) return sendJson(res, 429, { error: 'Too many submissions. Please try again later.' });
      const body = await readJsonBody(req);
      const plans = await db.getMembershipPlans();
      const result = validateEnquiryPayload(body, plans, plans.extraPlan);
      if (result.isBot) {
        return sendJson(res, 400, { error: 'Submission could not be processed.' });
      }
      if (!result.valid) {
        return sendJson(res, 400, { error: 'Please fix the highlighted fields.', fields: result.errors });
      }

      // Duplicate guard (same email + plan within 60 seconds)
      const recent = (await db
        .prepare(`
          SELECT id FROM enquiries
          WHERE email = ? AND membership_plan = ? AND datetime(created_at) >= datetime('now', '-60 seconds')
        `)
        .get(result.data.email, result.data.membershipPlan));

      if (recent) {
        return sendJson(res, 429, {
          error: 'A similar enquiry was just submitted. Please wait a minute before trying again.'
        });
      }

      const refCode = generateCode('ENQ');
      const info = (await db
        .prepare(`
          INSERT INTO enquiries (
            reference_code, full_name, phone, email, membership_plan,
            fitness_goal, message, source_context, consent
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          refCode,
          result.data.fullName,
          result.data.phone,
          result.data.email,
          result.data.membershipPlan,
          result.data.fitnessGoal,
          result.data.message,
          result.data.sourceContext,
          result.data.consent
        ));

      const savedEnquiry = (await db
        .prepare('SELECT * FROM enquiries WHERE id = ?')
        .get(Number(info.lastInsertRowid)));

      const emailResult = await sendEnquiryNotification(savedEnquiry);
      (await recordEmailAudit('enquiry', info.lastInsertRowid, refCode, emailResult));

      return sendJson(res, 201, {
        ok: true,
        id: Number(info.lastInsertRowid),
        referenceCode: refCode,
        message: 'Your enquiry has been securely saved. Our FITZONE team will contact you shortly.'
      });
    }

    if (method === 'POST' && pathname === '/api/registrations') {
      if (!(await db.consumeRateLimit('submission', getClientIp(req), 20, SUBMISSION_WINDOW_MS)).allowed) return sendJson(res, 429, { error: 'Too many submissions. Please try again later.' });
      const body = await readJsonBody(req);
      const result = validateRegistrationPayload(body, await db.getMembershipPlans());
      if (result.isBot) {
        return sendJson(res, 400, { error: 'Submission could not be processed.' });
      }
      if (!result.valid) {
        return sendJson(res, 400, { error: 'Please fix the highlighted fields.', fields: result.errors });
      }

      // Duplicate guard (same email + plan within 2 minutes)
      const recent = (await db
        .prepare(`
          SELECT id, registration_code FROM registrations
          WHERE email = ? AND membership_plan = ? AND datetime(created_at) >= datetime('now', '-120 seconds')
        `)
        .get(result.data.email, result.data.membershipPlan));

      if (recent) {
        return sendJson(res, 429, {
          error: `A registration for this plan (${recent.registration_code}) was just submitted. Please wait a moment.`
        });
      }

      const regCode = generateCode('MEM');
      const info = (await db
        .prepare(`
          INSERT INTO registrations (
            registration_code, full_name, phone, email, membership_plan,
            duration_months, fitness_goal, preferred_start_date,
            emergency_contact, medical_note, consent
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          regCode,
          result.data.fullName,
          result.data.phone,
          result.data.email,
          result.data.membershipPlan,
          result.data.durationMonths,
          result.data.fitnessGoal,
          result.data.preferredStartDate,
          result.data.emergencyContact,
          result.data.medicalNote,
          result.data.consent
        ));

      const savedRegistration = (await db
        .prepare('SELECT * FROM registrations WHERE id = ?')
        .get(Number(info.lastInsertRowid)));

      // Registration is already saved. Email failures must not turn it into a failed submission.
      const attempt = async (send) => {
        try { return await send(); }
        catch { return { sent: false, reason: 'Email processing failed.' }; }
      };
      const [ownerResult, memberResult] = await Promise.all([
        attempt(() => sendRegistrationNotification(savedRegistration)),
        attempt(async () => {
          const limit = await db.consumeRateLimit('registration-confirmation', savedRegistration.email, 3, 60 * 60 * 1000);
          if (!limit.allowed) return { sent: false, skipped: true, reason: 'Recipient email limit reached.' };
          return sendRegistrationConfirmation(savedRegistration);
        })
      ]);
      await Promise.all([
        recordEmailAudit('registration', info.lastInsertRowid, regCode, ownerResult),
        recordEmailAudit('registration', info.lastInsertRowid, regCode, memberResult, 'member')
      ]);

      return sendJson(res, 201, {
        ok: true,
        id: Number(info.lastInsertRowid),
        registrationCode: regCode,
        status: 'pending',
        message: memberResult.sent
          ? 'Registration saved. A confirmation email has been sent. Your membership request is pending club confirmation.'
          : 'Online registration stored successfully. Your membership request is pending confirmation.'
      });
    }

    // ---- ADMIN SUMMARY STATS ----
    if (method === 'GET' && pathname === '/api/admin/stats') {
      const session = (await requireAdmin(req, res));
      if (!session) return;

      const totalEnquiries = (await db.prepare('SELECT COUNT(*) AS c FROM enquiries').get()).c;
      const newEnquiries = (await db.prepare("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'new'").get()).c;
      const convertedEnquiries = (await db.prepare("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'converted'").get()).c;

      const totalRegistrations = (await db.prepare('SELECT COUNT(*) AS c FROM registrations').get()).c;
      const pendingRegistrations = (await db.prepare("SELECT COUNT(*) AS c FROM registrations WHERE status = 'pending'").get()).c;
      const activeMembers = (await db.prepare("SELECT COUNT(*) AS c FROM registrations WHERE status = 'active'").get()).c;

      const planBreakdown = (await db
        .prepare('SELECT membership_plan AS plan, COUNT(*) AS count FROM registrations GROUP BY membership_plan ORDER BY count DESC')
        .all());

      const recentActivity = (await db
        .prepare('SELECT id, action, entity_type, entity_id, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 12')
        .all());

      return sendJson(res, 200, {
        enquiries: {
          total: totalEnquiries,
          new: newEnquiries,
          converted: convertedEnquiries
        },
        registrations: {
          total: totalRegistrations,
          pending: pendingRegistrations,
          active: activeMembers
        },
        planBreakdown,
        recentActivity,
        emailStatus: getEmailConfigStatus()
      });
    }

    // ---- ADMIN ENQUIRIES ----
    if (method === 'GET' && pathname === '/api/enquiries/export') {
      const session = (await requireAdmin(req, res));
      if (!session) return;

      const rows = (await db
        .prepare('SELECT * FROM enquiries ORDER BY id DESC')
        .all());

      const csv = toCsv(
        ['ID', 'Reference', 'Full Name', 'Phone', 'Email', 'Plan', 'Goal', 'Status', 'Source', 'Message', 'Admin Notes', 'Created At'],
        rows.map((r) => [
          r.id,
          r.reference_code,
          r.full_name,
          r.phone,
          r.email,
          r.membership_plan,
          r.fitness_goal,
          r.status,
          r.source_context,
          r.message,
          r.admin_notes,
          r.created_at
        ])
      );

      (await logAudit(session.admin.id, 'export_enquiries_csv', 'enquiry', '', `Exported ${rows.length} rows`));
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="fitzone-enquiries.csv"'
      });
      res.end(csv);
      return;
    }

    if (method === 'GET' && pathname === '/api/enquiries') {
      const session = (await requireAdmin(req, res));
      if (!session) return;

      const status = cleanString(searchParams.get('status') || '', 30);
      const search = cleanString(searchParams.get('q') || '', 120);
      const where = [];
      const params = [];

      if (status && ENQUIRY_STATUSES.has(status)) {
        where.push('status = ?');
        params.push(status);
      }
      if (search) {
        where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ? OR reference_code LIKE ?)');
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const items = (await db
        .prepare(`SELECT * FROM enquiries ${clause} ORDER BY id DESC LIMIT 500`)
        .all(...params));

      return sendJson(res, 200, { items });
    }

    const enquiryMatch = pathname.match(/^\/api\/enquiries\/(\d+)$/);
    if (enquiryMatch) {
      const session = (await requireAdmin(req, res));
      if (!session) return;
      const id = Number(enquiryMatch[1]);

      if (method === 'PATCH') {
        const existing = (await db.prepare('SELECT id, status, admin_notes FROM enquiries WHERE id = ?').get(id));
        if (!existing) return sendJson(res, 404, { error: 'Enquiry not found.' });

        const body = await readJsonBody(req);
        const nextStatus = body.status !== undefined ? cleanString(body.status, 30) : existing.status;
        const nextNotes = body.adminNotes !== undefined ? cleanString(body.adminNotes, 1500) : existing.admin_notes;

        if (!ENQUIRY_STATUSES.has(nextStatus)) {
          return sendJson(res, 400, { error: 'Invalid enquiry status.' });
        }

        (await db.prepare(`
          UPDATE enquiries
          SET status = ?, admin_notes = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(nextStatus, nextNotes, id));

        const updated = (await db.prepare('SELECT * FROM enquiries WHERE id = ?').get(id));
        (await logAudit(session.admin.id, 'update_enquiry', 'enquiry', id, `Status -> ${nextStatus}`));
        return sendJson(res, 200, { item: updated });
      }

      if (method === 'DELETE') {
        const existing = (await db.prepare('SELECT id, reference_code FROM enquiries WHERE id = ?').get(id));
        if (!existing) return sendJson(res, 404, { error: 'Enquiry not found.' });
        (await db.prepare('DELETE FROM enquiries WHERE id = ?').run(id));
        (await logAudit(session.admin.id, 'delete_enquiry', 'enquiry', id, `Deleted ${existing.reference_code}`));
        return sendJson(res, 200, { ok: true });
      }
    }

    // ---- ADMIN REGISTRATIONS ----
    if (method === 'GET' && pathname === '/api/registrations/export') {
      const session = (await requireAdmin(req, res));
      if (!session) return;

      const rows = (await db
        .prepare('SELECT * FROM registrations ORDER BY id DESC')
        .all());

      const csv = toCsv(
        ['ID', 'Reg Code', 'Full Name', 'Phone', 'Email', 'Plan', 'Months', 'Goal', 'Start Date', 'Emergency Contact', 'Status', 'Payment', 'Medical Note', 'Admin Notes', 'Created At'],
        rows.map((r) => [
          r.id,
          r.registration_code,
          r.full_name,
          r.phone,
          r.email,
          r.membership_plan,
          r.duration_months,
          r.fitness_goal,
          r.preferred_start_date,
          r.emergency_contact,
          r.status,
          r.payment_status,
          r.medical_note,
          r.admin_notes,
          r.created_at
        ])
      );

      (await logAudit(session.admin.id, 'export_registrations_csv', 'registration', '', `Exported ${rows.length} rows`));
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="fitzone-registrations.csv"'
      });
      res.end(csv);
      return;
    }

    if (method === 'GET' && pathname === '/api/registrations') {
      const session = (await requireAdmin(req, res));
      if (!session) return;

      const status = cleanString(searchParams.get('status') || '', 30);
      const plan = cleanString(searchParams.get('plan') || '', 80);
      const search = cleanString(searchParams.get('q') || '', 120);
      const where = [];
      const params = [];

      if (status && REGISTRATION_STATUSES.has(status)) {
        where.push('status = ?');
        params.push(status);
      }
      if (plan) {
        where.push('membership_plan = ?');
        params.push(plan);
      }
      if (search) {
        where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ? OR registration_code LIKE ?)');
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const items = (await db
        .prepare(`SELECT * FROM registrations ${clause} ORDER BY id DESC LIMIT 500`)
        .all(...params));

      return sendJson(res, 200, { items });
    }

    const regMatch = pathname.match(/^\/api\/registrations\/(\d+)$/);
    if (regMatch) {
      const session = (await requireAdmin(req, res));
      if (!session) return;
      const id = Number(regMatch[1]);

      if (method === 'PATCH') {
        const existing = (await db
          .prepare('SELECT id, status, payment_status, admin_notes FROM registrations WHERE id = ?')
          .get(id));
        if (!existing) return sendJson(res, 404, { error: 'Registration not found.' });

        const body = await readJsonBody(req);
        const nextStatus = body.status !== undefined ? cleanString(body.status, 30) : existing.status;
        const nextPayment =
          body.paymentStatus !== undefined ? cleanString(body.paymentStatus, 30) : existing.payment_status;
        const nextNotes = body.adminNotes !== undefined ? cleanString(body.adminNotes, 1500) : existing.admin_notes;

        if (!REGISTRATION_STATUSES.has(nextStatus)) {
          return sendJson(res, 400, { error: 'Invalid registration status.' });
        }
        if (!PAYMENT_STATUSES.has(nextPayment)) {
          return sendJson(res, 400, { error: 'Invalid payment status.' });
        }

        (await db.prepare(`
          UPDATE registrations
          SET status = ?, payment_status = ?, admin_notes = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(nextStatus, nextPayment, nextNotes, id));

        const updated = (await db.prepare('SELECT * FROM registrations WHERE id = ?').get(id));
        (await logAudit(
          session.admin.id,
          'update_registration',
          'registration',
          id,
          `Status -> ${nextStatus}, Payment -> ${nextPayment}`
        ));
        return sendJson(res, 200, { item: updated });
      }

      if (method === 'DELETE') {
        const existing = (await db.prepare('SELECT id, registration_code FROM registrations WHERE id = ?').get(id));
        if (!existing) return sendJson(res, 404, { error: 'Registration not found.' });
        (await db.prepare('DELETE FROM registrations WHERE id = ?').run(id));
        (await logAudit(session.admin.id, 'delete_registration', 'registration', id, `Deleted ${existing.registration_code}`));
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: 'API endpoint not found.' });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) {
      console.error('[FITZONE API ERROR]', err);
    }
    return sendJson(res, statusCode, {
      error: statusCode >= 500 ? 'Internal server error.' : err.message
    });
  }
}

function handleRequest(req, res) {
  let urlObj;
  try { urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`); }
  catch { sendJson(res, 400, { error: 'Invalid request URL.' }); return; }
  const isApi = urlObj.pathname.startsWith('/api/');
  setSecurityHeaders(res, isApi);

  if (isApi) {
    return handleApiRequest(req, res, urlObj);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  serveStaticFile(req, res, urlObj.pathname);
}

const server = http.createServer(handleRequest);

async function startServer() {
  await ensureDatabase();
  // Local setup can update .env while the development server is running.
  // Deployment environment variables always take precedence.
  if (require.main === module && !['production', 'test'].includes(process.env.NODE_ENV) && fs.existsSync(ENV_FILE)) {
    fs.watchFile(ENV_FILE, { interval: 1000, persistent: false }, () => {
      try {
        const settings = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'));
        for (const key of LOCAL_EMAIL_KEYS) {
          if (externalEmailKeys.has(key)) continue;
          if (settings[key] === undefined) delete process.env[key];
          else process.env[key] = settings[key];
        }
      } catch { console.warn('[FITZONE ENV] Could not reload local email settings.'); }
    });
  }
  server.listen(PORT, HOST, () => {
  const emailStatus = getEmailConfigStatus();
  console.log(`\nFITZONE server running at http://${HOST}:${PORT}`);
  console.log(`Admin portal: http://${HOST}:${PORT}/admin`);
  console.log(`Database: ${dbPath}`);
  if (emailStatus.configured) {
    console.log(`Owner email notifications: ENABLED (provider: ${emailStatus.provider})`);
  } else {
    console.warn(`Owner email notifications: DISABLED (missing: ${emailStatus.missing.join(', ')})`);
  }
  console.log(`Member confirmation emails: ${emailStatus.memberConfirmationConfigured ? 'ENABLED' : 'DISABLED (configure Resend and EMAIL_FROM)'}`);
  if (bootstrapInfo) {
    console.log('\n--- Initial Admin Account Created ---');
    console.log(`Email:    ${bootstrapInfo.email}`);
    console.log('-------------------------------------\n');
  }
});

}

function shutdown() {
  server.close(async () => {
    try {
      await db?.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[FITZONE STARTUP] Database initialization failed:', err.message);
    process.exitCode = 1;
  });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { handleRequest, ensureDatabase };

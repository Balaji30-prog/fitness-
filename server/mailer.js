'use strict';

const DEFAULT_RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const DEFAULT_TIMEOUT_MS = 8000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderValue(value, maxLength = 200) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function parseSqliteUtcDate(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;
  const raw = String(dateStr).trim();
  const normalized = raw.includes('T')
    ? raw
    : `${raw.replace(' ', 'T')}${raw.endsWith('Z') ? '' : 'Z'}`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatRegistrationDate(dateStr, timeZone = process.env.EMAIL_TIMEZONE || DEFAULT_TIMEZONE) {
  const date = parseSqliteUtcDate(dateStr);
  let localFormatted = date.toISOString();
  try {
    localFormatted = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone
    }).format(date);
  } catch {
    // Fallback to UTC string if an invalid timezone is configured
  }
  return {
    display: `${localFormatted} (${timeZone})`,
    iso: date.toISOString()
  };
}

function getEmailConfig({ requireOwner = true, requireSender = false } = {}) {
  const provider = (process.env.EMAIL_PROVIDER || 'resend').trim().toLowerCase();
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPassword = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
  const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || '').trim();
  const fromEmail = (process.env.EMAIL_FROM || (provider === 'gmail' && gmailUser
    ? 'LEE Gym <' + gmailUser + '>' : 'LEE Gym <onboarding@resend.dev>')).trim();
  const apiUrl = (process.env.RESEND_API_URL || DEFAULT_RESEND_API_URL).trim();
  const parsedTimeout = Number(process.env.EMAIL_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_TIMEOUT_MS;
  const timeZone = (process.env.EMAIL_TIMEZONE || DEFAULT_TIMEZONE).trim();
  const senderAddress = fromEmail.match(/<([^<>]+)>\s*$/)?.[1] || fromEmail;

  const missing = [];
  if (provider === 'gmail') {
    if (!EMAIL_REGEX.test(gmailUser)) missing.push('GMAIL_USER');
    if (gmailPassword.length !== 16 || /^(?:your|replace)/i.test(gmailPassword)) missing.push('GMAIL_APP_PASSWORD');
  } else if (provider === 'resend') {
    if (!apiKey || /^(?:your[_ -]|replace[_ -]|<)/i.test(apiKey)) missing.push('RESEND_API_KEY');
  } else missing.push('EMAIL_PROVIDER');
  if (requireOwner && !ownerEmail) missing.push('OWNER_NOTIFICATION_EMAIL');
  else if (requireOwner && !EMAIL_REGEX.test(ownerEmail)) missing.push('OWNER_NOTIFICATION_EMAIL (invalid email format)');
  if (!fromEmail || !EMAIL_REGEX.test(senderAddress) || /[\r\n]/.test(fromEmail)) missing.push('EMAIL_FROM (invalid sender address)');
  if (provider === 'gmail' && senderAddress.toLowerCase() !== gmailUser.toLowerCase()) missing.push('EMAIL_FROM (must match GMAIL_USER)');
  if (provider === 'resend' && requireSender && (!process.env.EMAIL_FROM?.trim() || /[\r\n]/.test(fromEmail) ||
      !EMAIL_REGEX.test(senderAddress) || /@resend\.dev$/i.test(senderAddress))) {
    missing.push('EMAIL_FROM (sender on your verified domain)');
  }

  return {
    configured: missing.length === 0,
    missing,
    provider,
    gmailUser,
    gmailPassword,
    apiKey,
    ownerEmail,
    fromEmail,
    apiUrl,
    timeoutMs,
    timeZone
  };
}

function getEmailConfigStatus() {
  const cfg = getEmailConfig();
  const member = getEmailConfig({ requireOwner: false, requireSender: true });
  return {
    configured: cfg.configured,
    missing: cfg.missing,
    provider: cfg.provider,
    ownerEmailConfigured: Boolean(cfg.ownerEmail && EMAIL_REGEX.test(cfg.ownerEmail)),
    fromEmailConfigured: Boolean(cfg.fromEmail),
    memberConfirmationConfigured: member.configured,
    memberConfirmationMissing: member.missing
  };
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function createGmailTransport(cfg) {
  return require('nodemailer').createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: cfg.gmailUser, pass: cfg.gmailPassword },
    connectionTimeout: cfg.timeoutMs,
    greetingTimeout: cfg.timeoutMs,
    socketTimeout: cfg.timeoutMs,
    tls: { minVersion: 'TLSv1.2' }
  });
}

async function sendEmail({ to, subject, html, text, replyTo }) {
  const cfg = getEmailConfig({ requireOwner: !to, requireSender: Boolean(to) });
  if (!cfg.configured) {
    const reason = `Email notifications not configured (missing: ${cfg.missing.join(', ')})`;
    console.warn(`[LEE Gym EMAIL] SKIPPED — ${reason}`);
    return {
      sent: false,
      skipped: true,
      provider: cfg.provider,
      reason
    };
  }

  const recipient = (to || cfg.ownerEmail).trim();
  if (!EMAIL_REGEX.test(recipient)) {
    const reason = 'Invalid recipient email address.';
    console.error(`[LEE Gym EMAIL] FAILED — ${reason}`);
    return {
      sent: false,
      skipped: false,
      provider: cfg.provider,
      reason
    };
  }

  if (cfg.provider === 'gmail') {
    const transport = createGmailTransport(cfg);
    try {
      const result = await transport.sendMail({
        from: cfg.fromEmail, to: recipient, subject: sanitizeHeaderValue(subject), html, text,
        ...(replyTo && EMAIL_REGEX.test(String(replyTo).trim()) ? { replyTo: sanitizeHeaderValue(replyTo, 254) } : {})
      });
      if (!result.accepted?.length) return { sent: false, provider: 'gmail', reason: 'Gmail did not accept the recipient.' };
      return { sent: true, provider: 'gmail', id: result.messageId, to: maskEmail(recipient) };
    } catch (error) {
      const reason = error.code === 'EAUTH' ? 'Gmail authentication failed.' : 'Gmail SMTP delivery failed.';
      console.error('[LEE Gym EMAIL] ' + reason);
      return { sent: false, provider: 'gmail', reason };
    } finally { transport.close(); }
  }

  const payload = {
    from: cfg.fromEmail,
    to: [recipient],
    subject: sanitizeHeaderValue(subject),
    html,
    text
  };

  if (replyTo && EMAIL_REGEX.test(String(replyTo).trim())) {
    payload.reply_to = sanitizeHeaderValue(replyTo, 254);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const response = await fetch(cfg.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const providerMsg = data.message || data.error || `HTTP ${response.status}`;
      console.error(
        `[LEE Gym EMAIL] FAILED — Resend returned ${response.status} for ${maskEmail(recipient)}: ${providerMsg}`
      );
      return {
        sent: false,
        skipped: false,
        provider: 'resend',
        statusCode: response.status,
        reason: String(providerMsg)
      };
    }

    console.log(
      `[LEE Gym EMAIL] SENT — id=${data.id || 'unknown'} to=${maskEmail(recipient)} subject="${payload.subject}"`
    );
    return {
      sent: true,
      skipped: false,
      provider: 'resend',
      id: data.id || null,
      to: maskEmail(recipient)
    };
  } catch (err) {
    const isTimeout = err && err.name === 'AbortError';
    const reason = isTimeout
      ? `Request timed out after ${cfg.timeoutMs}ms`
      : err?.message || 'Network error while sending email';
    console.error(`[LEE Gym EMAIL] FAILED — ${reason}`);
    return {
      sent: false,
      skipped: false,
      provider: 'resend',
      reason
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildRowsHtml(rows) {
  return rows
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#374151;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;color:#111827;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');
}

function buildRowsText(rows) {
  return rows
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');
}

function buildEmailLayout({ heading, intro, rows, footer }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="background:#090B09;padding:20px 24px;border-bottom:3px solid #B6FF00;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#B6FF00;font-weight:700;">LEE Gym Gym &amp; Fitness Club</div>
        <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;font-weight:700;">${escapeHtml(heading)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px 8px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#374151;">${escapeHtml(intro)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;border:1px solid #e5e7eb;font-size:14px;">
          ${buildRowsHtml(rows)}
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px 22px;font-size:12px;color:#6b7280;">
        ${escapeHtml(footer)}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendRegistrationNotification(registration) {
  const cfg = getEmailConfig();
  const formattedDate = formatRegistrationDate(registration.created_at, cfg.timeZone);
  const subject = `New Gym Registration: ${registration.full_name} (${registration.registration_code})`;

  const rows = [
    ['Registration ID', registration.registration_code],
    ['Customer Name', registration.full_name],
    ['Email Address', registration.email],
    ['Phone Number', registration.phone],
    ['Registration Date', formattedDate.display],
    ['Registration Date (UTC)', formattedDate.iso],
    ['Membership Plan', `${registration.membership_plan} (${registration.duration_months} month${registration.duration_months === 1 ? '' : 's'})`],
    ['Fitness Goal', registration.fitness_goal],
    ['Preferred Start Date', registration.preferred_start_date || 'Not specified'],
    ['Emergency Contact', registration.emergency_contact || 'Not provided'],
    ['Health / Injury Note', registration.medical_note || 'None provided'],
    ['Status', registration.status || 'pending']
  ];

  const html = buildEmailLayout({
    heading: 'New Member Registration',
    intro: 'A new customer has completed the online membership registration form on your website.',
    rows,
    footer: 'You can reply directly to this email to reach the customer, or manage this registration inside your Admin Portal.'
  });

  const text = [
    'New Member Registration - LEE Gym Gym & Fitness Club',
    '',
    buildRowsText(rows),
    '',
    'Reply directly to this email to contact the customer.'
  ].join('\n');

  return sendEmail({
    subject,
    html,
    text,
    replyTo: registration.email
  });
}

async function sendRegistrationConfirmation(registration) {
  const rows = [
    ['Registration reference', registration.registration_code],
    ['Membership plan', registration.membership_plan],
    ['Status', 'Pending club confirmation']
  ];
  const intro = 'Thank you for registering with LEE Gym, ' + registration.full_name +
    '. We have received your membership request. Our team will contact you to confirm the next steps.';
  const footer = 'Please keep this email for your records. Reply to this email if you have questions.';
  return sendEmail({
    to: registration.email,
    subject: 'LEE Gym registration received — ' + registration.registration_code,
    html: buildEmailLayout({ heading: 'Registration received', intro, rows, footer }),
    text: ['LEE Gym — Registration received', '', intro, '', buildRowsText(rows), '', footer].join('\n'),
    replyTo: process.env.OWNER_NOTIFICATION_EMAIL
  });
}

async function sendEnquiryNotification(enquiry) {
  const cfg = getEmailConfig();
  const formattedDate = formatRegistrationDate(enquiry.created_at, cfg.timeZone);
  const subject = `New Gym Enquiry: ${enquiry.full_name} (${enquiry.reference_code})`;

  const rows = [
    ['Reference Code', enquiry.reference_code],
    ['Customer Name', enquiry.full_name],
    ['Email Address', enquiry.email],
    ['Phone Number', enquiry.phone],
    ['Submitted Date', formattedDate.display],
    ['Submitted Date (UTC)', formattedDate.iso],
    ['Interested Plan', enquiry.membership_plan],
    ['Fitness Goal', enquiry.fitness_goal],
    ['Message', enquiry.message || 'No message provided'],
    ['Source', enquiry.source_context || 'contact-form']
  ];

  const html = buildEmailLayout({
    heading: 'New Membership Enquiry',
    intro: 'A new visitor has submitted the membership enquiry form on your website.',
    rows,
    footer: 'You can reply directly to this email to follow up, or review this enquiry inside your Admin Portal.'
  });

  const text = [
    'New Membership Enquiry - LEE Gym Gym & Fitness Club',
    '',
    buildRowsText(rows),
    '',
    'Reply directly to this email to follow up.'
  ].join('\n');

  return sendEmail({
    subject,
    html,
    text,
    replyTo: enquiry.email
  });
}

module.exports = {
  escapeHtml,
  formatRegistrationDate,
  getEmailConfigStatus,
  createGmailTransport,
  sendEmail,
  sendRegistrationNotification,
  sendRegistrationConfirmation,
  sendEnquiryNotification
};

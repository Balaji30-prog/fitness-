'use strict';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+]?[\d\s().-]{7,20}$/;

const VALID_PLANS = new Map([
  ['Monthly Membership', 1],
  ['Quarterly Membership', 3],
  ['Yearly Membership', 12]
]);

const ENQUIRY_STATUSES = new Set(['new', 'contacted', 'converted', 'closed']);
const REGISTRATION_STATUSES = new Set(['pending', 'contacted', 'active', 'cancelled']);
const PAYMENT_STATUSES = new Set(['unpaid', 'verified', 'waived']);

function cleanString(value, maxLength = 500) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\0/g, '').slice(0, maxLength);
}

function normalizePhone(phone) {
  return cleanString(phone, 30);
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && email.length <= 254;
}

function isValidPhone(phone) {
  const digitsOnly = phone.replace(/\D/g, '');
  return PHONE_REGEX.test(phone) && digitsOnly.length >= 7 && digitsOnly.length <= 15;
}

function validateEnquiryPayload(body) {
  const errors = {};
  if (body && cleanString(body.website, 100)) {
    // Honeypot filled -> bot submission
    return { valid: false, isBot: true, errors: { form: 'Submission rejected.' } };
  }

  const fullName = cleanString(body?.fullName, 120);
  const phone = normalizePhone(body?.phone);
  const email = cleanString(body?.email, 254).toLowerCase();
  const membershipPlan = cleanString(body?.membershipPlan, 80);
  const fitnessGoal = cleanString(body?.fitnessGoal, 100) || 'General Fitness';
  const message = cleanString(body?.message, 1500);
  const sourceContext = cleanString(body?.sourceContext, 80) || 'contact-form';
  const consent = Boolean(body?.consent);

  if (fullName.length < 2) errors.fullName = 'Please enter your full name (at least 2 characters).';
  if (!isValidPhone(phone)) errors.phone = 'Please enter a valid phone number.';
  if (!isValidEmail(email)) errors.email = 'Please enter a valid email address.';
  if (!membershipPlan) errors.membershipPlan = 'Please select a membership plan.';
  if (!consent) errors.consent = 'Please confirm consent to be contacted regarding your enquiry.';

  return {
    valid: Object.keys(errors).length === 0,
    isBot: false,
    errors,
    data: {
      fullName,
      phone,
      email,
      membershipPlan,
      fitnessGoal,
      message,
      sourceContext,
      consent: consent ? 1 : 0
    }
  };
}

function validateRegistrationPayload(body) {
  const errors = {};
  if (body && cleanString(body.website, 100)) {
    return { valid: false, isBot: true, errors: { form: 'Submission rejected.' } };
  }

  const fullName = cleanString(body?.fullName, 120);
  const phone = normalizePhone(body?.phone);
  const email = cleanString(body?.email, 254).toLowerCase();
  const membershipPlan = cleanString(body?.membershipPlan, 80);
  const fitnessGoal = cleanString(body?.fitnessGoal, 100) || 'General Fitness';
  const preferredStartDate = cleanString(body?.preferredStartDate, 20);
  const emergencyContact = normalizePhone(body?.emergencyContact);
  const medicalNote = cleanString(body?.medicalNote, 1000);
  const consent = Boolean(body?.consent);

  if (fullName.length < 2) errors.fullName = 'Please enter your full name (at least 2 characters).';
  if (!isValidPhone(phone)) errors.phone = 'Please enter a valid phone number.';
  if (!isValidEmail(email)) errors.email = 'Please enter a valid email address.';
  if (!VALID_PLANS.has(membershipPlan)) {
    errors.membershipPlan = 'Please select Monthly, Quarterly, or Yearly Membership.';
  }
  if (preferredStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(preferredStartDate)) {
    errors.preferredStartDate = 'Please provide a valid preferred start date.';
  }
  if (emergencyContact && !isValidPhone(emergencyContact)) {
    errors.emergencyContact = 'Please enter a valid emergency contact phone number.';
  }
  if (!consent) {
    errors.consent = 'Please confirm agreement to register your enquiry details with FITZONE.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    isBot: false,
    errors,
    data: {
      fullName,
      phone,
      email,
      membershipPlan,
      durationMonths: VALID_PLANS.get(membershipPlan) || 3,
      fitnessGoal,
      preferredStartDate,
      emergencyContact,
      medicalNote,
      consent: consent ? 1 : 0
    }
  };
}

function csvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  // Protect spreadsheets against CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

module.exports = {
  VALID_PLANS,
  ENQUIRY_STATUSES,
  REGISTRATION_STATUSES,
  PAYMENT_STATUSES,
  cleanString,
  isValidEmail,
  validateEnquiryPayload,
  validateRegistrationPayload,
  toCsv
};

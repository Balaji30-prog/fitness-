'use strict';

const crypto = require('node:crypto');

function generateCode(prefix) {
  const year = new Date().getFullYear();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `FZ-${prefix}-${year}-${random}`;
}

module.exports = { generateCode };

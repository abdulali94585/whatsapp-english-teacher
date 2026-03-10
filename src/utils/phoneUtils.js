'use strict';
const { parsePhoneNumberFromString } = require('libphonenumber-js');

/**
 * Detect subscription region from a WhatsApp E.164 phone number.
 * Returns 'IN' | 'AE' | 'GLOBAL'
 */
function detectRegion(phone) {
  try {
    const parsed = parsePhoneNumberFromString('+' + phone);
    if (!parsed) return 'GLOBAL';
    const country = parsed.country;
    if (country === 'IN') return 'IN';
    if (country === 'AE') return 'AE';
    return 'GLOBAL';
  } catch {
    return 'GLOBAL';
  }
}

/**
 * Detect likely country name from phone number.
 */
function detectCountry(phone) {
  try {
    const parsed = parsePhoneNumberFromString('+' + phone);
    return parsed?.country || 'Unknown';
  } catch {
    return 'Unknown';
  }
}

module.exports = { detectRegion, detectCountry };

import { fromUnits } from './units.js';

export const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}(?:\.[a-zA-Z0-9]{2,})?$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const BANK_ACCOUNT_DIGITS_REGEX = /^\d+$/;
export const BANK_ACCOUNT_LENGTH_REGEX = /^\d{6,20}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function maskUpi(upi) {
  const clean = typeof upi === 'string' ? upi.trim() : '';
  const at = clean.indexOf('@');
  if (at <= 0) return '••••';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}•••@${domain}`;
}

export function maskEmail(email) {
  const clean = typeof email === 'string' ? email.trim() : '';
  const at = clean.indexOf('@');
  if (at <= 0) return '••••';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}•••@${domain}`;
}

export function maskAccountNumber(accountNumber) {
  const clean = typeof accountNumber === 'string' ? accountNumber.replace(/\s+/g, '') : '';
  if (clean.length <= 4) return clean ? `••••${clean}` : '••••';
  return `••••${clean.slice(-4)}`;
}

export function parseBankDestination(rawDestination) {
  if (typeof rawDestination !== 'string') return null;
  const trimmed = rawDestination.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const holderName = typeof parsed.holderName === 'string' ? parsed.holderName.trim() : '';
    const accountNumber = typeof parsed.accountNumber === 'string' ? parsed.accountNumber.trim() : '';
    const ifsc = typeof parsed.ifsc === 'string' ? parsed.ifsc.trim().toUpperCase() : '';
    if (!holderName && !accountNumber && !ifsc) return null;
    return { holderName, accountNumber, ifsc };
  } catch {
    return null;
  }
}

export function validateBankDetailsInput(rawBankDetails) {
  if (!rawBankDetails || typeof rawBankDetails !== 'object' || Array.isArray(rawBankDetails)) {
    return { ok: false, error: 'INVALID_DESTINATION', message: 'Enter valid bank account details.' };
  }

  const holderName =
    typeof rawBankDetails.holderName === 'string'
      ? rawBankDetails.holderName.trim().replace(/\s+/g, ' ')
      : '';
  const accountNumber =
    typeof rawBankDetails.accountNumber === 'string' ? rawBankDetails.accountNumber.trim() : '';
  const confirmAccountNumber =
    typeof rawBankDetails.confirmAccountNumber === 'string'
      ? rawBankDetails.confirmAccountNumber.trim()
      : undefined;
  const ifsc =
    typeof rawBankDetails.ifsc === 'string' ? rawBankDetails.ifsc.trim().toUpperCase() : '';

  if (holderName.length < 2 || holderName.length > 80) {
    return {
      ok: false,
      error: 'INVALID_BANK_HOLDER',
      message: 'Enter a valid account holder name (2–80 characters).',
    };
  }
  if (!BANK_ACCOUNT_DIGITS_REGEX.test(accountNumber) || !BANK_ACCOUNT_LENGTH_REGEX.test(accountNumber)) {
    return {
      ok: false,
      error: 'INVALID_BANK_ACCOUNT',
      message: 'Account number must contain 6 to 20 digits only.',
    };
  }
  if (confirmAccountNumber !== undefined && confirmAccountNumber !== accountNumber) {
    return {
      ok: false,
      error: 'BANK_ACCOUNT_MISMATCH',
      message: 'Account numbers do not match.',
    };
  }
  if (!IFSC_REGEX.test(ifsc)) {
    return {
      ok: false,
      error: 'INVALID_IFSC',
      message: 'Enter a valid IFSC code (4 letters, 0, then 6 letters or digits).',
    };
  }

  return {
    ok: true,
    bankDetails: {
      holderName,
      accountNumber,
      ifsc,
    },
    storedDestination: JSON.stringify({
      holderName,
      accountNumber,
      ifsc,
    }),
  };
}

export function formatMaskedDestination(method, rawDestination) {
  const normalizedMethod = String(method || '').toLowerCase();
  if (normalizedMethod === 'bank') {
    const parsed = parseBankDestination(rawDestination);
    if (parsed) {
      return `A/C ${maskAccountNumber(parsed.accountNumber)}${parsed.ifsc ? ` · ${parsed.ifsc}` : ''}`;
    }
    return maskAccountNumber(String(rawDestination || ''));
  }
  if (normalizedMethod === 'upi') {
    return maskUpi(rawDestination);
  }
  if (normalizedMethod === 'paypal') {
    return maskEmail(rawDestination);
  }
  return '';
}

export function serializeWithdrawalForUser(row) {
  const maskedDestination = formatMaskedDestination(row.method, row.destination);
  return {
    id: row.id,
    method: row.method,
    destination: maskedDestination,
    maskedDestination,
    diamonds: Number(row.diamonds),
    amount: fromUnits(row.amount_units),
    rupees: Number(row.rupees),
    status: row.status,
    adminNote: row.admin_note || null,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at || null,
  };
}

export function serializeWithdrawalForAdmin(row) {
  const method = String(row.method || '').toLowerCase();
  const bankDetails = method === 'bank' ? parseBankDestination(row.destination) : null;
  const readableDestination = bankDetails
    ? `${bankDetails.holderName} · A/C ${bankDetails.accountNumber} · IFSC ${bankDetails.ifsc}`
    : row.destination || '';

  return {
    id: row.id,
    telegramId: row.telegram_id,
    uniqueId: row.unique_id || '',
    username: row.username || '',
    firstName: row.first_name || '',
    method: row.method,
    destination: readableDestination,
    maskedDestination: formatMaskedDestination(row.method, row.destination),
    ...(bankDetails ? { bankDetails } : {}),
    diamonds: Number(row.diamonds),
    amount: fromUnits(row.amount_units),
    rupees: Number(row.rupees),
    status: row.status,
    adminNote: row.admin_note || '',
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
  };
}

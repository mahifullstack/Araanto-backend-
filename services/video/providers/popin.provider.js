const { env } = require('../../../config/env');
const { ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function isValidPopinJoinUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl));
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'popin.to' || host.endsWith('.popin.to');
  } catch {
    return false;
  }
}

/**
 * Formats a UTC Date into Popin's required IST format: "Fri, 19 Sep 2025 07:30 PM"
 */
function formatPopinScheduleTime(utcDate) {
  const ist = new Date(utcDate.getTime() + 5.5 * 60 * 60 * 1000);
  const dow = WEEKDAYS[ist.getUTCDay()];
  const day = String(ist.getUTCDate()).padStart(2, '0');
  const mon = MONTHS[ist.getUTCMonth()];
  const year = ist.getUTCFullYear();
  let hours = ist.getUTCHours();
  const mins = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dow}, ${day} ${mon} ${year} ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
}

function getHeaders() {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-API-KEY': env.POPIN_API_KEY,
    'X-TOKEN': env.POPIN_SELLER_TOKEN,
  };
}

async function callPopin(path, { method = 'GET', body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.POPIN_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.POPIN_BASE_URL}${path}`, {
      method,
      headers: getHeaders(),
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AppError('Video provider rejected the request', 503, ERROR_CODES.VIDEO_UNAVAILABLE);
    }
    return await res.json();
  } catch (err) {
    if (err instanceof AppError) throw err;
    const isAbort = err && err.name === 'AbortError';
    throw new AppError(
      isAbort ? 'Video provider timed out' : 'Video provider is unavailable',
      503,
      ERROR_CODES.VIDEO_UNAVAILABLE,
      { timeout: isAbort }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function capture({ name, mobile, email, group, pinCode }) {
  const data = await callPopin('/capture', {
    method: 'POST',
    body: {
      name,
      mobile,
      email,
      group: group || env.POPIN_GROUP,
      pin_code: pinCode,
    },
  });
  if (!data || data.status !== 1 || !data.customer_id || !isValidPopinJoinUrl(data.url)) {
    throw new AppError('Invalid response from video provider', 503, ERROR_CODES.VIDEO_UNAVAILABLE);
  }
  return { customerId: String(data.customer_id), joinUrl: data.url };
}

async function getSlots() {
  const data = await callPopin('/slots', { method: 'GET' });
  return {
    timezone: data?.timezone || 'Asia/Kolkata',
    slotMinutes: data?.slotDiff || 30,
    days: Array.isArray(data?.availability) ? data.availability : [],
  };
}

async function schedule({ customerId, at }) {
  const timeStr = formatPopinScheduleTime(new Date(at));
  const data = await callPopin('/schedule', {
    method: 'POST',
    body: { customer_id: customerId, time: timeStr },
  });
  if (!data || data.status !== 1) {
    throw new AppError('Slot scheduling rejected by video provider', 409, ERROR_CODES.SLOT_NOT_AVAILABLE);
  }
  return { confirmed: true };
}

module.exports = {
  isValidPopinJoinUrl,
  formatPopinScheduleTime,
  capture,
  getSlots,
  schedule,
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function getIstDayBounds(date = new Date()) {
  const istTime = date.getTime() + IST_OFFSET_MS;
  const istDayStart = Math.floor(istTime / DAY_MS) * DAY_MS;
  const startOfDay = new Date(istDayStart - IST_OFFSET_MS);
  const endOfDay = new Date(startOfDay.getTime() + DAY_MS - 1);
  return { startOfDay, endOfDay };
}

function addDaysIst(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

function getIstDateKey(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function parseHhMm(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function getIstMinutesOfDay(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

function getIstDayOfWeek(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.getUTCDay(); // 0=Sun..6=Sat
}

function isInTimeWindow(minutesOfDay, startHhMm, endHhMm) {
  const start = parseHhMm(startHhMm);
  const end = parseHhMm(endHhMm);
  if (start <= end) {
    return minutesOfDay >= start && minutesOfDay < end;
  }
  // Crosses midnight (e.g. 21:00 -> 08:00)
  return minutesOfDay >= start || minutesOfDay < end;
}

function isInQuietHours(date, startHhMm, endHhMm) {
  return isInTimeWindow(getIstMinutesOfDay(date), startHhMm, endHhMm);
}

function isInWorkHours(date, startHhMm, endHhMm) {
  return isInTimeWindow(getIstMinutesOfDay(date), startHhMm, endHhMm);
}

/**
 * Returns the next occurrence of endHhMm (IST) after or at `date`.
 */
function nextTimeAtIst(date, hhmm) {
  const targetMinutes = parseHhMm(hhmm);
  const { startOfDay } = getIstDayBounds(date);
  let candidate = new Date(startOfDay.getTime() + targetMinutes * 60 * 1000);
  if (candidate <= date) {
    candidate = new Date(candidate.getTime() + DAY_MS);
  }
  return candidate;
}

module.exports = {
  IST_OFFSET_MS,
  DAY_MS,
  getIstDayBounds,
  addDaysIst,
  getIstDateKey,
  getIstMinutesOfDay,
  getIstDayOfWeek,
  isInQuietHours,
  isInWorkHours,
  nextTimeAtIst,
};

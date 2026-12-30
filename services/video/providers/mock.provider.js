const { getIstDateKey, addDaysIst } = require('../../../utils/dates');

let seq = 1;

async function capture() {
  const id = `mock-cust-${seq++}`;
  return {
    customerId: id,
    joinUrl: `https://call.popin.to/join/${id}`,
  };
}

async function getSlots() {
  const tomorrow = getIstDateKey(addDaysIst(new Date(), 1));
  const dayAfter = getIstDateKey(addDaysIst(new Date(), 2));
  return {
    timezone: 'Asia/Kolkata',
    slotMinutes: 30,
    days: [
      { date: tomorrow, slots: ['10:00 AM', '11:00 AM', '03:00 PM', '07:30 PM'] },
      { date: dayAfter, slots: ['10:00 AM', '12:00 PM', '04:00 PM'] },
    ],
  };
}

async function schedule() {
  return { confirmed: true };
}

module.exports = { capture, getSlots, schedule };

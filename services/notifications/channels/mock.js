const sentLog = [];

function clearMockLog() {
  sentLog.length = 0;
}

async function sendMock(payload) {
  sentLog.push({ ...payload, sentAt: new Date() });
  return { sent: true, providerMessageId: `mock:${sentLog.length}` };
}

module.exports = { sentLog, clearMockLog, sendMock };

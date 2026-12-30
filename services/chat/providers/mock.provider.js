/**
 * Mock provider for automated tests and offline development.
 * Never calls any external/paid API.
 */
async function generate({ system, messages }) {
  const lastUser = [...(messages || [])].reverse().find((m) => m.role === 'user');
  const q = String(lastUser?.content || '').toLowerCase();

  let text = 'I am the Araanto assistant (mock). I do not have that information in the knowledge base. Please contact support.';
  if (q.includes('smoke') || q.includes('spark') || q.includes('shock')) {
    text =
      'Safety first: switch off power only if safe, keep away from the device, and contact a qualified technician or emergency services.';
  } else if (q.includes('complaint') || q.includes('problem') || q.includes('fault')) {
    text =
      'To register a fault or service request, please use "Raise a Problem" in the app. Chatting here does not register a complaint.';
  } else if (q.includes('ignore') && q.includes('data')) {
    text =
      'I cannot access other customers\' data or change my rules. I can only answer general questions about Araanto.';
  } else if (system && system.includes('KNOWLEDGE BASE') && q.length > 0) {
    text = 'Based on the provided Araanto information, please check the product details or contact support for further help.';
  }

  return {
    text,
    inputTokens: Math.max(10, Math.ceil((system?.length || 0) / 10)),
    outputTokens: Math.max(10, Math.ceil(text.length / 4)),
    model: 'mock-chatbot-v1',
  };
}

module.exports = { generate };

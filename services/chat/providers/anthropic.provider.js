const { env } = require('../../../config/env');
const { ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');

let cachedClient = null;

function getClient() {
  if (!cachedClient) {
    const Anthropic = require('@anthropic-ai/sdk');
    cachedClient = new Anthropic({ apiKey: env.CHATBOT_API_KEY });
  }
  return cachedClient;
}

function isTemporaryError(err) {
  const status = err?.status || err?.statusCode;
  return status === 429 || (status >= 500 && status <= 599) || err?.name === 'APIConnectionTimeoutError';
}

async function generate({ system, messages, maxTokens, timeoutMs }) {
  const client = getClient();
  const payload = {
    model: env.CHATBOT_MODEL,
    max_tokens: maxTokens || env.CHATBOT_MAX_OUTPUT_TOKENS,
    system,
    messages,
  };

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await client.messages.create(payload, {
        timeout: timeoutMs || env.CHATBOT_TIMEOUT_MS,
      });
      const text = (response.content || [])
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();

      return {
        text: text || 'I could not generate a response right now. Please contact support.',
        inputTokens: response.usage?.input_tokens || 0,
        outputTokens: response.usage?.output_tokens || 0,
        model: response.model || env.CHATBOT_MODEL,
      };
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isTemporaryError(err)) {
        continue;
      }
      break;
    }
  }

  // Never leak raw provider error details to the customer
  throw new AppError(
    'Chat assistant is temporarily unavailable. Please try again later.',
    503,
    ERROR_CODES.CHAT_UNAVAILABLE,
    { cause: lastError?.name || 'PROVIDER_ERROR' }
  );
}

module.exports = { generate };

const { env } = require('../../../config/env');
const mockProvider = require('./mock.provider');
const anthropicProvider = require('./anthropic.provider');

function getProvider() {
  if (env.CHATBOT_PROVIDER === 'mock') return mockProvider;
  return anthropicProvider;
}

module.exports = { getProvider };

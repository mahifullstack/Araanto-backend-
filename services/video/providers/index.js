const { env } = require('../../../config/env');
const mockProvider = require('./mock.provider');
const popinProvider = require('./popin.provider');

function getProvider() {
  if (env.VIDEO_PROVIDER === 'mock') return mockProvider;
  return popinProvider;
}

module.exports = { getProvider };

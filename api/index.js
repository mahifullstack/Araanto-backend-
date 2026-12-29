const mongoose = require('mongoose');

let cachedApp = null;
let cachedConnectDB = null;
let dbPromise = null;

function loadApp() {
  if (!cachedApp || !cachedConnectDB) {
    cachedConnectDB = require('../config/db');
    cachedApp = require('../server');
  }
  return { app: cachedApp, connectDB: cachedConnectDB };
}

async function ensureDbConnected(connectDB) {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!dbPromise) {
    dbPromise = connectDB().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

module.exports = async (req, res) => {
  try {
    const { app, connectDB } = loadApp();
    await ensureDbConnected(connectDB);
    return app(req, res);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Vercel handler failed:', err.stack || err.message);
    return res.status(500).json({
      success: false,
      message: err.message || 'Server initialization failed',
      error: {
        code: 'INTERNAL_ERROR',
        name: err.name || 'Error',
      },
    });
  }
};

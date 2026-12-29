const mongoose = require('mongoose');
const connectDB = require('../config/db');
const app = require('../server');

let dbPromise = null;

async function ensureDbConnected() {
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
    await ensureDbConnected();
    return app(req, res);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Vercel handler failed:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Database connection failed. Verify MONGO_URI and Atlas Network Access (0.0.0.0/0).',
      error: { code: 'INTERNAL_ERROR' },
    });
  }
};

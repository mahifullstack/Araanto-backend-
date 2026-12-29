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
  await ensureDbConnected();
  return app(req, res);
};

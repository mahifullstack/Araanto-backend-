const fs = require('fs/promises');
const path = require('path');
const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');

const PUBLIC_ROOT = path.resolve(__dirname, '..', '..', 'public');

function resolveSafePath(relativePath) {
  const normalized = String(relativePath || '').replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_ROOT, normalized);
  if (!fullPath.startsWith(PUBLIC_ROOT + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return fullPath;
}

async function save(relativePath, buffer) {
  if (process.env.VERCEL && !env.BLOB_READ_WRITE_TOKEN) {
    throw new AppError(
      'File storage not configured: BLOB_READ_WRITE_TOKEN is missing on Vercel. Connect Blob Storage and redeploy.',
      503,
      ERROR_CODES.INTERNAL_ERROR
    );
  }
  const fullPath = resolveSafePath(relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return relativePath.replace(/\\/g, '/');
}

async function remove(relativePath) {
  if (!relativePath) return;
  try {
    const fullPath = resolveSafePath(relativePath);
    await fs.unlink(fullPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

function getUrl(relativePath) {
  if (!relativePath) return null;
  const baseUrl = env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const cleanPath = String(relativePath).replace(/^\/+/, '').replace(/\\/g, '/');
  return `${baseUrl}/${cleanPath}`;
}

module.exports = {
  save,
  remove,
  getUrl,
  PUBLIC_ROOT,
};

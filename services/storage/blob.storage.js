const { put, del, get } = require('@vercel/blob');
const path = require('path');
const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');

const PUBLIC_ROOT = path.resolve(__dirname, '..', '..', 'public');

function isBlobUrl(value) {
  return typeof value === 'string' && value.includes('.blob.vercel-storage.com');
}

function normalizePathname(relativePath) {
  return String(relativePath || '').replace(/^\/+/, '').replace(/\\/g, '/');
}

async function save(relativePath, buffer, options = {}) {
  const pathname = normalizePathname(relativePath);
  const access = options.access || env.BLOB_ACCESS || 'private';
  const putOptions = {
    access,
    addRandomSuffix: false,
    allowOverwrite: true,
    token: env.BLOB_READ_WRITE_TOKEN,
  };
  if (options.contentType) {
    putOptions.contentType = options.contentType;
  }
  const result = await put(pathname, buffer, putOptions);
  return result.url;
  try {
    const result = await put(pathname, buffer, putOptions);
    return result.url;
  } catch (err) {
    throw new AppError(
      `Vercel Blob upload failed: ${err.message || 'Unknown error'}`,
      502,
      ERROR_CODES.INTERNAL_ERROR
    );
  }
}

async function remove(urlOrPath) {
  if (!urlOrPath) return;
  try {
    await del(urlOrPath, { token: env.BLOB_READ_WRITE_TOKEN });
  } catch (_err) {
    // Ignore missing blob errors on cleanup
  }
}

async function getStream(urlOrPath, options = {}) {
  const access = options.access || env.BLOB_ACCESS || 'private';
  return get(urlOrPath, {
    access,
    token: env.BLOB_READ_WRITE_TOKEN,
  });
}

function getUrl(relativeOrUrl) {
  if (!relativeOrUrl) return null;
  if (isBlobUrl(relativeOrUrl)) {
    return relativeOrUrl;
  }
  const baseUrl = env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const cleanPath = normalizePathname(relativeOrUrl);
  return `${baseUrl}/${cleanPath}`;
}

module.exports = {
  save,
  remove,
  getUrl,
  getStream,
  isBlobUrl,
  PUBLIC_ROOT,
};

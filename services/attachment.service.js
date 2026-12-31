const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const FileType = require('file-type');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Complaint, ATTACHMENT_KINDS } = require('../models/Complaint');
const storage = require('./storage');

const PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'complaints');

const ALLOWED_MIMES = Object.freeze({
  [ATTACHMENT_KINDS.PHOTO]: new Set(['image/jpeg', 'image/png', 'image/webp']),
  [ATTACHMENT_KINDS.AUDIO]: new Set([
    'audio/mpeg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/ogg',
    'audio/webm',
    'video/webm',
    'video/mp4',
  ]),
  [ATTACHMENT_KINDS.VIDEO]: new Set(['video/mp4', 'video/quicktime', 'video/webm']),
});

const MAX_MB_BY_KIND = Object.freeze({
  [ATTACHMENT_KINDS.PHOTO]: env.PHOTO_MAX_MB,
  [ATTACHMENT_KINDS.AUDIO]: env.AUDIO_MAX_MB,
  [ATTACHMENT_KINDS.VIDEO]: env.VIDEO_MAX_MB,
});

const MAX_COUNT_BY_KIND = Object.freeze({
  [ATTACHMENT_KINDS.PHOTO]: env.COMPLAINT_MAX_PHOTOS,
  [ATTACHMENT_KINDS.AUDIO]: env.COMPLAINT_MAX_AUDIOS,
  [ATTACHMENT_KINDS.VIDEO]: env.COMPLAINT_MAX_VIDEOS,
});

function resolvePrivatePath(storageKey) {
  const normalized = String(storageKey || '').replace(/^\/+/, '');
  const fullPath = path.resolve(PRIVATE_ROOT, normalized);
  if (!fullPath.startsWith(PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid media path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return fullPath;
}

async function removePrivateFiles(storageKeys = []) {
  await Promise.all(
    storageKeys.map(async (key) => {
      if (!key) return;
      try {
        if (storage.isBlobUrl && storage.isBlobUrl(key)) {
          await storage.remove(key);
        } else {
          await fsp.unlink(resolvePrivatePath(key));
        }
      } catch (err) {
        if (err.code !== 'ENOENT') {
          // Best-effort cleanup
        }
      }
    })
  );
}

function getKindFromFieldName(fieldName) {
  if (fieldName === 'photos') return ATTACHMENT_KINDS.PHOTO;
  if (fieldName === 'audios') return ATTACHMENT_KINDS.AUDIO;
  if (fieldName === 'videos') return ATTACHMENT_KINDS.VIDEO;
  return null;
}

function validateAttachmentLimits(existingAttachments = [], filesByField = {}) {
  const counts = {
    [ATTACHMENT_KINDS.PHOTO]: 0,
    [ATTACHMENT_KINDS.AUDIO]: 0,
    [ATTACHMENT_KINDS.VIDEO]: 0,
  };

  for (const att of existingAttachments) {
    if (counts[att.kind] !== undefined) counts[att.kind] += 1;
  }

  for (const [field, kind] of [
    ['photos', ATTACHMENT_KINDS.PHOTO],
    ['audios', ATTACHMENT_KINDS.AUDIO],
    ['videos', ATTACHMENT_KINDS.VIDEO],
  ]) {
    const incoming = Array.isArray(filesByField[field]) ? filesByField[field] : [];
    if (counts[kind] + incoming.length > MAX_COUNT_BY_KIND[kind]) {
      throw new AppError(
        `Maximum ${MAX_COUNT_BY_KIND[kind]} ${kind.toLowerCase()} attachments allowed`,
        409,
        ERROR_CODES.ATTACHMENT_LIMIT_REACHED
      );
    }

    const maxBytes = MAX_MB_BY_KIND[kind] * 1024 * 1024;
    for (const file of incoming) {
      if (file.size > maxBytes) {
        throw new AppError(
          `${kind} exceeds maximum size of ${MAX_MB_BY_KIND[kind]}MB`,
          413,
          ERROR_CODES.FILE_TOO_LARGE
        );
      }
    }
  }
}

async function processAndSaveComplaintFiles({ complaintId, actorId, filesByField = {} }) {
  const savedKeys = [];
  const attachments = [];

  try {
    for (const field of ['photos', 'audios', 'videos']) {
      const files = Array.isArray(filesByField[field]) ? filesByField[field] : [];
      const kind = getKindFromFieldName(field);

      for (const file of files) {
        // eslint-disable-next-line no-await-in-loop
        const detected = await FileType.fromFile(file.path);
        if (!detected || !ALLOWED_MIMES[kind].has(detected.mime)) {
          throw new AppError(
            `Unsupported ${kind.toLowerCase()} file type`,
            415,
            ERROR_CODES.UNSUPPORTED_FILE_TYPE
          );
        }

        const fileUuid = crypto.randomUUID();

        if (kind === ATTACHMENT_KINDS.PHOTO) {
          let processed;
          let photoExt = 'webp';
          let photoMime = 'image/webp';
          try {
            // eslint-disable-next-line no-await-in-loop
            processed = await sharp(file.path, { limitInputPixels: 40_000_000 })
              .rotate()
              .resize({ width: 1600, withoutEnlargement: true })
              .webp({ quality: 82 })
              .toBuffer();
          } catch (_sharpErr) {
            // Fallback to original validated image buffer if sharp binary is unavailable
            // eslint-disable-next-line no-await-in-loop
            processed = await fsp.readFile(file.path);
            photoExt = detected.ext || 'jpg';
            photoMime = detected.mime || 'image/jpeg';
          }
          const storageKey = `${complaintId}/${fileUuid}.${photoExt}`;

          let savedKey = storageKey;
          if (storage.isBlobEnabled && storage.isBlobEnabled()) {
            // eslint-disable-next-line no-await-in-loop
            savedKey = await storage.save(`private/complaints/${storageKey}`, processed, {
              contentType: photoMime,
            });
          } else {
            const destPath = resolvePrivatePath(storageKey);
            // eslint-disable-next-line no-await-in-loop
            await fsp.mkdir(path.dirname(destPath), { recursive: true });
            // eslint-disable-next-line no-await-in-loop
            await fsp.writeFile(destPath, processed);
          }
          savedKeys.push(savedKey);

          attachments.push({
            kind,
            storageKey: savedKey,
            mimeType: photoMime,
            sizeBytes: processed.length,
            originalName: String(file.originalname || '').slice(0, 255),
            uploadedBy: actorId,
            uploadedAt: new Date(),
          });
        } else {
          const ext = detected.ext || (kind === ATTACHMENT_KINDS.AUDIO ? 'mp3' : 'mp4');
          const storageKey = `${complaintId}/${fileUuid}.${ext}`;
          const normalizedMime =
            kind === ATTACHMENT_KINDS.AUDIO && detected.mime === 'video/webm'
              ? 'audio/webm'
              : kind === ATTACHMENT_KINDS.AUDIO && detected.mime === 'video/mp4'
                ? 'audio/mp4'
                : detected.mime;

          let savedKey = storageKey;
          if (storage.isBlobEnabled && storage.isBlobEnabled()) {
            // eslint-disable-next-line no-await-in-loop
            const fileBuffer = await fsp.readFile(file.path);
            // eslint-disable-next-line no-await-in-loop
            savedKey = await storage.save(`private/complaints/${storageKey}`, fileBuffer, {
              contentType: normalizedMime,
            });
          } else {
            const destPath = resolvePrivatePath(storageKey);
            // eslint-disable-next-line no-await-in-loop
            await fsp.mkdir(path.dirname(destPath), { recursive: true });
            // eslint-disable-next-line no-await-in-loop
            await fsp.copyFile(file.path, destPath);
          }
          savedKeys.push(savedKey);

          attachments.push({
            kind,
            storageKey: savedKey,
            mimeType: normalizedMime,
            sizeBytes: file.size,
            originalName: String(file.originalname || '').slice(0, 255),
            uploadedBy: actorId,
            uploadedAt: new Date(),
          });
        }
      }
    }

    return { attachments, savedKeys };
  } catch (err) {
    await removePrivateFiles(savedKeys);
    throw err;
  }
}

function signMediaPayload({ complaintId, attachmentId, exp }) {
  return crypto
    .createHmac('sha256', env.MEDIA_URL_SECRET)
    .update(`${complaintId}:${attachmentId}:${exp}`)
    .digest('hex');
}

function createSignedMediaUrl({ complaintId, attachmentId }) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const sig = signMediaPayload({ complaintId, attachmentId, exp });
  const baseUrl = env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/api/v1/attachments/stream/${complaintId}/${attachmentId}?exp=${exp}&sig=${sig}`;
  return { url, expiresAt: new Date(exp * 1000).toISOString() };
}

function verifySignedMediaToken({ complaintId, attachmentId, exp, sig }) {
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || !sig || typeof sig !== 'string') {
    throw new AppError('Invalid media link', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  if (Math.floor(Date.now() / 1000) > expNum) {
    throw new AppError('Media link has expired', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const expected = signMediaPayload({ complaintId, attachmentId, exp: expNum });
  const bufA = Buffer.from(expected, 'hex');
  const bufB = Buffer.from(sig, 'hex');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    throw new AppError('Invalid media link signature', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

function canAccessComplaintMedia(actor, complaint) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  if (
    Array.isArray(actor.permissions) &&
    (actor.permissions.includes(PERMISSIONS.COMPLAINT_VIEW) ||
      actor.permissions.includes(PERMISSIONS.COMPLAINT_MANAGE))
  ) {
    return true;
  }
  if (actor.role === ROLES.CUSTOMER && complaint.customerId.toString() === actor.id) {
    return true;
  }
  if (actor.role === ROLES.ENGINEER) {
    const engineers = complaint.assignment?.engineers || [];
    return engineers.some((e) => e.engineerId && e.engineerId.toString() === actor.id);
  }
  return false;
}

async function getSignedAttachmentUrl({ actor, complaintId, attachmentId }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !canAccessComplaintMedia(actor, complaint)) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const attachment = complaint.attachments.id(attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return createSignedMediaUrl({ complaintId: complaint.id, attachmentId: attachment.id });
}

async function streamSignedAttachment({ complaintId, attachmentId, exp, sig, rangeHeader, res }) {
  verifySignedMediaToken({ complaintId, attachmentId, exp, sig });

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Attachment not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const attachment = complaint.attachments.id(attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404, ERROR_CODES.NOT_FOUND);
  }

  res.setHeader('Content-Type', attachment.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (storage.isBlobUrl && storage.isBlobUrl(attachment.storageKey)) {
    const blobResult = await storage.getStream(attachment.storageKey);
    if (!blobResult || !blobResult.stream) {
      throw new AppError('Attachment file not found', 404, ERROR_CODES.NOT_FOUND);
    }
    res.status(200);
    const { Readable } = require('stream');
    Readable.fromWeb(blobResult.stream).pipe(res);
    return;
  }

  const fullPath = resolvePrivatePath(attachment.storageKey);
  const stat = await fsp.stat(fullPath).catch(() => null);
  if (!stat) {
    throw new AppError('Attachment file not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const fileSize = stat.size;
  res.setHeader('Accept-Ranges', 'bytes');

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (!match) {
      res.status(416).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    if (start >= fileSize || start > end) {
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.status(416).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', fileSize);
  fs.createReadStream(fullPath).pipe(res);
}

module.exports = {
  PRIVATE_ROOT,
  resolvePrivatePath,
  removePrivateFiles,
  validateAttachmentLimits,
  processAndSaveComplaintFiles,
  createSignedMediaUrl,
  verifySignedMediaToken,
  getSignedAttachmentUrl,
  streamSignedAttachment,
};

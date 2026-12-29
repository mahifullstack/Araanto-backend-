const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const FileType = require('file-type');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateDocumentNo } = require('../utils/sequence');
const { escapeRegex, hasHtmlTags } = require('../utils/text');
const { getIstDayBounds } = require('../utils/dates');
const User = require('../models/User');
const { Complaint } = require('../models/Complaint');
const Sale = require('../models/Sale');
const { Challan } = require('../models/Challan');
const { Asset } = require('../models/Asset');
const { Document, DOCUMENT_CATEGORIES, DOCUMENT_STATUS } = require('../models/Document');

const DOCUMENT_PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'documents');

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const INLINE_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const ACCOUNTANT_ALLOWED_CATEGORIES = new Set(['BILL', 'CHALLAN']);

function cleanOriginalName(name = 'document') {
  return path.basename(String(name)).replace(/[\r\n"\\<>]/g, '_').slice(0, 200) || 'document';
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function buildSignedDocumentUrl(docId, version = 'current', forCustomer = false) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const aud = forCustomer ? 'customer' : 'staff';
  const payload = `doc:${docId}:${version}:${aud}:${exp}`;
  const sig = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  return {
    url: `${env.PUBLIC_BASE_URL}/api/v1/documents/stream/${docId}?version=${encodeURIComponent(version)}&aud=${aud}&exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyDocumentSignature(docId, version, aud, exp, sig) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError('Signed URL expired or invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const payload = `doc:${docId}:${version}:${aud}:${expNum}`;
  const expected = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Signed URL signature invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

async function detectAndValidateFile(file) {
  const detected = await FileType.fromBuffer(file.buffer);
  if (!detected || !ALLOWED_DOC_MIMES.has(detected.mime)) {
    throw new AppError(
      'Unsupported file type. Allowed: PDF, JPEG, PNG, WEBP, DOCX, XLSX',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }
  // Explicitly reject macro-enabled extensions even if container matches OOXML
  const extLower = path.extname(file.originalname || '').toLowerCase();
  if (['.docm', '.xlsm', '.exe', '.html', '.htm', '.svg', '.zip'].includes(extLower)) {
    throw new AppError('Macro/executable/HTML/SVG/ZIP files are not allowed', 415, ERROR_CODES.UNSUPPORTED_FILE_TYPE);
  }
  return detected;
}

async function validateLinks(links, customerId) {
  if (!links) return {};
  const custStr = customerId.toString();
  const checked = {};
  if (links.complaintId) {
    const c = await Complaint.findById(links.complaintId).select('customerId').lean();
    if (!c) throw new AppError('Linked complaint not found', 404, ERROR_CODES.NOT_FOUND);
    if (c.customerId.toString() !== custStr) throw new AppError('Complaint belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    checked.complaintId = c._id;
  }
  if (links.saleId) {
    const s = await Sale.findById(links.saleId).select('customerId').lean();
    if (!s) throw new AppError('Linked sale not found', 404, ERROR_CODES.NOT_FOUND);
    if (s.customerId.toString() !== custStr) throw new AppError('Sale belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    checked.saleId = s._id;
  }
  if (links.challanId) {
    const ch = await Challan.findById(links.challanId).select('customerId').lean();
    if (!ch) throw new AppError('Linked challan not found', 404, ERROR_CODES.NOT_FOUND);
    if (ch.customerId.toString() !== custStr) throw new AppError('Challan belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    checked.challanId = ch._id;
  }
  if (links.assetId) {
    const a = await Asset.findById(links.assetId).select('customerId').lean();
    if (!a) throw new AppError('Linked asset not found', 404, ERROR_CODES.NOT_FOUND);
    if (a.customerId.toString() !== custStr) throw new AppError('Asset belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    checked.assetId = a._id;
  }
  return checked;
}

function formatCustomerDocument(doc) {
  return {
    id: doc._id ? doc._id.toString() : doc.id,
    documentNo: doc.documentNo,
    category: doc.category,
    title: doc.title,
    description: doc.description || '',
    referenceNo: doc.referenceNo || '',
    documentDate: doc.documentDate || null,
    file: doc.file
      ? {
          mimeType: doc.file.mimeType,
          sizeBytes: doc.file.sizeBytes,
          originalName: doc.file.originalName,
          uploadedAt: doc.file.uploadedAt,
        }
      : null,
  };
}

function assertAccountantCategory(actor, category) {
  if (actor.role === ROLES.ACCOUNTANT && !ACCOUNTANT_ALLOWED_CATEGORIES.has(category)) {
    throw new AppError('Accountant may only access BILL and CHALLAN documents', 403, ERROR_CODES.FORBIDDEN);
  }
}

async function createDocuments({ actor, body, files }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new AppError('At least one file is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const customerId = String(body.customerId || '').trim();
  const category = String(body.category || '').trim();
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const referenceNo = String(body.referenceNo || '').trim();
  const visibleToCustomer = body.visibleToCustomer === true || body.visibleToCustomer === 'true';
  const allowDuplicate = body.allowDuplicate === true || body.allowDuplicate === 'true';

  if (!customerId || !DOCUMENT_CATEGORIES.includes(category) || title.length < 2) {
    throw new AppError('customerId, valid category, and title (min 2 chars) are required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (hasHtmlTags(title) || hasHtmlTags(description) || hasHtmlTags(referenceNo)) {
    throw new AppError('HTML tags are not allowed', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  assertAccountantCategory(actor, category);

  const customer = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER }).lean();
  if (!customer) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);

  let parsedLinks = {};
  if (body.links) {
    try {
      parsedLinks = typeof body.links === 'string' ? JSON.parse(body.links) : body.links;
    } catch (_err) {
      throw new AppError('links must be valid JSON', 400, ERROR_CODES.INVALID_JSON);
    }
  }
  const links = await validateLinks(parsedLinks, customerId);

  let documentDate = null;
  if (body.documentDate) {
    documentDate = new Date(body.documentDate);
    if (Number.isNaN(documentDate.getTime()) || documentDate > getIstDayBounds(new Date()).endOfDay) {
      throw new AppError('Invalid or future documentDate', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  // Validate all files & hashes BEFORE saving anything
  const prepared = [];
  for (const file of files) {
    const detected = await detectAndValidateFile(file);
    const sha256 = sha256Hex(file.buffer);
    if (!allowDuplicate) {
      const dup = await Document.exists({ customerId, 'file.sha256': sha256 });
      if (dup) {
        throw new AppError('This file has already been uploaded for this customer', 409, ERROR_CODES.DUPLICATE_RESOURCE);
      }
    }
    prepared.push({
      buffer: file.buffer,
      mimeType: detected.mime,
      ext: detected.ext,
      sizeBytes: file.buffer.length,
      originalName: cleanOriginalName(file.originalname),
      sha256,
    });
  }

  await fsp.mkdir(DOCUMENT_PRIVATE_ROOT, { recursive: true });
  const savedKeys = [];
  const createdDocs = [];

  try {
    for (const p of prepared) {
      const storageKey = `${crypto.randomUUID()}.${p.ext}`;
      await fsp.writeFile(path.join(DOCUMENT_PRIVATE_ROOT, storageKey), p.buffer);
      savedKeys.push(storageKey);

      const now = new Date();
      const documentNo = await generateDocumentNo();
      const doc = await Document.create({
        documentNo,
        customerId,
        category,
        title,
        description,
        referenceNo,
        documentDate,
        links,
        file: {
          storageKey,
          mimeType: p.mimeType,
          sizeBytes: p.sizeBytes,
          originalName: p.originalName,
          sha256: p.sha256,
          uploadedBy: actor.id,
          uploadedAt: now,
        },
        visibleToCustomer,
        releasedAt: visibleToCustomer ? now : null,
        releasedBy: visibleToCustomer ? actor.id : null,
        status: DOCUMENT_STATUS.ACTIVE,
        history: [{ action: 'UPLOADED', by: actor.id, at: now, note: visibleToCustomer ? 'Visible to customer' : 'Hidden' }],
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      createdDocs.push(doc);
    }
  } catch (err) {
    // Cleanup all files & records created in this failed request
    await Promise.all(
      savedKeys.map((k) => fsp.unlink(path.join(DOCUMENT_PRIVATE_ROOT, k)).catch(() => {}))
    );
    if (createdDocs.length > 0) {
      await Document.deleteMany({ _id: { $in: createdDocs.map((d) => d._id) } });
    }
    throw err;
  }

  return createdDocs;
}

async function listStaffDocuments({ actor, query }) {
  const filter = {};
  if (actor.role === ROLES.ACCOUNTANT) {
    filter.category = { $in: Array.from(ACCOUNTANT_ALLOWED_CATEGORIES) };
  }
  if (query.customerId) filter.customerId = query.customerId;
  if (query.category) {
    assertAccountantCategory(actor, query.category);
    filter.category = query.category;
  }
  if (query.status) filter.status = query.status;
  if (query.visible !== undefined) filter.visibleToCustomer = query.visible === 'true';
  if (query.from || query.to) {
    filter.documentDate = {};
    if (query.from) filter.documentDate.$gte = getIstDayBounds(new Date(`${query.from}T12:00:00+05:30`)).startOfDay;
    if (query.to) filter.documentDate.$lte = getIstDayBounds(new Date(`${query.to}T12:00:00+05:30`)).endOfDay;
  }
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    const custs = await User.find({ role: ROLES.CUSTOMER, $or: [{ name: re }, { mobile: re }] }).select('_id').lean();
    filter.$or = [
      { documentNo: re },
      { title: re },
      { referenceNo: re },
      ...(custs.length ? [{ customerId: { $in: custs.map((u) => u._id) } }] : []),
    ];
  }

  const sort = query.sort === '-documentDate' ? { documentDate: -1, createdAt: -1 } : { createdAt: -1 };
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    Document.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    Document.countDocuments(filter),
  ]);
  return {
    documents: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getStaffDocumentById({ actor, id }) {
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  return doc;
}

async function updateDocument({ actor, id, payload }) {
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  if (doc.status === DOCUMENT_STATUS.ARCHIVED) {
    throw new AppError('Archived document cannot be edited', 409, ERROR_CODES.DOCUMENT_ARCHIVED);
  }
  if (payload.category) assertAccountantCategory(actor, payload.category);
  Object.assign(doc, payload, { updatedBy: actor.id });
  doc.history.push({ action: 'UPDATED', by: actor.id, at: new Date(), note: 'Details updated' });
  await doc.save();
  return doc;
}

async function setVisibility({ actor, id, visibleToCustomer }) {
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  if (doc.status === DOCUMENT_STATUS.ARCHIVED) {
    throw new AppError('Archived document visibility cannot be changed', 409, ERROR_CODES.DOCUMENT_ARCHIVED);
  }

  const now = new Date();
  doc.visibleToCustomer = visibleToCustomer;
  if (visibleToCustomer && !doc.releasedAt) {
    doc.releasedAt = now;
    doc.releasedBy = actor.id;
  }
  doc.updatedBy = actor.id;
  doc.history.push({
    action: visibleToCustomer ? 'RELEASED' : 'HIDDEN',
    by: actor.id,
    at: now,
    note: '',
  });
  await doc.save();
  return doc;
}

async function replaceFile({ actor, id, file, reason }) {
  if (!reason || reason.trim().length < 3) {
    throw new AppError('A reason (min 3 chars) is required to replace a file', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  if (doc.status === DOCUMENT_STATUS.ARCHIVED) {
    throw new AppError('Archived document cannot be replaced', 409, ERROR_CODES.DOCUMENT_ARCHIVED);
  }

  const detected = await detectAndValidateFile(file);
  const storageKey = `${crypto.randomUUID()}.${detected.ext}`;
  await fsp.mkdir(DOCUMENT_PRIVATE_ROOT, { recursive: true });
  await fsp.writeFile(path.join(DOCUMENT_PRIVATE_ROOT, storageKey), file.buffer);

  const now = new Date();
  doc.previousFiles.push({
    storageKey: doc.file.storageKey,
    mimeType: doc.file.mimeType,
    sizeBytes: doc.file.sizeBytes,
    originalName: doc.file.originalName,
    sha256: doc.file.sha256,
    uploadedBy: doc.file.uploadedBy,
    uploadedAt: doc.file.uploadedAt,
    replacedAt: now,
    replacedBy: actor.id,
    reason,
  });

  doc.file = {
    storageKey,
    mimeType: detected.mime,
    sizeBytes: file.buffer.length,
    originalName: cleanOriginalName(file.originalname),
    sha256: sha256Hex(file.buffer),
    uploadedBy: actor.id,
    uploadedAt: now,
  };
  doc.updatedBy = actor.id;
  doc.history.push({ action: 'FILE_REPLACED', by: actor.id, at: now, note: reason });
  await doc.save();
  return doc;
}

async function archiveDocument({ actor, id, reason }) {
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  if (doc.status === DOCUMENT_STATUS.ARCHIVED) {
    throw new AppError('Document is already archived', 409, ERROR_CODES.DOCUMENT_ARCHIVED);
  }
  const now = new Date();
  doc.status = DOCUMENT_STATUS.ARCHIVED;
  doc.archivedAt = now;
  doc.archivedBy = actor.id;
  doc.archiveReason = reason;
  doc.updatedBy = actor.id;
  doc.history.push({ action: 'ARCHIVED', by: actor.id, at: now, note: reason });
  await doc.save();
  return doc;
}

async function restoreDocument({ actor, id }) {
  const doc = await Document.findById(id);
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  doc.status = DOCUMENT_STATUS.ACTIVE;
  doc.archivedAt = null;
  doc.archivedBy = null;
  doc.archiveReason = '';
  doc.updatedBy = actor.id;
  doc.history.push({ action: 'RESTORED', by: actor.id, at: new Date(), note: '' });
  await doc.save();
  return doc;
}

async function getStaffSignedUrl({ actor, id, version = 'current' }) {
  const doc = await Document.findById(id).lean();
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  assertAccountantCategory(actor, doc.category);
  return buildSignedDocumentUrl(id, version, false);
}

async function getCustomerSignedUrl({ customerId, id }) {
  const doc = await Document.findOne({
    _id: id,
    customerId,
    status: DOCUMENT_STATUS.ACTIVE,
    visibleToCustomer: true,
  });
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);

  if (!doc.firstViewedByCustomerAt) {
    doc.firstViewedByCustomerAt = new Date();
    await doc.save();
  }
  return buildSignedDocumentUrl(id, 'current', true);
}

async function streamDocument({ id, version = 'current', aud = 'staff', exp, sig }) {
  verifyDocumentSignature(id, version, aud, exp, sig);
  const doc = await Document.findById(id).lean();
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);

  // Re-check visibility & status at stream time so hiding/archiving revokes issued links immediately
  if (aud === 'customer') {
    if (doc.status !== DOCUMENT_STATUS.ACTIVE || !doc.visibleToCustomer || version !== 'current') {
      throw new AppError('Document access revoked', 403, ERROR_CODES.MEDIA_LINK_INVALID);
    }
  }

  let fileObj = doc.file;
  if (version !== 'current') {
    const idx = Number(version) - 1;
    fileObj = doc.previousFiles?.[idx];
  }
  if (!fileObj) throw new AppError('File version not found', 404, ERROR_CODES.NOT_FOUND);

  const fullPath = path.resolve(DOCUMENT_PRIVATE_ROOT, fileObj.storageKey);
  if (!fullPath.startsWith(DOCUMENT_PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid file path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return {
    fullPath,
    mimeType: fileObj.mimeType,
    sizeBytes: fileObj.sizeBytes,
    originalName: fileObj.originalName,
    inline: INLINE_MIMES.has(fileObj.mimeType),
  };
}

async function listMyDocuments({ customerId, query = {} }) {
  const filter = {
    customerId,
    status: DOCUMENT_STATUS.ACTIVE,
    visibleToCustomer: true,
  };
  if (query.category) filter.category = query.category;
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ documentNo: re }, { title: re }, { referenceNo: re }];
  }
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    Document.find(filter).sort({ documentDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Document.countDocuments(filter),
  ]);
  return {
    documents: docs.map(formatCustomerDocument),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getMyDocumentById({ customerId, id }) {
  const doc = await Document.findOne({
    _id: id,
    customerId,
    status: DOCUMENT_STATUS.ACTIVE,
    visibleToCustomer: true,
  });
  if (!doc) throw new AppError('Document not found', 404, ERROR_CODES.NOT_FOUND);
  if (!doc.firstViewedByCustomerAt) {
    doc.firstViewedByCustomerAt = new Date();
    await doc.save();
  }
  return formatCustomerDocument(doc);
}

module.exports = {
  createDocuments,
  listStaffDocuments,
  getStaffDocumentById,
  updateDocument,
  setVisibility,
  replaceFile,
  archiveDocument,
  restoreDocument,
  getStaffSignedUrl,
  getCustomerSignedUrl,
  streamDocument,
  listMyDocuments,
  getMyDocumentById,
};

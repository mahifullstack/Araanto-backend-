const mongoose = require('mongoose');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateComplaintNo } = require('../utils/sequence');
const { getIstDayBounds } = require('../utils/money');
const { escapeRegex, hasHtmlTags } = require('../utils/text');
const {
  Complaint,
  COMPLAINT_STATUS,
  COMPLAINT_PRIORITY,
  PRIORITY_RANK,
  LOCATION_TYPES,
} = require('../models/Complaint');
const User = require('../models/User');
const { CustomerLocation } = require('../models/CustomerLocation');
const { buildMapUrl } = require('../utils/geo');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');
const { locationInputSchema } = require('../utils/validations/complaint.validation');
const attachmentService = require('./attachment.service');
const complaintStatusService = require('./complaintStatus.service');
const locationService = require('./location.service');
const { computeTimeInfo } = require('./ticketTime.service');
const { evaluateClosurePolicy } = require('./closurePolicy.service');
const assetTicketService = require('./assetTicket.service');

function formatCustomerComplaint(doc, activities = undefined) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const loc = json.location
    ? {
        ...json.location,
        mapUrl: buildMapUrl(json.location.latitude, json.location.longitude),
      }
    : null;
  const result = {
    id: json.id || json._id?.toString(),
    complaintNo: json.complaintNo,
    title: json.title || '',
    description: json.description || '',
    location: loc,
    attachments: (json.attachments || []).map((att) => ({
      id: att.id || att._id?.toString(),
      kind: att.kind,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      originalName: att.originalName || '',
      uploadedAt: att.uploadedAt,
    })),
    status: json.status,
    cancelledAt: json.cancelledAt || null,
    cancelReason: json.cancelReason || null,
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
    timeInfo: computeTimeInfo(json),
  };

  if (activities !== undefined) {
    result.activities = activities.map((a) => ({
      id: a._id.toString(),
      event: a.event,
      fromStatus: a.fromStatus,
      toStatus: a.toStatus,
      note: a.note,
      createdAt: a.createdAt,
    }));
  }

  return result;
}

function formatStaffComplaint(doc, extra = {}) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    ...json,
    id: json.id || json._id?.toString(),
    timeInfo: computeTimeInfo(json),
    ...extra,
  };
}

function parseLocationPayload(rawLocation) {
  let obj = rawLocation;
  if (typeof rawLocation === 'string') {
    try {
      obj = JSON.parse(rawLocation);
    } catch (_err) {
      throw new AppError('location must be valid JSON', 400, ERROR_CODES.INVALID_JSON);
    }
  }
  const parsed = locationInputSchema.safeParse(obj);
  if (!parsed.success) {
    throw new AppError(
      'Invalid location',
      422,
      ERROR_CODES.VALIDATION_ERROR,
      parsed.error.issues.map((i) => ({ field: `location.${i.path.join('.')}`, message: i.message }))
    );
  }
  return parsed.data;
}

async function resolveLocationSnapshot(customerId, locationInput) {
  if (locationInput.type === LOCATION_TYPES.PREVIOUS) {
    if (locationInput.savedLocationId) {
      const saved = await CustomerLocation.findOne({
        _id: locationInput.savedLocationId,
        customerId,
        isActive: true,
      });
      if (!saved) {
        throw new AppError('Saved location not found', 404, ERROR_CODES.NOT_FOUND);
      }

      saved.lastUsedAt = new Date();
      await saved.save();

      const coords = saved.geo?.coordinates;
      return {
        snapshot: {
          type: LOCATION_TYPES.PREVIOUS,
          latitude: Array.isArray(coords) ? coords[1] : null,
          longitude: Array.isArray(coords) ? coords[0] : null,
          accuracy: saved.accuracy ?? null,
          addressText: saved.addressText || '',
          landmark: saved.landmark || '',
          city: saved.city || '',
          pincode: saved.pincode || '',
          savedLocationId: saved._id,
        },
        locationSaved: true,
      };
    }

    const prev = await Complaint.findOne({
      _id: locationInput.previousComplaintId,
      customerId,
    }).select('location');

    if (!prev) {
      throw new AppError('Previous complaint not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return {
      snapshot: {
        type: LOCATION_TYPES.PREVIOUS,
        latitude: prev.location.latitude ?? null,
        longitude: prev.location.longitude ?? null,
        accuracy: prev.location.accuracy ?? null,
        addressText: prev.location.addressText || '',
        landmark: prev.location.landmark || '',
        city: prev.location.city || '',
        pincode: prev.location.pincode || '',
        savedLocationId: prev.location.savedLocationId || null,
      },
      locationSaved: false,
    };
  }

  let savedLocationId = null;
  let locationSaved = false;

  if (locationInput.saveLocation === true) {
    const saveRes = await locationService.createSavedLocation({
      customerId,
      actorId: customerId,
      payload: {
        label: locationInput.label || '',
        addressText: locationInput.addressText,
        landmark: locationInput.landmark,
        city: locationInput.city,
        pincode: locationInput.pincode,
        latitude: locationInput.latitude,
        longitude: locationInput.longitude,
        accuracy: locationInput.accuracy,
        source: locationInput.type,
      },
      ignoreLimitError: true,
    });
    if (saveRes.saved && saveRes.location) {
      savedLocationId = saveRes.location.id;
      locationSaved = true;
    }
  }

  return {
    snapshot: {
      type: locationInput.type,
      latitude: locationInput.latitude ?? null,
      longitude: locationInput.longitude ?? null,
      accuracy: locationInput.accuracy ?? null,
      addressText: locationInput.addressText || '',
      landmark: locationInput.landmark || '',
      city: locationInput.city || '',
      pincode: locationInput.pincode || '',
      savedLocationId,
    },
    locationSaved,
  };
}

async function createMyComplaint({ actor, body, filesByField, idempotencyKey }) {
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;

  if (normalizedKey) {
    const existing = await Complaint.findOne({
      customerId: actor.id,
      idempotencyKey: normalizedKey,
    });
    if (existing) {
      return formatCustomerComplaint(existing);
    }
  }

  // Enforce IST daily limit per customer
  const { startOfDay, endOfDay } = getIstDayBounds(new Date());
  const todayCount = await Complaint.countDocuments({
    customerId: actor.id,
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  });
  if (todayCount >= env.COMPLAINT_MAX_PER_DAY) {
    throw new AppError(
      `Daily complaint limit (${env.COMPLAINT_MAX_PER_DAY}) reached`,
      429,
      ERROR_CODES.RATE_LIMITED
    );
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';

  if (hasHtmlTags(title) || hasHtmlTags(description)) {
    throw new AppError('HTML tags are not allowed', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (title.length > 150) {
    throw new AppError('Title must be at most 150 characters', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (description.length > 3000) {
    throw new AppError('Description must be at most 3000 characters', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const audioCount = Array.isArray(filesByField?.audios) ? filesByField.audios.length : 0;
  const videoCount = Array.isArray(filesByField?.videos) ? filesByField.videos.length : 0;

  if (description.length < 10 && audioCount === 0 && videoCount === 0) {
    throw new AppError(
      'Provide a description (at least 10 characters) or at least one audio/video attachment',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  attachmentService.validateAttachmentLimits([], filesByField);

  let assetId = null;
  let adminClosureRequired = false;
  let openTicketWarning = null;
  let validatedAsset = null;

  if (body.assetId) {
    if (!mongoose.Types.ObjectId.isValid(body.assetId)) {
      throw new AppError('Invalid assetId', 400, ERROR_CODES.INVALID_ID);
    }
    const check = await assetTicketService.validateAssetForTicket({
      assetId: body.assetId,
      customerId: actor.id,
    });
    validatedAsset = check.asset;
    assetId = check.asset._id;
    adminClosureRequired = true;
    openTicketWarning = check.openTicketWarning;
  }

  let location;
  let locationSaved = false;
  let saveLocationRequested = false;

  if (!body.location && validatedAsset?.site?.snapshot) {
    location = validatedAsset.site.snapshot;
  } else {
    const locationInput = parseLocationPayload(body.location);
    saveLocationRequested = locationInput.saveLocation === true;
    const resolved = await resolveLocationSnapshot(actor.id, locationInput);
    location = resolved.snapshot;
    locationSaved = resolved.locationSaved;
  }

  const complaintId = new mongoose.Types.ObjectId();
  const { attachments, savedKeys } = await attachmentService.processAndSaveComplaintFiles({
    complaintId: complaintId.toString(),
    actorId: actor.id,
    filesByField,
  });

  const complaintNo = await generateComplaintNo();
  let complaint;
  try {
    complaint = await Complaint.create({
      _id: complaintId,
      complaintNo,
      customerId: actor.id,
      title,
      description,
      location,
      attachments,
      assetId,
      adminClosureRequired,
      status: COMPLAINT_STATUS.NEW,
      priority: COMPLAINT_PRIORITY.NORMAL,
      priorityRank: PRIORITY_RANK[COMPLAINT_PRIORITY.NORMAL],
      idempotencyKey: normalizedKey,
    });
  } catch (err) {
    await attachmentService.removePrivateFiles(savedKeys);
    if (err.code === 11000 && normalizedKey) {
      const dup = await Complaint.findOne({ customerId: actor.id, idempotencyKey: normalizedKey });
      if (dup) return formatCustomerComplaint(dup);
    }
    throw err;
  }

  await ComplaintActivity.create({
    complaintId: complaint._id,
    event: COMPLAINT_ACTIVITY_EVENTS.CREATED,
    actorId: actor.id,
    toStatus: COMPLAINT_STATUS.NEW,
    note: 'Complaint raised by customer',
    visibleToCustomer: true,
  });

  const formatted = formatCustomerComplaint(complaint);
  if (saveLocationRequested) {
    formatted.locationSaved = locationSaved;
  }
  if (assetId) {
    formatted.assetId = assetId.toString();
    formatted.isAssetTicket = true;
    if (openTicketWarning) formatted.openTicketWarning = openTicketWarning;
  }
  return formatted;
}

async function listMyComplaints({ actor, query }) {
  const { status, page = 1, limit = 20 } = query;
  const filter = { customerId: actor.id };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Complaint.countDocuments(filter),
  ]);

  return {
    complaints: docs.map((d) => formatCustomerComplaint(d)),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getMyRecentLocations(customerId) {
  const saved = await locationService.listSavedLocations(customerId);
  const savedIds = new Set(saved.map((l) => l.id));

  const docs = await Complaint.find({ customerId })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('complaintNo location createdAt')
    .lean();

  const seen = new Set();
  const recent = [];

  for (const doc of docs) {
    if (doc.location?.savedLocationId && savedIds.has(doc.location.savedLocationId.toString())) {
      continue;
    }
    const key = `${doc.location.addressText || ''}|${doc.location.latitude ?? ''}|${doc.location.longitude ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push({
      previousComplaintId: doc._id.toString(),
      complaintNo: doc.complaintNo,
      ...doc.location,
      mapUrl: buildMapUrl(doc.location.latitude, doc.location.longitude),
      usedAt: doc.createdAt,
    });
  }

  return {
    saved,
    recent,
  };
}

async function getMyComplaintById({ actor, id }) {
  const complaint = await Complaint.findOne({ _id: id, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const activities = await ComplaintActivity.find({
    complaintId: complaint._id,
    visibleToCustomer: true,
  })
    .sort({ createdAt: 1 })
    .lean();

  const assignedIds = (complaint.assignment?.engineers || []).map((e) => e.engineerId);
  const assignedUsers = assignedIds.length
    ? await User.find({ _id: { $in: assignedIds } }).select('name').lean()
    : [];
  const nameMap = new Map(assignedUsers.map((u) => [u._id.toString(), u.name]));

  const formatted = formatCustomerComplaint(complaint, activities);
  formatted.assignedEngineers = (complaint.assignment?.engineers || []).map((e) => ({
    name: nameMap.get(e.engineerId.toString()) || '',
    isLead: Boolean(e.isLead),
  }));
  formatted.scheduledStart = complaint.assignment?.scheduledStart || null;
  const policy = evaluateClosurePolicy(complaint, actor);
  formatted.canClose = policy.canClose;
  formatted.closeBlockedReason = policy.closeBlockedReason;
  return formatted;
}

async function addMyAttachments({ actor, id, filesByField }) {
  const complaint = await Complaint.findOne({ _id: id, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (complaint.status !== COMPLAINT_STATUS.NEW) {
    throw new AppError(
      'Attachments can only be added while complaint status is NEW',
      409,
      ERROR_CODES.COMPLAINT_LOCKED
    );
  }

  const totalIncoming = Object.values(filesByField || {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  if (totalIncoming === 0) {
    throw new AppError('At least one attachment is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  attachmentService.validateAttachmentLimits(complaint.attachments, filesByField);
  const { attachments, savedKeys } = await attachmentService.processAndSaveComplaintFiles({
    complaintId: complaint.id,
    actorId: actor.id,
    filesByField,
  });

  try {
    const updated = await Complaint.findOneAndUpdate(
      { _id: complaint._id, status: COMPLAINT_STATUS.NEW },
      { $push: { attachments: { $each: attachments } } },
      { new: true }
    );
    if (!updated) {
      await attachmentService.removePrivateFiles(savedKeys);
      throw new AppError(
        'Complaint status changed concurrently and is now locked',
        409,
        ERROR_CODES.COMPLAINT_LOCKED
      );
    }

    await ComplaintActivity.create({
      complaintId: updated._id,
      event: COMPLAINT_ACTIVITY_EVENTS.ATTACHMENT_ADDED,
      actorId: actor.id,
      note: `Added ${attachments.length} attachment(s)`,
      visibleToCustomer: true,
    });

    return formatCustomerComplaint(updated);
  } catch (err) {
    await attachmentService.removePrivateFiles(savedKeys);
    throw err;
  }
}

async function updateMyLocation({ actor, id, locationPayload }) {
  const complaint = await Complaint.findOne({ _id: id, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (complaint.status !== COMPLAINT_STATUS.NEW) {
    throw new AppError(
      'Location can only be changed while complaint status is NEW',
      409,
      ERROR_CODES.COMPLAINT_LOCKED
    );
  }

  const { snapshot: location } = await resolveLocationSnapshot(actor.id, locationPayload);
  const updated = await Complaint.findOneAndUpdate(
    { _id: complaint._id, status: COMPLAINT_STATUS.NEW },
    { $set: { location } },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Complaint is no longer editable', 409, ERROR_CODES.COMPLAINT_LOCKED);
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.LOCATION_CHANGED,
    actorId: actor.id,
    note: 'Location updated by customer',
    visibleToCustomer: true,
  });

  return formatCustomerComplaint(updated);
}

async function cancelMyComplaint({ actor, id, reason = '' }) {
  const complaint = await Complaint.findOne({ _id: id, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updated = await complaintStatusService.transitionComplaintStatus({
    complaintId: complaint._id,
    fromStatus: complaint.status,
    toStatus: COMPLAINT_STATUS.CANCELLED,
    actorId: actor.id,
    note: reason || 'Cancelled by customer',
    visibleToCustomer: true,
    event: COMPLAINT_ACTIVITY_EVENTS.CANCELLED,
  });

  return formatCustomerComplaint(updated);
}

async function listStaffComplaints({ query }) {
  const { status, priority, customerId, search, from, to, page = 1, limit = 20, sort = 'queue' } =
    query;

  const match = {};
  if (status) match.status = status;
  if (priority) match.priority = priority;
  if (customerId) match.customerId = new mongoose.Types.ObjectId(customerId);
  if (from || to) {
    match.createdAt = {};
    if (from) match.createdAt.$gte = new Date(from);
    if (to) match.createdAt.$lte = new Date(to);
  }

  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'customerId',
        foreignField: '_id',
        as: 'customer',
      },
    },
    { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { complaintNo: regex },
          { 'customer.name': regex },
          { 'customer.mobile': regex },
          { 'customer.customerId': regex },
        ],
      },
    });
  }

  const sortStage =
    sort === 'queue'
      ? { priorityRank: -1, createdAt: 1, _id: 1 }
      : { createdAt: -1, _id: -1 };

  const skip = (page - 1) * limit;
  const [result] = await Complaint.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [{ $sort: sortStage }, { $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const rows = result?.items || [];
  const total = result?.totalCount?.[0]?.count || 0;

  return {
    complaints: rows.map((row, idx) =>
      formatStaffComplaint(row, {
        customer: row.customer
          ? {
              id: row.customer._id.toString(),
              name: row.customer.name,
              mobile: row.customer.mobile,
              customerId: row.customer.customerId,
            }
          : null,
        queuePosition: sort === 'queue' ? skip + idx + 1 : undefined,
        attachments: (row.attachments || []).map((att) => ({
          id: att._id ? att._id.toString() : att.id,
          kind: att.kind,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          originalName: att.originalName,
          uploadedAt: att.uploadedAt,
        })),
      })
    ),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getComplaintsSummary() {
  const [summary] = await Complaint.aggregate([
    {
      $facet: {
        total: [{ $count: 'count' }],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
      },
    },
  ]);

  const toMap = (arr) =>
    (arr || []).reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

  return {
    total: summary?.total?.[0]?.count || 0,
    byStatus: toMap(summary?.byStatus),
    byPriority: toMap(summary?.byPriority),
  };
}

async function getStaffComplaintById(id) {
  const complaint = await Complaint.findById(id).populate('customerId', 'name mobile customerId');
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const activities = await ComplaintActivity.find({ complaintId: complaint._id })
    .sort({ createdAt: 1 })
    .lean();

  return {
    complaint: formatStaffComplaint(complaint),
    activities: activities.map((a) => ({
      id: a._id.toString(),
      event: a.event,
      actorId: a.actorId ? a.actorId.toString() : null,
      fromStatus: a.fromStatus,
      toStatus: a.toStatus,
      note: a.note,
      meta: a.meta,
      visibleToCustomer: a.visibleToCustomer,
      createdAt: a.createdAt,
    })),
  };
}

async function reviewComplaint({ actor, id }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updated = await complaintStatusService.transitionComplaintStatus({
    complaintId: complaint._id,
    fromStatus: complaint.status,
    toStatus: COMPLAINT_STATUS.UNDER_REVIEW,
    actorId: actor.id,
    note: 'Complaint moved to review',
    visibleToCustomer: true,
  });

  return formatStaffComplaint(updated);
}

async function updateComplaintPriority({ actor, id, priority, reason }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const prevPriority = complaint.priority;
  complaint.priority = priority;
  complaint.priorityRank = PRIORITY_RANK[priority];
  complaint.priorityReason = reason;
  complaint.priorityChangedBy = actor.id;
  complaint.priorityChangedAt = new Date();
  await complaint.save();

  await ComplaintActivity.create({
    complaintId: complaint._id,
    event: COMPLAINT_ACTIVITY_EVENTS.PRIORITY_CHANGED,
    actorId: actor.id,
    note: reason,
    meta: { from: prevPriority, to: priority },
    visibleToCustomer: false,
  });

  return formatStaffComplaint(complaint);
}

async function addInternalNote({ actor, id, note }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const activity = await ComplaintActivity.create({
    complaintId: complaint._id,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    actorId: actor.id,
    note,
    visibleToCustomer: false,
  });

  return {
    id: activity._id.toString(),
    event: activity.event,
    note: activity.note,
    createdAt: activity.createdAt,
  };
}

async function cancelStaffComplaint({ actor, id, reason }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updated = await complaintStatusService.transitionComplaintStatus({
    complaintId: complaint._id,
    fromStatus: complaint.status,
    toStatus: COMPLAINT_STATUS.CANCELLED,
    actorId: actor.id,
    note: reason,
    visibleToCustomer: true,
    event: COMPLAINT_ACTIVITY_EVENTS.CANCELLED,
  });

  return formatStaffComplaint(updated);
}

async function createStaffComplaint({ actor, body, filesByField, idempotencyKey }) {
  const customerId = typeof body?.customerId === 'string' ? body.customerId.trim() : '';
  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    throw new AppError('Valid customerId is required', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const customerUser = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER });
  if (!customerUser) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const created = await createMyComplaint({
    actor: {
      id: customerUser._id.toString(),
      role: ROLES.CUSTOMER,
      name: customerUser.name,
    },
    body,
    filesByField,
    idempotencyKey,
  });

  await ComplaintActivity.create({
    complaintId: created.id,
    actorId: actor.id,
    actorRole: actor.role,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    meta: { note: `Complaint created on behalf of customer by ${actor.role}` },
  }).catch(() => {});

  return created;
}

async function updateStaffComplaint({ actor, id, payload }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const changedFields = [];
  if (payload.title !== undefined) {
    complaint.title = payload.title;
    changedFields.push('title');
  }
  if (payload.description !== undefined) {
    complaint.description = payload.description;
    changedFields.push('description');
  }
  if (payload.priority !== undefined) {
    complaint.priority = payload.priority;
    changedFields.push('priority');
  }
  if (payload.serviceCategoryId !== undefined) {
    complaint.serviceCategoryId = payload.serviceCategoryId || null;
    changedFields.push('serviceCategoryId');
  }
  if (payload.location !== undefined) {
    const resolved = await resolveLocationSnapshot(complaint.customerId, payload.location);
    complaint.location = resolved.snapshot;
    changedFields.push('location');
  }

  await complaint.save();

  await ComplaintActivity.create({
    complaintId: complaint._id,
    actorId: actor.id,
    actorRole: actor.role,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    meta: { note: `Complaint updated by ${actor.role}: ${changedFields.join(', ')}` },
  }).catch(() => {});

  return formatStaffComplaint(complaint);
}

async function deleteStaffComplaint({ id }) {
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const storageKeys = (complaint.attachments || []).map((a) => a.storageKey).filter(Boolean);
  if (storageKeys.length > 0) {
    await attachmentService.removePrivateFiles(storageKeys);
  }

  await ComplaintActivity.deleteMany({ complaintId: complaint._id });
  await Complaint.deleteOne({ _id: complaint._id });

  return { deleted: true, id: complaint._id.toString(), complaintNo: complaint.complaintNo };
}

module.exports = {
  createMyComplaint,
  createStaffComplaint,
  updateStaffComplaint,
  deleteStaffComplaint,
  listMyComplaints,
  getMyRecentLocations,
  getMyComplaintById,
  addMyAttachments,
  updateMyLocation,
  cancelMyComplaint,
  listStaffComplaints,
  getComplaintsSummary,
  getStaffComplaintById,
  reviewComplaint,
  updateComplaintPriority,
  addInternalNote,
  cancelStaffComplaint,
  canManageComplaints: (actor) =>
    actor.role === ROLES.SUPER_ADMIN ||
    (Array.isArray(actor.permissions) && actor.permissions.includes(PERMISSIONS.COMPLAINT_MANAGE)),
};

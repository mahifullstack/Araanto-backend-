const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const sharp = require('sharp');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateComplaintNo } = require('../utils/sequence');
const { getIstDayBounds, addDaysIst } = require('../utils/dates');
const { escapeRegex } = require('../utils/text');
const { buildMapUrl } = require('../utils/geo');
const User = require('../models/User');
const { CustomerProfile } = require('../models/CustomerProfile');
const EngineerProfile = require('../models/EngineerProfile');
const { ServiceCategory } = require('../models/ServiceCategory');
const {
  Complaint,
  COMPLAINT_STATUS,
  COMPLAINT_PRIORITY,
  PRIORITY_RANK,
} = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');
const {
  CLOSED_STATUSES,
  ENGINEER_OPEN_STATUSES,
  buildEngineerBucketCondition,
  buildAdminBucketCondition,
  computeIsOverdue,
  computeStars,
} = require('./taskBucket.service');
const { PRIVATE_ROOT } = require('./attachment.service');
const { computeTimeInfo, buildAgeFilterCondition } = require('./ticketTime.service');

const AVATAR_ROOT = path.resolve(PRIVATE_ROOT, '..', 'avatars');

function deriveTaskTitle(doc, categoryDoc) {
  if (doc.title && doc.title.trim()) return doc.title.trim();
  if (categoryDoc?.name) return categoryDoc.name;
  if (doc.description && doc.description.trim()) return doc.description.trim().slice(0, 60);
  return 'Service request';
}

async function buildTaskCards(docs, viewerEngineerId = null, now = new Date()) {
  if (!docs || docs.length === 0) return [];

  const customerIds = [...new Set(docs.map((d) => d.customerId?.toString()).filter(Boolean))];
  const categoryIds = [...new Set(docs.map((d) => d.serviceCategoryId?.toString()).filter(Boolean))];
  const engineerIds = [
    ...new Set(
      docs.flatMap((d) => (d.assignment?.engineers || []).map((e) => e.engineerId?.toString())).filter(Boolean)
    ),
  ];

  const [customers, custProfiles, categories, engUsers] = await Promise.all([
    customerIds.length ? User.find({ _id: { $in: customerIds } }).select('name').lean() : [],
    customerIds.length
      ? CustomerProfile.find({ userId: { $in: customerIds } }).select('userId companyName').lean()
      : [],
    categoryIds.length
      ? ServiceCategory.find({ _id: { $in: categoryIds } }).select('name color iconKey').lean()
      : [],
    engineerIds.length ? User.find({ _id: { $in: engineerIds } }).select('name').lean() : [],
  ]);

  const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));
  const profileMap = new Map(custProfiles.map((p) => [p.userId.toString(), p]));
  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const engMap = new Map(engUsers.map((e) => [e._id.toString(), e]));

  return docs.map((d) => {
    const custId = d.customerId?.toString();
    const catId = d.serviceCategoryId?.toString();
    const cat = catId ? catMap.get(catId) : null;
    const assigned = d.assignment?.engineers || [];
    const viewerEntry = viewerEngineerId
      ? assigned.find((e) => e.engineerId?.toString() === viewerEngineerId)
      : null;

    const displayedEngineers = assigned.slice(0, 3).map((e) => {
      const eId = e.engineerId?.toString();
      const eu = engMap.get(eId);
      return {
        id: eId,
        name: eu?.name || '',
        avatarUrl: null,
        isLead: Boolean(e.isLead),
      };
    });

    return {
      id: d._id.toString(),
      taskNo: d.complaintNo,
      taskType: d.taskType || 'COMPLAINT',
      customerName: customerMap.get(custId)?.name || '',
      companyName: profileMap.get(custId)?.companyName || '',
      title: deriveTaskTitle(d, cat),
      status: d.status,
      priority: d.priority,
      stars: computeStars(d.priority),
      category: cat
        ? { name: cat.name, color: cat.color, iconKey: cat.iconKey }
        : null,
      scheduledStart: d.assignment?.scheduledStart || null,
      isOverdue: computeIsOverdue(d, now),
      isNewForMe: viewerEntry ? !viewerEntry.seenAt : false,
      area: d.location?.landmark || d.location?.city || '',
      engineers: displayedEngineers,
      extraEngineerCount: Math.max(0, assigned.length - 3),
      totalEngineerCount: assigned.length,
      timeInfo: computeTimeInfo(d, now),
    };
  });
}

async function buildBaseTaskFilter({ query, isEngineer, engineerId, now = new Date() }) {
  const andConditions = [];

  if (isEngineer) {
    andConditions.push({
      status: { $in: ENGINEER_OPEN_STATUSES },
      'assignment.engineers.engineerId': new mongoose.Types.ObjectId(engineerId),
    });
  } else {
    andConditions.push({
      status: query.status ? query.status : { $nin: CLOSED_STATUSES },
    });
  }

  if (query.status && isEngineer) andConditions.push({ status: query.status });
  if (query.priority) andConditions.push({ priority: query.priority });
  if (query.taskType) andConditions.push({ taskType: query.taskType });
  if (query.customerId) andConditions.push({ customerId: new mongoose.Types.ObjectId(query.customerId) });
  if (query.categoryId) andConditions.push({ serviceCategoryId: new mongoose.Types.ObjectId(query.categoryId) });
  if (query.assetId) andConditions.push({ assetId: new mongoose.Types.ObjectId(query.assetId) });
  if (!isEngineer && query.engineerId) {
    andConditions.push({ 'assignment.engineers.engineerId': new mongoose.Types.ObjectId(query.engineerId) });
  }
  if (query.area) {
    const areaRe = new RegExp(escapeRegex(query.area), 'i');
    andConditions.push({
      $or: [{ 'location.addressText': areaRe }, { 'location.landmark': areaRe }, { 'location.city': areaRe }],
    });
  }

  if (query.days !== undefined) {
    const { startOfDay } = getIstDayBounds(now);
    const { endOfDay } = getIstDayBounds(addDaysIst(startOfDay, query.days - 1));
    andConditions.push({ 'assignment.scheduledStart': { $gte: startOfDay, $lte: endOfDay } });
  } else if (query.from || query.to) {
    const range = {};
    if (query.from) range.$gte = new Date(query.from);
    if (query.to) range.$lte = new Date(query.to);
    andConditions.push({ 'assignment.scheduledStart': range });
  }

  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    const matchedCustomers = await User.find({ role: ROLES.CUSTOMER, name: re }).select('_id').lean();
    const custIds = matchedCustomers.map((u) => u._id);
    andConditions.push({
      $or: [{ complaintNo: re }, ...(custIds.length ? [{ customerId: { $in: custIds } }] : [])],
    });
  }

  if (!isEngineer) {
    const ageCond = buildAgeFilterCondition({
      ageFrom: query.ageFrom,
      ageTo: query.ageTo,
      agePreset: query.agePreset,
      ageState: query.ageState || 'open',
      now,
    });
    if (ageCond) {
      andConditions.push(ageCond);
    }
  }

  return andConditions.length > 0 ? { $and: andConditions } : {};
}

async function listTasks({ actor, query, isEngineer = false }) {
  const now = new Date();
  const baseFilter = await buildBaseTaskFilter({
    query,
    isEngineer,
    engineerId: isEngineer ? new mongoose.Types.ObjectId(actor.id) : null,
    now,
  });

  const filterParts = [baseFilter];
  if (query.bucket) {
    filterParts.push(
      isEngineer
        ? buildEngineerBucketCondition(query.bucket, new mongoose.Types.ObjectId(actor.id), now)
        : buildAdminBucketCondition(query.bucket, now)
    );
  }

  const finalFilter = filterParts.length === 1 ? filterParts[0] : { $and: filterParts };
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const sortSpec =
    query.sort === 'oldest'
      ? { createdAt: 1, _id: 1 }
      : query.sort === 'newest'
        ? { createdAt: -1, _id: -1 }
        : { priorityRank: -1, 'assignment.scheduledStart': 1, createdAt: 1 };

  const [docs, total] = await Promise.all([
    Complaint.find(finalFilter)
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    Complaint.countDocuments(finalFilter),
  ]);

  const tasks = await buildTaskCards(docs, isEngineer ? actor.id : null, now);

  return {
    tasks,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getTaskCounts({ actor, query = {}, isEngineer = false }) {
  const now = new Date();
  const engObjId = isEngineer ? new mongoose.Types.ObjectId(actor.id) : null;
  const baseFilter = await buildBaseTaskFilter({
    query: { ...query, bucket: undefined },
    isEngineer,
    engineerId: engObjId,
    now,
  });

  const cond = (b) =>
    isEngineer ? buildEngineerBucketCondition(b, engObjId, now) : buildAdminBucketCondition(b, now);

  const [newCount, todayCount, upcomingCount, overdueCount, pendingCount] = await Promise.all([
    Complaint.countDocuments({ $and: [baseFilter, cond('new')] }),
    Complaint.countDocuments({ $and: [baseFilter, cond('today')] }),
    Complaint.countDocuments({ $and: [baseFilter, cond('upcoming')] }),
    Complaint.countDocuments({ $and: [baseFilter, cond('overdue')] }),
    Complaint.countDocuments(
      isEngineer
        ? baseFilter
        : { $and: [baseFilter, { 'assignment.engineers.0': { $exists: true } }] }
    ),
  ]);

  return {
    new: newCount,
    today: todayCount,
    upcoming: upcomingCount,
    overdue: overdueCount,
    pending: pendingCount,
  };
}

async function createWorkTask({ actor, payload }) {
  const customer = await User.findOne({
    _id: payload.customerId,
    role: ROLES.CUSTOMER,
    status: USER_STATUS.ACTIVE,
  });
  if (!customer) {
    throw new AppError('Active customer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const cat = await ServiceCategory.findOne({ _id: payload.serviceCategoryId, isActive: true });
  if (!cat) {
    throw new AppError('Active service category not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const complaintNo = await generateComplaintNo();
  const doc = await Complaint.create({
    complaintNo,
    customerId: customer._id,
    taskType: 'WORK',
    serviceCategoryId: cat._id,
    title: payload.title,
    description: payload.description || '',
    location: {
      type: payload.location.type,
      latitude: payload.location.latitude ?? null,
      longitude: payload.location.longitude ?? null,
      accuracy: payload.location.accuracy ?? null,
      addressText: payload.location.addressText || '',
      landmark: payload.location.landmark || '',
      city: payload.location.city || '',
      pincode: payload.location.pincode || '',
    },
    status: COMPLAINT_STATUS.UNDER_REVIEW,
    priority: COMPLAINT_PRIORITY.NORMAL,
    priorityRank: PRIORITY_RANK[COMPLAINT_PRIORITY.NORMAL],
  });

  await ComplaintActivity.create({
    complaintId: doc._id,
    event: COMPLAINT_ACTIVITY_EVENTS.CREATED,
    actorId: actor.id,
    toStatus: COMPLAINT_STATUS.UNDER_REVIEW,
    note: 'WORK task created by Admin',
    visibleToCustomer: true,
  });

  const [card] = await buildTaskCards([doc.toObject()]);
  return card;
}

async function updateTask({ id, payload }) {
  const doc = await Complaint.findById(id);
  if (!doc) {
    throw new AppError('Task not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (CLOSED_STATUSES.includes(doc.status)) {
    throw new AppError('Completed, closed, or cancelled tasks cannot be edited', 409, ERROR_CODES.TASK_LOCKED);
  }

  if (payload.serviceCategoryId !== undefined) {
    const cat = await ServiceCategory.findOne({ _id: payload.serviceCategoryId, isActive: true });
    if (!cat) {
      throw new AppError('Active service category not found', 404, ERROR_CODES.NOT_FOUND);
    }
    doc.serviceCategoryId = cat._id;
  }
  if (payload.title !== undefined) doc.title = payload.title;
  if (payload.description !== undefined) doc.description = payload.description;
  if (payload.location !== undefined) {
    doc.location = {
      type: payload.location.type,
      latitude: payload.location.latitude ?? null,
      longitude: payload.location.longitude ?? null,
      accuracy: payload.location.accuracy ?? null,
      addressText: payload.location.addressText || '',
      landmark: payload.location.landmark || '',
      city: payload.location.city || '',
      pincode: payload.location.pincode || '',
    };
  }

  await doc.save();
  const [card] = await buildTaskCards([doc.toObject()]);
  return card;
}

async function getTaskDetail({ actor, id, isEngineer = false }) {
  const doc = await Complaint.findById(id);
  if (!doc) {
    throw new AppError('Task not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (isEngineer) {
    const assigned = (doc.assignment?.engineers || []).find(
      (e) => e.engineerId.toString() === actor.id
    );
    if (!assigned) {
      throw new AppError('Task not found', 404, ERROR_CODES.NOT_FOUND);
    }
    // Set seenAt once atomically for this engineer
    if (!assigned.seenAt) {
      await Complaint.updateOne(
        {
          _id: doc._id,
          assignment: { $exists: true },
          'assignment.engineers': {
            $elemMatch: { engineerId: new mongoose.Types.ObjectId(actor.id), seenAt: null },
          },
        },
        { $set: { 'assignment.engineers.$.seenAt': new Date() } }
      );
    }
  }

  const fresh = await Complaint.findById(doc._id).lean();
  const [card] = await buildTaskCards([fresh], isEngineer ? actor.id : null);
  const earlierHistory = await Complaint.find({
    customerId: fresh.customerId,
    _id: { $ne: fresh._id },
  })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('complaintNo title status createdAt')
    .lean();

  return {
    ...card,
    description: fresh.description || '',
    location: fresh.location
      ? { ...fresh.location, mapUrl: buildMapUrl(fresh.location.latitude, fresh.location.longitude) }
      : null,
    earlierServiceHistory: earlierHistory.map((h) => ({
      taskNo: h.complaintNo,
      title: h.title || '',
      status: h.status,
      date: h.createdAt,
    })),
  };
}

async function getTaskHistory({ actor, query, isEngineer = false }) {
  const targetEngineerId = isEngineer ? actor.id : query.engineerId;
  const filter = {};
  if (targetEngineerId) {
    const objId = new mongoose.Types.ObjectId(targetEngineerId);
    filter.$or = [
      { 'assignment.engineers.engineerId': objId },
      { 'assignmentHistory.removed': objId },
    ];
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Complaint.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Complaint.countDocuments(filter),
  ]);

  const items = docs.map((d) => {
    const isCurrentlyAssigned = targetEngineerId
      ? (d.assignment?.engineers || []).some((e) => e.engineerId.toString() === targetEngineerId)
      : true;

    if (isEngineer && !isCurrentlyAssigned) {
      return {
        taskNo: d.complaintNo,
        status: 'REASSIGNED',
        date: d.updatedAt,
        serviceCategoryId: d.serviceCategoryId || null,
      };
    }

    return {
      id: d._id.toString(),
      taskNo: d.complaintNo,
      taskType: d.taskType || 'COMPLAINT',
      title: d.title || '',
      status: d.status,
      date: d.updatedAt,
    };
  });

  return {
    history: items,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function uploadEngineerAvatar({ engineerId, fileBuffer }) {
  const user = await User.findOne({ _id: engineerId, role: ROLES.ENGINEER });
  if (!user) {
    throw new AppError('Engineer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const processed = await sharp(fileBuffer, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(256, 256, { fit: 'cover' })
    .webp({ quality: 80 })
    .toBuffer();

  await fsp.mkdir(AVATAR_ROOT, { recursive: true });
  const key = `${crypto.randomUUID()}.webp`;
  await fsp.writeFile(path.join(AVATAR_ROOT, key), processed);

  await EngineerProfile.findOneAndUpdate(
    { userId: user._id },
    { $set: { avatarKey: key } },
    { upsert: true, new: true }
  );

  return { avatarKey: key };
}

module.exports = {
  buildTaskCards,
  listTasks,
  getTaskCounts,
  createWorkTask,
  updateTask,
  getTaskDetail,
  getTaskHistory,
  uploadEngineerAvatar,
};

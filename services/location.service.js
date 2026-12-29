const { env } = require('../config/env');
const { ERROR_CODES, ROLES, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { CustomerLocation, LOCATION_SOURCES } = require('../models/CustomerLocation');
const { haversineMeters, buildMapUrl, normalizeAddressKey } = require('../utils/geo');
const { findScopedCustomer } = require('./customer.service');

function canManageAnyLocation(actor) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(actor.permissions) && actor.permissions.includes(PERMISSIONS.CUSTOMER_MANAGE);
}

function formatLocation(doc) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const coords = json.geo?.coordinates;
  const longitude = Array.isArray(coords) && coords.length === 2 ? coords[0] : null;
  const latitude = Array.isArray(coords) && coords.length === 2 ? coords[1] : null;

  return {
    id: json.id || json._id?.toString(),
    customerId: json.customerId ? json.customerId.toString() : null,
    label: json.label || '',
    addressText: json.addressText || '',
    landmark: json.landmark || '',
    area: json.area || '',
    city: json.city || '',
    state: json.state || '',
    pincode: json.pincode || '',
    latitude,
    longitude,
    accuracy: json.accuracy ?? null,
    mapUrl: buildMapUrl(latitude, longitude),
    source: json.source,
    isDefault: Boolean(json.isDefault),
    lastUsedAt: json.lastUsedAt || null,
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  };
}

async function findDuplicateLocation(customerId, { latitude, longitude, addressText, pincode }) {
  const existingList = await CustomerLocation.find({ customerId, isActive: true });
  const hasCoords = latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null;
  const targetAddrKey = addressText ? normalizeAddressKey(addressText, pincode) : null;

  for (const loc of existingList) {
    const coords = loc.geo?.coordinates;
    if (hasCoords && Array.isArray(coords) && coords.length === 2) {
      const dist = haversineMeters(latitude, longitude, coords[1], coords[0]);
      if (dist <= env.LOCATION_DUPLICATE_METERS) {
        return loc;
      }
    }

    if (targetAddrKey && loc.addressText) {
      const existingAddrKey = normalizeAddressKey(loc.addressText, loc.pincode);
      if (existingAddrKey === targetAddrKey) {
        return loc;
      }
    }
  }

  return null;
}

async function setDefaultLocation({ customerId, locationId, actorId }) {
  const target = await CustomerLocation.findOne({ _id: locationId, customerId, isActive: true });
  if (!target) {
    throw new AppError('Location not found', 404, ERROR_CODES.NOT_FOUND);
  }

  await CustomerLocation.updateMany(
    { customerId, isActive: true, isDefault: true, _id: { $ne: target._id } },
    { $set: { isDefault: false, updatedBy: actorId } }
  );

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const updated = await CustomerLocation.findOneAndUpdate(
        { _id: target._id, customerId, isActive: true },
        { $set: { isDefault: true, lastUsedAt: new Date(), updatedBy: actorId } },
        { new: true }
      );
      if (!updated) {
        throw new AppError('Location not found', 404, ERROR_CODES.NOT_FOUND);
      }
      return formatLocation(updated);
    } catch (err) {
      if (err.code === 11000 && attempt < 2) {
        // eslint-disable-next-line no-await-in-loop
        await CustomerLocation.updateMany(
          { customerId, isActive: true, isDefault: true, _id: { $ne: target._id } },
          { $set: { isDefault: false, updatedBy: actorId } }
        );
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Could not set default location, please retry', 409, ERROR_CODES.DUPLICATE_RESOURCE);
}

async function createSavedLocation({ customerId, actorId, payload, ignoreLimitError = false }) {
  const duplicate = await findDuplicateLocation(customerId, {
    latitude: payload.latitude,
    longitude: payload.longitude,
    addressText: payload.addressText,
    pincode: payload.pincode,
  });

  if (duplicate) {
    duplicate.lastUsedAt = new Date();
    duplicate.updatedBy = actorId;
    await duplicate.save();
    return { location: formatLocation(duplicate), duplicate: true, saved: true };
  }

  const activeCount = await CustomerLocation.countDocuments({ customerId, isActive: true });
  if (activeCount >= env.MAX_SAVED_LOCATIONS) {
    if (ignoreLimitError) {
      return { location: null, duplicate: false, saved: false };
    }
    throw new AppError(
      `Maximum ${env.MAX_SAVED_LOCATIONS} saved locations allowed`,
      409,
      ERROR_CODES.LOCATION_LIMIT_REACHED
    );
  }

  const hasCoords =
    payload.latitude !== undefined &&
    payload.latitude !== null &&
    payload.longitude !== undefined &&
    payload.longitude !== null;

  const docData = {
    customerId,
    label: payload.label || '',
    addressText: payload.addressText || '',
    landmark: payload.landmark || '',
    area: payload.area || '',
    city: payload.city || '',
    state: payload.state || '',
    pincode: payload.pincode || '',
    accuracy: payload.accuracy ?? null,
    source: payload.source || (hasCoords ? LOCATION_SOURCES.CURRENT : LOCATION_SOURCES.MANUAL),
    isDefault: false,
    isActive: true,
    lastUsedAt: new Date(),
    createdBy: actorId,
    updatedBy: actorId,
  };

  if (hasCoords) {
    docData.geo = {
      type: 'Point',
      coordinates: [payload.longitude, payload.latitude],
    };
  }

  const created = await CustomerLocation.create(docData);

  if (payload.isDefault) {
    const asDefault = await setDefaultLocation({
      customerId,
      locationId: created._id,
      actorId,
    });
    return { location: asDefault, duplicate: false, saved: true };
  }

  return { location: formatLocation(created), duplicate: false, saved: true };
}

async function listSavedLocations(customerId) {
  const docs = await CustomerLocation.find({ customerId, isActive: true }).sort({
    isDefault: -1,
    lastUsedAt: -1,
  });
  return docs.map(formatLocation);
}

async function updateSavedLocation({ customerId, locationId, actorId, payload }) {
  const loc = await CustomerLocation.findOne({ _id: locationId, customerId, isActive: true });
  if (!loc) {
    throw new AppError('Location not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const fields = ['label', 'addressText', 'landmark', 'area', 'city', 'state', 'pincode', 'accuracy'];
  for (const field of fields) {
    if (payload[field] !== undefined) {
      loc[field] = payload[field];
    }
  }

  if (payload.latitude === null && payload.longitude === null) {
    loc.geo = undefined;
  } else if (payload.latitude !== undefined && payload.longitude !== undefined) {
    loc.geo = {
      type: 'Point',
      coordinates: [payload.longitude, payload.latitude],
    };
  }

  loc.updatedBy = actorId;
  await loc.save();
  return formatLocation(loc);
}

async function deleteSavedLocation({ customerId, locationId, actorId }) {
  const loc = await CustomerLocation.findOne({ _id: locationId, customerId, isActive: true });
  if (!loc) {
    throw new AppError('Location not found', 404, ERROR_CODES.NOT_FOUND);
  }

  loc.isActive = false;
  loc.isDefault = false;
  loc.updatedBy = actorId;
  await loc.save();
  return { deleted: true };
}

async function assertStaffCustomerScope({ actor, customerId, requireManage = false }) {
  const isManager = canManageAnyLocation(actor);
  const isSales = actor.role === ROLES.SALES;

  if (requireManage && !isManager) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  if (!isManager && !isSales) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  await findScopedCustomer({ actor, id: customerId });
}

module.exports = {
  formatLocation,
  findDuplicateLocation,
  createSavedLocation,
  listSavedLocations,
  updateSavedLocation,
  setDefaultLocation,
  deleteSavedLocation,
  assertStaffCustomerScope,
};

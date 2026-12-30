const { OfficeLocation } = require('../models/OfficeLocation');
const { haversineMeters } = require('../utils/geo');

/**
 * Determines IN_OFFICE | ON_FIELD | UNKNOWN from a punch location against active offices.
 */
async function resolvePresenceType(location) {
  if (
    !location ||
    location.lat === null ||
    location.lat === undefined ||
    location.lng === null ||
    location.lng === undefined
  ) {
    return { presence: 'UNKNOWN', officeId: null };
  }

  if (location.isMocked === true) {
    return { presence: 'UNKNOWN', officeId: null };
  }

  const offices = await OfficeLocation.find({ isActive: true }).lean();
  if (offices.length === 0) {
    if (
      typeof location.accuracyMeters === 'number' &&
      location.accuracyMeters > 200
    ) {
      return { presence: 'UNKNOWN', officeId: null };
    }
    return { presence: 'ON_FIELD', officeId: null };
  }

  let closest = null;
  let closestDist = Infinity;

  for (const office of offices) {
    const [oLng, oLat] = office.geo.coordinates;
    const dist = haversineMeters(location.lat, location.lng, oLat, oLng);
    if (dist < closestDist) {
      closestDist = dist;
      closest = office;
    }
  }

  if (
    closest &&
    typeof location.accuracyMeters === 'number' &&
    location.accuracyMeters > closest.radiusMeters
  ) {
    return { presence: 'UNKNOWN', officeId: null };
  }

  if (closest && closestDist <= closest.radiusMeters) {
    return { presence: 'IN_OFFICE', officeId: closest._id };
  }

  return { presence: 'ON_FIELD', officeId: null };
}

module.exports = {
  resolvePresenceType,
};

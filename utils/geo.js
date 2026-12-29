const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in meters between two lat/lng points.
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Builds a Google Maps link when both coordinates exist. Never stored in DB.
 */
function buildMapUrl(latitude, longitude) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return null;
  }
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

/**
 * Normalizes an address + pincode string for duplicate comparison.
 */
function normalizeAddressKey(addressText = '', pincode = '') {
  const cleanAddr = String(addressText || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const cleanPin = String(pincode || '').trim();
  return `${cleanAddr}|${cleanPin}`;
}

module.exports = {
  haversineMeters,
  buildMapUrl,
  normalizeAddressKey,
};

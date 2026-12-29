const slugify = require('slugify');

function toSlug(text) {
  const cleaned = slugify(String(text || ''), {
    lower: true,
    strict: true,
    trim: true,
  });
  return cleaned || 'item';
}

/**
 * Generates a unique slug for a Mongoose model by appending -2, -3, etc. on collision.
 */
async function generateUniqueSlug(Model, text, excludeId = null) {
  const base = toSlug(text);
  let candidate = base;
  let counter = 1;

  // Check existence iteratively; callers should also handle 11000 race collisions
  while (true) {
    const query = { slug: candidate };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    // eslint-disable-next-line no-await-in-loop
    const exists = await Model.exists(query);
    if (!exists) {
      return candidate;
    }
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

module.exports = {
  toSlug,
  generateUniqueSlug,
};

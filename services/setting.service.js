const { AppSetting } = require('../models/AppSetting');

const GOOGLE_REVIEW_URL_KEY = 'GOOGLE_REVIEW_URL';

async function getGoogleReviewUrl() {
  const doc = await AppSetting.findOne({ key: GOOGLE_REVIEW_URL_KEY }).lean();
  return doc ? String(doc.value) : null;
}

async function setGoogleReviewUrl({ url, actorId }) {
  const doc = await AppSetting.findOneAndUpdate(
    { key: GOOGLE_REVIEW_URL_KEY },
    {
      $set: {
        value: url,
        updatedBy: actorId,
      },
    },
    { upsert: true, new: true }
  );
  return {
    key: doc.key,
    url: String(doc.value),
    updatedAt: doc.updatedAt,
  };
}

module.exports = {
  GOOGLE_REVIEW_URL_KEY,
  getGoogleReviewUrl,
  setGoogleReviewUrl,
};

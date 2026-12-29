const HTML_TAG_REGEX = /<[^>]*>/;

function hasHtmlTags(value) {
  return typeof value === 'string' && HTML_TAG_REGEX.test(value);
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function rejectHtml(val) {
  return !hasHtmlTags(val);
}

module.exports = {
  hasHtmlTags,
  escapeRegex,
  rejectHtml,
};

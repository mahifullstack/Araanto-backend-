const { env } = require('../../config/env');
const localStorage = require('./local.storage');
const blobStorage = require('./blob.storage');

const useBlob = () => Boolean(env.BLOB_READ_WRITE_TOKEN);

module.exports = {
  save: (...args) => (useBlob() ? blobStorage.save(...args) : localStorage.save(...args)),
  remove: (...args) => (useBlob() ? blobStorage.remove(...args) : localStorage.remove(...args)),
  getUrl: (...args) => (useBlob() ? blobStorage.getUrl(...args) : localStorage.getUrl(...args)),
  getStream: (...args) => (useBlob() ? blobStorage.getStream(...args) : null),
  isBlobUrl: blobStorage.isBlobUrl,
  isBlobEnabled: useBlob,
  PUBLIC_ROOT: localStorage.PUBLIC_ROOT,
};

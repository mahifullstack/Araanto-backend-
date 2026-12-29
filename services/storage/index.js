const localStorage = require('./local.storage');

module.exports = {
  save: localStorage.save,
  remove: localStorage.remove,
  getUrl: localStorage.getUrl,
  PUBLIC_ROOT: localStorage.PUBLIC_ROOT,
};

const roles = require('./roles');
const permissions = require('./permissions');
const errorCodes = require('./errorCodes');

module.exports = {
  ...roles,
  ...permissions,
  ...errorCodes,
};

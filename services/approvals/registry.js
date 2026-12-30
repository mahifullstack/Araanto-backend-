const userTarget = require('./targets/user.target');
const customerTarget = require('./targets/customer.target');
const masterValueTarget = require('./targets/masterValue.target');

const TARGET_MAP = new Map([
  [userTarget.type, userTarget],
  [customerTarget.type, customerTarget],
  [masterValueTarget.type, masterValueTarget],
]);

function getTarget(type) {
  return TARGET_MAP.get(String(type || '').toUpperCase()) || null;
}

function listAllowedTargets() {
  return [...TARGET_MAP.values()].map((t) => ({
    type: t.type,
    allowedActions: t.allowedActions,
  }));
}

module.exports = { getTarget, listAllowedTargets };

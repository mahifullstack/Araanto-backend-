const { ROLES } = require('./roles');

const PERMISSIONS = Object.freeze({
  FINANCE_VIEW: 'finance.view',
  FINANCE_MANAGE: 'finance.manage',
  USERS_MANAGE: 'users.manage',
  CATALOG_MANAGE: 'catalog.manage',
  ENQUIRY_MANAGE: 'enquiry.manage',
  CUSTOMER_VIEW: 'customer.view',
  CUSTOMER_MANAGE: 'customer.manage',
  SALES_VIEW: 'sales.view',
  SALES_MANAGE: 'sales.manage',
});

const PERMISSION_VALUES = Object.freeze(Object.values(PERMISSIONS));

const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: [],
  [ROLES.ADMIN]: [
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.CATALOG_MANAGE,
    PERMISSIONS.ENQUIRY_MANAGE,
    PERMISSIONS.CUSTOMER_VIEW,
    PERMISSIONS.CUSTOMER_MANAGE,
    PERMISSIONS.SALES_VIEW,
    PERMISSIONS.SALES_MANAGE,
  ],
  [ROLES.SALES]: [],
  [ROLES.ENGINEER]: [],
  [ROLES.CUSTOMER]: [],
  [ROLES.ACCOUNTANT]: [],
});

module.exports = {
  PERMISSIONS,
  PERMISSION_VALUES,
  DEFAULT_ROLE_PERMISSIONS,
};

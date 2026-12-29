const ROLES = Object.freeze({
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  SALES: 'SALES',
  ENGINEER: 'ENGINEER',
  CUSTOMER: 'CUSTOMER',
  ACCOUNTANT: 'ACCOUNTANT',
});

const ROLE_VALUES = Object.freeze(Object.values(ROLES));

const LOGIN_METHODS = Object.freeze({
  PASSWORD: 'PASSWORD',
  OTP: 'OTP',
});

const LOGIN_METHOD_VALUES = Object.freeze(Object.values(LOGIN_METHODS));

const USER_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
});

const USER_STATUS_VALUES = Object.freeze(Object.values(USER_STATUS));

/**
 * Default login method per role (Sales, Customer, Accountant awaiting client confirmation).
 */
const ROLE_DEFAULT_LOGIN_METHOD = Object.freeze({
  [ROLES.SUPER_ADMIN]: LOGIN_METHODS.PASSWORD,
  [ROLES.ADMIN]: LOGIN_METHODS.PASSWORD,
  [ROLES.SALES]: LOGIN_METHODS.PASSWORD,
  [ROLES.ENGINEER]: LOGIN_METHODS.OTP,
  [ROLES.CUSTOMER]: LOGIN_METHODS.PASSWORD,
  [ROLES.ACCOUNTANT]: LOGIN_METHODS.PASSWORD,
});

const ROLE_DASHBOARD_KEYS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'super_admin',
  [ROLES.ADMIN]: 'admin',
  [ROLES.SALES]: 'sales',
  [ROLES.ENGINEER]: 'engineer',
  [ROLES.CUSTOMER]: 'customer',
  [ROLES.ACCOUNTANT]: 'accountant',
});

/**
 * Roles each actor is allowed to create and manage via User Management APIs.
 */
const ROLE_MANAGEMENT_MATRIX = Object.freeze({
  [ROLES.SUPER_ADMIN]: [
    ROLES.ADMIN,
    ROLES.SALES,
    ROLES.ENGINEER,
    ROLES.ACCOUNTANT,
    ROLES.CUSTOMER,
  ],
  [ROLES.ADMIN]: [
    ROLES.SALES,
    ROLES.ENGINEER,
    ROLES.ACCOUNTANT,
    ROLES.CUSTOMER,
  ],
  [ROLES.SALES]: [],
  [ROLES.ENGINEER]: [],
  [ROLES.CUSTOMER]: [],
  [ROLES.ACCOUNTANT]: [],
});

module.exports = {
  ROLES,
  ROLE_VALUES,
  LOGIN_METHODS,
  LOGIN_METHOD_VALUES,
  USER_STATUS,
  USER_STATUS_VALUES,
  ROLE_DEFAULT_LOGIN_METHOD,
  ROLE_DASHBOARD_KEYS,
  ROLE_MANAGEMENT_MATRIX,
};

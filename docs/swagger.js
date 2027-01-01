const {
  ROLE_VALUES,
  LOGIN_METHOD_VALUES,
  USER_STATUS_VALUES,
  PERMISSION_VALUES,
} = require('../config/constants');

const clientTypeHeader = {
  in: 'header',
  name: 'X-Client-Type',
  required: false,
  schema: { type: 'string', enum: ['web', 'mobile'], default: 'web' },
  description:
    'web (default) sets refresh token in an httpOnly cookie; mobile returns refreshToken in JSON body.',
};

const errorResponse = (description, code, exampleMessage) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
      example: {
        success: false,
        message: exampleMessage,
        error: { code },
        requestId: '550e8400-e29b-41d4-a716-446655440000',
      },
    },
  },
});

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Araanto Management System API',
    version: '1.0.0',
    description: [
      'Backend API documentation for **Araanto Management System** (Module 4.1: Authentication & Login Management).',
      '',
      '### Key Rules',
      '- **Mobile + Email Binding**: Both `mobile` and `email` are unique and bound together. Registering/creating a user with the same mobile & different email, or different mobile & same email, returns `409 DUPLICATE_RESOURCE`.',
      '- **Client Types**: Send header `X-Client-Type: web` (default, httpOnly refresh cookie) or `X-Client-Type: mobile` (returns `refreshToken` in body).',
      '- **OTP Delivery**: Uses OpenWA-OTP (`send-otp` / `verify-otp`) in production/WhatsApp mode.',
      '- **Password Change Guard**: When `mustChangePassword: true`, only `/api/v1/auth/me`, `/api/v1/auth/change-password`, and `/api/v1/auth/logout` are allowed.',
    ].join('\n'),
  },
  servers: [
    {
      url: '/',
      description: 'Current Origin (Live / Local)',
    },
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check endpoints' },
    { name: 'Auth - Public', description: 'Login, OTP, registration, forgot password, and token refresh' },
    { name: 'Auth - Authenticated', description: 'Current user profile, logout, and password change' },
    { name: 'Users Management', description: 'Account management (SUPER_ADMIN, or ADMIN with users.manage)' },
    { name: 'Catalog - Public', description: 'Public website product browsing and enquiry submission' },
    { name: 'Categories Management', description: 'Product category management (catalog.manage)' },
    { name: 'Products Management', description: 'Product & image management (catalog.manage)' },
    { name: 'Enquiries Management', description: 'Enquiry handling (enquiry.manage / assigned SALES)' },
    { name: 'Customers Management', description: 'Customer profiles, summary, type/mobile/status, and history' },
    { name: 'Customer Self Profile', description: 'Logged-in customer own profile endpoints' },
    { name: 'Sales Management', description: 'Sales entries, review workflow, activities, follow-ups, and reports' },
    { name: 'Complaints - Customer', description: 'Customer self-service problem/complaint endpoints' },
    { name: 'Complaints - Staff', description: 'Admin FIFO queue, review, priority, notes, and summary' },
    { name: 'Complaints - Attachments', description: 'Signed private media URL generation and streaming' },
    { name: 'Locations - Customer', description: 'Customer saved service locations' },
    { name: 'Locations - Staff', description: 'Staff access to customer saved locations' },
    { name: 'Assignments & Engineers', description: 'Admin engineer workload, assignment, and options' },
    { name: 'Engineer Jobs', description: 'Assigned job workflow for engineers' },
    { name: 'Tasks & Reminders', description: 'New/Today/Upcoming tasks, service categories, reminders, and notifications' },
    { name: 'Ticket Time & Aging', description: 'Module 4.17: Duration tracking, aging filters, timelines, time reports, and accept/visit actions' },
    { name: 'Ticket Closure & Reopen', description: 'Module 4.18: Customer/Admin closure, closure-control flag, reopen, and closure history' },
    { name: 'Feedback & Google Review', description: 'Module 4.18: Customer feedback, reports, Google Review URL setting, and engineer share tracking' },
    { name: 'Assets Management', description: 'Module 4.28: Asset categories, asset register, status, private files, history, and ticket linking' },
    { name: 'Challan Management', description: 'Module 4.7: Office challans, FY numbering, PDF, signed copies, release, and customer view' },
    { name: 'Dispatch Management', description: 'Module 4.8: Product dispatches, quantity ledger, delivery proof, and customer history' },
    { name: 'Repair Management', description: 'Module 4.19: Repairs, masters, movements, custody, materials, challans, photos, and reports' },
    { name: 'Reconciliation & Engineer Challans', description: 'Module 4.20: Office-to-engineer material holder, engineer challans, approval, and reconciliation' },
    { name: 'Inventory & Stock', description: 'Module 4.21: Items, godowns, suppliers, transactional stock ledger, transfers, alerts, and reports' },
    { name: 'Document Management', description: 'Module 4.9: Customer bills & documents, private storage, signed URLs, replace, archive/restore' },
    { name: 'Accounting & Finance', description: 'Module 4.22: Invoices, credit notes, payments, customer ledger, challan charges, and financial reports' },
    { name: 'Billing Sync', description: 'Module 4.23: External billing software adapter, CSV/XLSX import preview & confirm, export, conflicts, outbox' },
    { name: 'Employee Location Tracking', description: 'Module 4.11: Consent-based duty tracking, batched points, live/stale status, history view logs, nearby engineers' },
    { name: 'Attendance Management', description: 'Module 4.12: Clock-in/out, presence detection, Sales approvals, regularisations, working hours, office locations, CSV export' },
    { name: 'KRA & Performance', description: 'Module 4.13: Read-only metric providers, KRA templates & assignments, reviews, publish snapshot freeze, and revisions' },
    { name: 'HRM & Payroll', description: 'Module 4.24: Employees, masters, shifts, holidays, leaves, policies, salary structures, payroll runs, payslips, PDF, CSV' },
    { name: 'Master Clock & Presence', description: 'Module 4.25: Authoritative server time, ETag-enabled attendance widget, live presence board, totals, and hour summaries' },
    { name: 'Geofencing & Area Monitoring', description: 'Module 4.26: Geofences, ENTER/EXIT event evaluation, home/base arrival alerts, distances, and area monitor' },
    { name: 'AI Chatbot', description: 'Module 4.14: Customer FAQ assistant, grounded KB articles, daily usage limits, feedback, and mock/Anthropic adapters' },
    { name: 'Video Calls (Popin)', description: 'Module 4.15: Instant/scheduled video calls, staff invites, webhook ingestion, and unmatched event linking' },
    { name: 'Customer App & Payments (Razorpay / COD)', description: 'Module 4.30: App config, home summary, payables, Razorpay orders/verify/webhook, reconciliation, and COD workflow' },
    { name: 'Customer Notifications & Google Review', description: 'Module 4.32: Customer notification inbox, device tokens, preferences, outbox deliveries, and Google Review sharing' },
    { name: 'Mobile Widgets', description: 'Module 4.33: Read-only widget tokens, combined widget summary with ETag/304, and widget task list' },
    { name: 'Master Data & Categories', description: 'Module 4.27: Unified dropdown lookups, adapters for existing categories, MasterValue CRUD, usage protection, and category mappings' },
    { name: 'Reminders & Super Admin Approvals', description: 'Module 4.29: Reminder assignments/completion, Super Admin approval requests with password re-verification, atomic execution, and retry' },
    { name: 'Reports & Analytics', description: 'Module 4.31: Permission-scoped management reports, CSV/XLSX exports, dashboard summary cards, and export audit logs' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token (HS256 JWT) returned by login/OTP/register/refresh endpoints.',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              details: { nullable: true },
            },
          },
          requestId: { type: 'string', example: '550e8400-e29b-41d4-a716-446655440000' },
        },
      },
      AuthUser: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
          name: { type: 'string', example: 'Ravi Patel' },
          role: { type: 'string', enum: ROLE_VALUES, example: 'CUSTOMER' },
          permissions: {
            type: 'array',
            items: { type: 'string', enum: PERMISSION_VALUES },
            example: [],
          },
          customerId: { type: 'string', nullable: true, example: 'CUS-000001' },
          email: { type: 'string', nullable: true, example: 'ravi@example.com' },
          mustChangePassword: { type: 'boolean', example: false },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
          name: { type: 'string', example: 'Sales User' },
          role: { type: 'string', enum: ROLE_VALUES, example: 'SALES' },
          loginId: { type: 'string', nullable: true, example: 'sales01' },
          customerId: { type: 'string', nullable: true, example: null },
          mobile: { type: 'string', example: '+919876543210' },
          email: { type: 'string', nullable: true, example: 'sales01@araanto.com' },
          loginMethod: { type: 'string', enum: LOGIN_METHOD_VALUES, example: 'PASSWORD' },
          permissions: {
            type: 'array',
            items: { type: 'string', enum: PERMISSION_VALUES },
            example: [],
          },
          status: { type: 'string', enum: USER_STATUS_VALUES, example: 'ACTIVE' },
          mustChangePassword: { type: 'boolean', example: false },
          lastLoginAt: { type: 'string', format: 'date-time', nullable: true },
          createdBy: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      LoginSuccessData: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/AuthUser' },
          accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
          dashboard: {
            type: 'string',
            enum: ['super_admin', 'admin', 'sales', 'engineer', 'customer', 'accountant'],
            example: 'admin',
          },
          refreshToken: {
            type: 'string',
            description: 'Returned only when X-Client-Type: mobile',
            example: 'a1b2c3d4...',
          },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 42 },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          totalPages: { type: 'integer', example: 3 },
        },
      },
    },
  },
  paths: {
    '/api/v1/health': {
      get: {
        tags: ['Health'],
        summary: 'API v1 Health Check',
        responses: {
          200: {
            description: 'Service is healthy',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'Service is healthy',
                  data: { status: 'ok' },
                },
              },
            },
          },
        },
      },
    },
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Basic Health Check',
        responses: {
          200: {
            description: 'Service is running',
            content: {
              'application/json': {
                example: { status: 'ok' },
              },
            },
          },
        },
      },
    },

    // ================= AUTH - PUBLIC =================
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Password login (loginId, email, customerId, or mobile)',
        description:
          'Authenticates PASSWORD-method users using `loginId`, `email`, `customerId`, or `mobile` (e.g. `superadmin`, `superadmin@araanto.com`, `CUS-000001`, or `9876543210`). Returns `{ otpRequired: true, challengeToken }` for CUSTOMER when `CUSTOMER_LOGIN_OTP_REQUIRED=true`. Locks account for `LOGIN_LOCK_MINUTES` after `LOGIN_MAX_FAILED` failures.',
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['identifier', 'password'],
                additionalProperties: false,
                properties: {
                  identifier: { type: 'string', example: 'superadmin' },
                  password: { type: 'string', example: 'SuperAdmin123!' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful or 2FA OTP required',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Login successful' },
                    data: { $ref: '#/components/schemas/LoginSuccessData' },
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid credentials', 'INVALID_CREDENTIALS', 'Invalid credentials'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse(
            'Account locked or rate limited',
            'ACCOUNT_LOCKED',
            'Account temporarily locked due to too many failed attempts'
          ),
        },
      },
    },
    '/api/v1/auth/otp/request': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Request login OTP (ENGINEER, or SALES with OTP method)',
        description:
          'Always returns a generic success message to prevent user enumeration. Sends OTP via WhatsApp (OpenWA-OTP) only for active OTP-method accounts.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Generic OTP request acknowledgement',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'If the mobile number is eligible, an OTP has been sent',
                  data: null,
                },
              },
            },
          },
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse('Cooldown or hourly OTP limit reached', 'OTP_LIMIT_REACHED', 'Please wait before requesting another OTP'),
          503: errorResponse('WhatsApp/SMS delivery failed', 'SMS_SEND_FAILED', 'Failed to send OTP on WhatsApp'),
        },
      },
    },
    '/api/v1/auth/otp/verify': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Verify login OTP and issue tokens',
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile', 'otp'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                  otp: { type: 'string', example: '123456' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Login successful' },
                    data: { $ref: '#/components/schemas/LoginSuccessData' },
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid or expired OTP', 'OTP_INVALID', 'Invalid OTP'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse('Too many attempts', 'RATE_LIMITED', 'Too many authentication attempts, please try again later'),
        },
      },
    },
    '/api/v1/auth/customer/verify-2fa': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Complete customer login 2FA OTP verification',
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['challengeToken', 'otp'],
                additionalProperties: false,
                properties: {
                  challengeToken: { type: 'string', example: '<5m-challenge-jwt>' },
                  otp: { type: 'string', example: '123456' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: '2FA verified and tokens issued',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Login successful' },
                    data: { $ref: '#/components/schemas/LoginSuccessData' },
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid token or OTP', 'OTP_INVALID', 'Invalid OTP'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        },
      },
    },
    '/api/v1/auth/register/request-otp': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Request OTP for customer self-registration',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                  email: { type: 'string', format: 'email', example: 'customer@example.com' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Registration OTP sent',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'OTP sent for registration verification',
                  data: null,
                },
              },
            },
          },
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse('OTP limit reached', 'OTP_LIMIT_REACHED', 'Please wait before requesting another OTP'),
          503: errorResponse('WhatsApp/SMS delivery failed', 'SMS_SEND_FAILED', 'Failed to send OTP on WhatsApp'),
        },
      },
    },
    '/api/v1/auth/register/verify': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Verify OTP and register a new CUSTOMER (mobile + email binding)',
        description:
          'Creates a CUSTOMER with auto-generated `customerId` (`CUS-000001`). Enforces strict mobile+email binding: returns `409 DUPLICATE_RESOURCE` if mobile matches with a different email, email matches with a different mobile, or both already exist. Client cannot send `role`, `status`, or `permissions`.',
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile', 'email', 'otp', 'name', 'password'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                  email: { type: 'string', format: 'email', example: 'customer@example.com' },
                  otp: { type: 'string', example: '123456' },
                  name: { type: 'string', example: 'Ravi Patel' },
                  password: { type: 'string', example: 'Password1' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Customer registered and tokens issued',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Customer registered successfully' },
                    data: { $ref: '#/components/schemas/LoginSuccessData' },
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid or expired OTP', 'OTP_INVALID', 'Invalid OTP'),
          409: errorResponse(
            'Mobile or email binding conflict',
            'DUPLICATE_RESOURCE',
            'Mobile number is already registered with a different email address'
          ),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        },
      },
    },
    '/api/v1/auth/forgot-password/request-otp': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Request password reset OTP (SALES, ACCOUNTANT, CUSTOMER)',
        description:
          'Only active PASSWORD-method SALES, ACCOUNTANT, and CUSTOMER accounts receive an OTP. Response is always generic.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Generic OTP request acknowledgement',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'If the mobile number is eligible, a reset OTP has been sent',
                  data: null,
                },
              },
            },
          },
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse('OTP limit reached', 'OTP_LIMIT_REACHED', 'Please wait before requesting another OTP'),
          503: errorResponse('WhatsApp/SMS delivery failed', 'SMS_SEND_FAILED', 'Failed to send OTP on WhatsApp'),
        },
      },
    },
    '/api/v1/auth/forgot-password/reset': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Reset password using OTP',
        description: 'Verifies OTP, updates password, increments `tokenVersion`, and revokes all sessions.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile', 'otp', 'newPassword'],
                additionalProperties: false,
                properties: {
                  mobile: { type: 'string', example: '9876543210' },
                  otp: { type: 'string', example: '123456' },
                  newPassword: { type: 'string', example: 'NewPassword1' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Password reset successfully',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'Password reset successfully',
                  data: null,
                },
              },
            },
          },
          401: errorResponse('Invalid or expired OTP', 'OTP_INVALID', 'Invalid OTP'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth - Public'],
        summary: 'Rotate refresh token and get new access token',
        description:
          'Reads refresh token from `refreshToken` httpOnly cookie (web) or JSON body (mobile). Reusing a rotated refresh token revokes the entire session family.',
        parameters: [clientTypeHeader],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  refreshToken: { type: 'string', example: '<hex-refresh-token>' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Token refreshed',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'Token refreshed',
                  data: {
                    accessToken: '<new-jwt>',
                    refreshToken: '<new-hex-token-mobile-only>',
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid, expired, or reused refresh token', 'TOKEN_INVALID', 'Invalid or expired refresh token'),
        },
      },
    },

    // ================= AUTH - AUTHENTICATED =================
    '/api/v1/auth/me': {
      get: {
        tags: ['Auth - Authenticated'],
        summary: 'Get current authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Current user profile',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Current user profile' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/AuthUser' },
                      },
                    },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized', 'AUTH_REQUIRED', 'Authentication required'),
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth - Authenticated'],
        summary: 'Logout from current device session',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Logged out successfully',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'Logged out successfully',
                  data: null,
                },
              },
            },
          },
          401: errorResponse('Unauthorized', 'AUTH_REQUIRED', 'Authentication required'),
        },
      },
    },
    '/api/v1/auth/logout-all': {
      post: {
        tags: ['Auth - Authenticated'],
        summary: 'Logout from all devices',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Logged out from all devices',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'Logged out from all devices',
                  data: null,
                },
              },
            },
          },
          401: errorResponse('Unauthorized', 'AUTH_REQUIRED', 'Authentication required'),
          403: errorResponse('Password change required', 'PASSWORD_CHANGE_REQUIRED', 'Password change is required before accessing this resource'),
        },
      },
    },
    '/api/v1/auth/change-password': {
      post: {
        tags: ['Auth - Authenticated'],
        summary: 'Change current user password',
        description:
          'Revokes all existing sessions, clears `mustChangePassword`, and issues one fresh session for the current device.',
        security: [{ bearerAuth: [] }],
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                additionalProperties: false,
                properties: {
                  currentPassword: { type: 'string', example: 'OldPassword1' },
                  newPassword: { type: 'string', example: 'NewPassword2' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Password changed successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Password changed successfully' },
                    data: { $ref: '#/components/schemas/LoginSuccessData' },
                  },
                },
              },
            },
          },
          401: errorResponse('Current password incorrect', 'INVALID_CREDENTIALS', 'Current password is incorrect'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        },
      },
    },

    // ================= USERS MANAGEMENT =================
    '/api/v1/users': {
      post: {
        tags: ['Users Management'],
        summary: 'Create a new user account',
        description:
          'SUPER_ADMIN can create ADMIN, SALES, ENGINEER, ACCOUNTANT, CUSTOMER. ADMIN (with `users.manage`) can create SALES, ENGINEER, ACCOUNTANT, CUSTOMER. Enforces mobile+email binding and permission delegation rules.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'role', 'mobile'],
                additionalProperties: false,
                properties: {
                  name: { type: 'string', example: 'Sales Rep' },
                  role: {
                    type: 'string',
                    enum: ['ADMIN', 'SALES', 'ENGINEER', 'CUSTOMER', 'ACCOUNTANT'],
                    example: 'SALES',
                  },
                  mobile: { type: 'string', example: '9876543210' },
                  email: { type: 'string', format: 'email', example: 'sales01@araanto.com' },
                  loginId: { type: 'string', example: 'sales01' },
                  password: { type: 'string', example: 'Password1' },
                  loginMethod: { type: 'string', enum: LOGIN_METHOD_VALUES, example: 'PASSWORD' },
                  permissions: {
                    type: 'array',
                    items: { type: 'string', enum: PERMISSION_VALUES },
                    example: [],
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'User created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'User created successfully' },
                    data: {
                      type: 'object',
                      properties: { user: { $ref: '#/components/schemas/User' } },
                    },
                  },
                },
              },
            },
          },
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
          409: errorResponse('Duplicate loginId, mobile, or email binding conflict', 'DUPLICATE_RESOURCE', 'Mobile number is already registered with a different email address'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        },
      },
      get: {
        tags: ['Users Management'],
        summary: 'List users with filters and pagination',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'role', schema: { type: 'string', enum: ROLE_VALUES } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: USER_STATUS_VALUES } },
          { in: 'query', name: 'search', schema: { type: 'string' }, description: 'Matches name, loginId, customerId, mobile, or email' },
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          200: {
            description: 'Users fetched',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Users fetched successfully' },
                    data: {
                      type: 'object',
                      properties: {
                        users: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                      },
                    },
                    meta: { $ref: '#/components/schemas/PaginationMeta' },
                  },
                },
              },
            },
          },
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
        },
      },
    },
    '/api/v1/users/{id}': {
      get: {
        tags: ['Users Management'],
        summary: 'Get user by ID',
        description: 'ADMIN receives `404` when requesting SUPER_ADMIN or another ADMIN.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' }, example: '65f1a2b3c4d5e6f7a8b9c0d1' },
        ],
        responses: {
          200: {
            description: 'User fetched',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'User fetched successfully' },
                    data: {
                      type: 'object',
                      properties: { user: { $ref: '#/components/schemas/User' } },
                    },
                  },
                },
              },
            },
          },
          400: errorResponse('Invalid ObjectId', 'INVALID_ID', 'Invalid user ID'),
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
          404: errorResponse('User not found', 'NOT_FOUND', 'User not found'),
        },
      },
    },
    '/api/v1/users/{id}/status': {
      patch: {
        tags: ['Users Management'],
        summary: 'Activate or deactivate a user account',
        description:
          'Users cannot deactivate themselves. The last active SUPER_ADMIN cannot be deactivated. Deactivating revokes all sessions immediately.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                additionalProperties: false,
                properties: {
                  status: { type: 'string', enum: USER_STATUS_VALUES, example: 'INACTIVE' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User status updated' },
          400: errorResponse('Invalid ObjectId', 'INVALID_ID', 'Invalid user ID'),
          403: errorResponse('Forbidden', 'FORBIDDEN', 'You cannot deactivate your own account'),
          404: errorResponse('User not found', 'NOT_FOUND', 'User not found'),
        },
      },
    },
    '/api/v1/users/{id}/role': {
      patch: {
        tags: ['Users Management'],
        summary: 'Change user role (SUPER_ADMIN only)',
        description:
          'Changes role of a non-SUPER_ADMIN user (ADMIN, SALES, ENGINEER, CUSTOMER, ACCOUNTANT), applies default role permissions (or custom permissions if provided), updates loginMethod default, revokes all active sessions, and logs an audit entry.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['role'],
                properties: {
                  role: {
                    type: 'string',
                    enum: ['ADMIN', 'SALES', 'ENGINEER', 'CUSTOMER', 'ACCOUNTANT'],
                    example: 'ENGINEER',
                  },
                  permissions: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Optional custom permissions override; defaults to role defaults when omitted',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User role updated successfully' },
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Only SUPER_ADMIN can change user roles'),
          404: errorResponse('Not found', 'NOT_FOUND', 'User not found'),
        },
      },
    },
    '/api/v1/users/{id}/permissions': {
      patch: {
        tags: ['Users Management'],
        summary: 'Update user permissions',
        description:
          'Users cannot edit their own permissions and cannot grant permissions they do not hold.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['permissions'],
                additionalProperties: false,
                properties: {
                  permissions: {
                    type: 'array',
                    items: { type: 'string', enum: PERMISSION_VALUES },
                    example: ['finance.view'],
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User permissions updated' },
          400: errorResponse('Invalid ObjectId', 'INVALID_ID', 'Invalid user ID'),
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
          404: errorResponse('User not found', 'NOT_FOUND', 'User not found'),
        },
      },
    },
    '/api/v1/users/{id}/login-method': {
      patch: {
        tags: ['Users Management'],
        summary: 'Switch login method (SALES accounts only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['loginMethod'],
                additionalProperties: false,
                properties: {
                  loginMethod: { type: 'string', enum: LOGIN_METHOD_VALUES, example: 'OTP' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User login method updated' },
          400: errorResponse('Invalid ObjectId', 'INVALID_ID', 'Invalid user ID'),
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
          404: errorResponse('User not found', 'NOT_FOUND', 'User not found'),
          422: errorResponse('Not a SALES account', 'VALIDATION_ERROR', 'Login method can only be changed for SALES accounts'),
        },
      },
    },
    '/api/v1/users/{id}/reset-password': {
      post: {
        tags: ['Users Management'],
        summary: 'Admin password reset (sets mustChangePassword=true)',
        description:
          'Sets a temporary password, marks `mustChangePassword=true`, increments `tokenVersion`, and revokes all sessions.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['temporaryPassword'],
                additionalProperties: false,
                properties: {
                  temporaryPassword: { type: 'string', example: 'TempPassword1' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Password reset; user must change password on next login',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'User password reset; user must change password on next login',
                  data: null,
                },
              },
            },
          },
          400: errorResponse('Invalid ObjectId', 'INVALID_ID', 'Invalid user ID'),
          403: errorResponse('Forbidden', 'FORBIDDEN', 'Forbidden'),
          404: errorResponse('User not found', 'NOT_FOUND', 'User not found'),
        },
      },
    },

    // ================= MODULE 4.2: CATALOG - PUBLIC =================
    '/api/v1/catalog/categories': {
      get: {
        tags: ['Catalog - Public'],
        summary: 'List active product categories',
        responses: { 200: { description: 'Active categories fetched' } },
      },
    },
    '/api/v1/catalog/products': {
      get: {
        tags: ['Catalog - Public'],
        summary: 'Browse & search published products',
        parameters: [
          { in: 'query', name: 'category', schema: { type: 'string' }, description: 'Category slug' },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 12, maximum: 50 } },
          { in: 'query', name: 'sort', schema: { type: 'string', enum: ['sortOrder', 'name', '-createdAt'], default: 'sortOrder' } },
        ],
        responses: { 200: { description: 'Published products fetched (price shown only when showPrice=true)' } },
      },
    },
    '/api/v1/catalog/products/{slug}': {
      get: {
        tags: ['Catalog - Public'],
        summary: 'Get published product details by slug',
        parameters: [{ in: 'path', name: 'slug', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Product details fetched' },
          404: errorResponse('Product not found or hidden', 'NOT_FOUND', 'Product not found'),
        },
      },
    },
    '/api/v1/catalog/enquiries': {
      post: {
        tags: ['Catalog - Public'],
        summary: 'Submit product enquiry from website/app (auth optional)',
        parameters: [clientTypeHeader],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'mobile'],
                properties: {
                  productId: { type: 'string' },
                  name: { type: 'string', example: 'Amit Patel' },
                  mobile: { type: 'string', example: '9876543210' },
                  email: { type: 'string', format: 'email' },
                  city: { type: 'string', example: 'Ahmedabad' },
                  message: { type: 'string', example: 'Need quotation' },
                  quantity: { type: 'integer', minimum: 1, maximum: 1000, default: 1 },
                  website: { type: 'string', example: '', description: 'Honeypot field - leave empty' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Enquiry submitted (returns enquiryNo)' },
          401: errorResponse('Invalid/expired Bearer token', 'TOKEN_INVALID', 'Invalid token'),
          404: errorResponse('Product not found or hidden', 'NOT_FOUND', 'Product not found'),
          422: errorResponse('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
          429: errorResponse('Rate limit reached', 'RATE_LIMITED', 'Too many enquiries submitted'),
        },
      },
    },

    // ================= MODULE 4.2: CATEGORIES MANAGEMENT =================
    '/api/v1/categories': {
      post: {
        tags: ['Categories Management'],
        summary: 'Create product category',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Water Purifiers' },
                  description: { type: 'string' },
                  sortOrder: { type: 'integer', default: 0 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Category created' }, 409: errorResponse('Duplicate category', 'DUPLICATE_RESOURCE', 'Category name already exists') },
      },
      get: {
        tags: ['Categories Management'],
        summary: 'List all categories (active and inactive)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Categories fetched' } },
      },
    },
    '/api/v1/categories/{id}': {
      patch: {
        tags: ['Categories Management'],
        summary: 'Update category (including isActive)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Category updated' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Category not found') },
      },
    },

    // ================= MODULE 4.2: PRODUCTS MANAGEMENT =================
    '/api/v1/products': {
      post: {
        tags: ['Products Management'],
        summary: 'Create draft product',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'categoryId'],
                additionalProperties: false,
                properties: {
                  name: { type: 'string', example: 'HD Dome CCTV Camera' },
                  categoryId: { type: 'string', example: '69c92a4c1b2c3d4e5f6a7b8c' },
                  shortDescription: { type: 'string', example: '2MP Full HD indoor dome camera' },
                  description: { type: 'string', example: 'Night vision HD dome camera suitable for offices and shops.' },
                  brand: { type: 'string', example: 'Araanto' },
                  model: { type: 'string', example: 'AR-D200' },
                  specifications: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['label', 'value'],
                      properties: {
                        label: { type: 'string', example: 'Resolution' },
                        value: { type: 'string', example: '1080p' },
                      },
                    },
                  },
                  price: { type: 'number', nullable: true, example: 2500 },
                  showPrice: { type: 'boolean', example: true },
                  sortOrder: { type: 'integer', example: 1 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Product created' },
          422: { description: 'Validation error' },
        },
      },
      get: {
        tags: ['Products Management'],
        summary: 'List all products (management)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['DRAFT', 'PUBLISHED', 'INACTIVE'] } },
          { in: 'query', name: 'categoryId', schema: { type: 'string' } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Products fetched' } },
      },
    },
    '/api/v1/products/{id}': {
      get: {
        tags: ['Products Management'],
        summary: 'Get product by ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Product fetched' } },
      },
      patch: {
        tags: ['Products Management'],
        summary: 'Update product details',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Product updated' } },
      },
    },
    '/api/v1/products/{id}/status': {
      patch: {
        tags: ['Products Management'],
        summary: 'Change product status (DRAFT/PUBLISHED/INACTIVE)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Status updated' },
          409: errorResponse('Cannot publish without image or active category', 'INVALID_STATUS_CHANGE', 'Product must have at least one image before publishing'),
        },
      },
    },
    '/api/v1/products/{id}/images': {
      post: {
        tags: ['Products Management'],
        summary: 'Upload product images (multipart field: images)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  images: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Images uploaded & converted to WEBP' },
          409: errorResponse('Image limit reached', 'IMAGE_LIMIT_REACHED', 'A product can have at most 8 images'),
          413: errorResponse('File too large', 'FILE_TOO_LARGE', 'Image exceeds maximum size'),
          415: errorResponse('Unsupported file type', 'UNSUPPORTED_FILE_TYPE', 'Only JPEG, PNG, and WEBP are allowed'),
        },
      },
    },
    '/api/v1/products/{id}/images/{imageId}': {
      patch: {
        tags: ['Products Management'],
        summary: 'Update image alt, sortOrder, or isPrimary',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'imageId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Image updated' } },
      },
      delete: {
        tags: ['Products Management'],
        summary: 'Delete product image and files',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'imageId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Image deleted' } },
      },
    },

    // ================= MODULE 4.2: ENQUIRIES MANAGEMENT =================
    '/api/v1/enquiries': {
      get: {
        tags: ['Enquiries Management'],
        summary: 'List enquiries (enquiry.manage sees all; SALES sees assigned only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['NEW', 'CONTACTED', 'CONVERTED', 'CLOSED'] } },
          { in: 'query', name: 'assignedTo', schema: { type: 'string' } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'to', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Enquiries fetched' } },
      },
    },
    '/api/v1/enquiries/{id}': {
      get: {
        tags: ['Enquiries Management'],
        summary: 'Get enquiry by ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Enquiry fetched' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Enquiry not found') },
      },
    },
    '/api/v1/enquiries/{id}/assign': {
      patch: {
        tags: ['Enquiries Management'],
        summary: 'Assign enquiry to active SALES user (enquiry.manage only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Enquiry assigned' } },
      },
    },
    '/api/v1/enquiries/{id}/status': {
      patch: {
        tags: ['Enquiries Management'],
        summary: 'Update enquiry status (NEW -> CONTACTED|CLOSED -> CONVERTED|CLOSED)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Enquiry status updated' }, 409: errorResponse('Invalid transition', 'INVALID_STATUS_CHANGE', 'Invalid status transition') },
      },
    },

    // ================= MODULE 4.3: CUSTOMERS MANAGEMENT =================
    '/api/v1/customers': {
      post: {
        tags: ['Customers Management'],
        summary: 'Create a customer (SALES or customer.manage)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['name', 'mobile'],
                properties: {
                  name: { type: 'string', example: 'Rajesh Patel' },
                  mobile: { type: 'string', example: '9876543211' },
                  companyName: { type: 'string', example: 'Patel Enterprises' },
                  contactPerson: { type: 'string', example: 'Rajesh Patel' },
                  alternateMobile: { type: 'string', example: '9876543212' },
                  email: { type: 'string', format: 'email', example: 'rajesh@example.com' },
                  address: {
                    type: 'string',
                    description: 'Optional JSON string for address array (or single object)',
                    example: '[{"line1":"Shop 12, CG Road","city":"Ahmedabad","state":"Gujarat","pincode":"380009"}]',
                  },
                  gstNumber: { type: 'string', example: '24ABCDE1234F1Z5' },
                  notes: { type: 'string', example: 'Regular commercial customer' },
                  profilePhoto: { type: 'string', format: 'binary', description: 'Optional profile photo (JPG, PNG, or WEBP)' },
                },
              },
            },
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'mobile'],
                additionalProperties: false,
                properties: {
                  name: { type: 'string', example: 'Rajesh Patel' },
                  mobile: { type: 'string', example: '9876543211' },
                  companyName: { type: 'string', example: 'Patel Enterprises' },
                  contactPerson: { type: 'string', example: 'Rajesh Patel' },
                  alternateMobile: { type: 'string', example: '9876543212' },
                  email: { type: 'string', format: 'email', example: 'rajesh@example.com' },
                  address: {
                    type: 'array',
                    description: 'Address array (single object also accepted for backward compatibility)',
                    items: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        line1: { type: 'string', example: 'Shop 12, CG Road' },
                        line2: { type: 'string', example: 'Near Navrangpura' },
                        area: { type: 'string', example: 'Navrangpura' },
                        city: { type: 'string', example: 'Ahmedabad' },
                        state: { type: 'string', example: 'Gujarat' },
                        pincode: { type: 'string', example: '380009' },
                      },
                    },
                  },
                  gstNumber: { type: 'string', example: '24ABCDE1234F1Z5' },
                  profilePhoto: { type: 'string', nullable: true, description: 'Optional profile photo URL or base64 data URI' },
                  notes: { type: 'string', example: 'Regular commercial customer' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Customer created' },
          409: errorResponse('Duplicate mobile/email', 'DUPLICATE_RESOURCE', 'Mobile number is already registered'),
          422: { description: 'Validation error' },
        },
      },
      get: {
        tags: ['Customers Management'],
        summary: 'List & search customers (aggregation across User + CustomerProfile)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'customerType', schema: { type: 'string', enum: ['NEW', 'REGISTERED', 'UNCLASSIFIED'] } },
          { in: 'query', name: 'source', schema: { type: 'string', enum: ['SALES', 'SELF', 'ADMIN'] } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } },
          { in: 'query', name: 'city', schema: { type: 'string' } },
          { in: 'query', name: 'createdBy', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'to', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20, maximum: 100 } },
          { in: 'query', name: 'sort', schema: { type: 'string', enum: ['name', '-createdAt'], default: '-createdAt' } },
        ],
        responses: { 200: { description: 'Customers fetched' } },
      },
    },
    '/api/v1/customers/summary': {
      get: {
        tags: ['Customers Management'],
        summary: 'Customer counts by type, source, and status',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Summary fetched' } },
      },
    },
    '/api/v1/customers/{id}': {
      get: {
        tags: ['Customers Management'],
        summary: 'Get customer details by User ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Customer fetched' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Customer not found') },
      },
      put: {
        tags: ['Customers Management'],
        summary: 'Update customer profile fields, name, and optional profile photo (multipart or JSON)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', example: 'Rajesh Patel' },
                  companyName: { type: 'string', example: 'Patel Enterprises' },
                  contactPerson: { type: 'string', example: 'Rajesh Patel' },
                  alternateMobile: { type: 'string', example: '9876543212' },
                  email: { type: 'string', format: 'email', example: 'rajesh@example.com' },
                  address: {
                    type: 'string',
                    description: 'Optional JSON string for address array (or single object)',
                    example: '[{"line1":"Shop 12, CG Road","city":"Ahmedabad","state":"Gujarat","pincode":"380009"}]',
                  },
                  gstNumber: { type: 'string', example: '24ABCDE1234F1Z5' },
                  notes: { type: 'string', example: 'Updated notes' },
                  profilePhoto: { type: 'string', format: 'binary', description: 'Optional new profile photo (JPG, PNG, or WEBP)' },
                },
              },
            },
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  name: { type: 'string', example: 'Rajesh Patel' },
                  companyName: { type: 'string', example: 'Patel Enterprises' },
                  contactPerson: { type: 'string', example: 'Rajesh Patel' },
                  alternateMobile: { type: 'string', example: '9876543212' },
                  email: { type: 'string', format: 'email', example: 'rajesh@example.com' },
                  address: {
                    type: 'array',
                    description: 'Address array (single object also accepted for backward compatibility)',
                    items: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        line1: { type: 'string', example: 'Shop 12, CG Road' },
                        line2: { type: 'string', example: 'Near Navrangpura' },
                        area: { type: 'string', example: 'Navrangpura' },
                        city: { type: 'string', example: 'Ahmedabad' },
                        state: { type: 'string', example: 'Gujarat' },
                        pincode: { type: 'string', example: '380009' },
                      },
                    },
                  },
                  gstNumber: { type: 'string', example: '24ABCDE1234F1Z5' },
                  profilePhoto: { type: 'string', nullable: true, description: 'Photo URL or null to remove' },
                  notes: { type: 'string', example: 'Updated notes' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Customer updated' },
          404: errorResponse('Not found', 'NOT_FOUND', 'Customer not found'),
          422: { description: 'Validation error' },
        },
      },
      patch: {
        tags: ['Customers Management'],
        summary: 'Update customer profile fields, name, and optional profile photo',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Customer updated' } },
      },
    },
    '/api/v1/customers/{id}/type': {
      patch: {
        tags: ['Customers Management'],
        summary: 'Set customerType (NEW | REGISTERED | null) - customer.manage only',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerType'],
                properties: {
                  customerType: { type: 'string', enum: ['NEW', 'REGISTERED'], nullable: true, example: 'REGISTERED' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Customer type updated' } },
      },
    },
    '/api/v1/customers/{id}/mobile': {
      patch: {
        tags: ['Customers Management'],
        summary: 'Update customer mobile (revokes all sessions) - customer.manage only',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile'],
                properties: {
                  mobile: { type: 'string', example: '9876543299' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Customer mobile updated' }, 409: errorResponse('Duplicate mobile', 'DUPLICATE_RESOURCE', 'Mobile number is already registered') },
      },
    },
    '/api/v1/customers/{id}/status': {
      patch: {
        tags: ['Customers Management'],
        summary: 'Activate/deactivate customer - customer.manage only',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], example: 'ACTIVE' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Customer status updated' } },
      },
    },
    '/api/v1/customers/{id}/history': {
      get: {
        tags: ['Customers Management'],
        summary: 'Get customer history by section',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'section', schema: { type: 'string', example: 'registration' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'History fetched (reserved sections return available:false)' } },
      },
    },
    '/api/v1/me/customer-profile': {
      get: {
        tags: ['Customer Self Profile'],
        summary: 'Get logged-in customer own profile (excludes internal fields)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Profile fetched' } },
      },
      patch: {
        tags: ['Customer Self Profile'],
        summary: 'Update logged-in customer own profile',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Profile updated' } },
      },
    },
    '/api/v1/me/mobile/request-otp': {
      post: {
        tags: ['Customer Self Profile'],
        summary: 'Request OTP to change logged-in customer mobile number',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile'],
                properties: {
                  mobile: { type: 'string', example: '9876543299' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'OTP sent to new mobile number' },
          409: errorResponse('Duplicate mobile', 'DUPLICATE_RESOURCE', 'Mobile number is already registered'),
          422: { description: 'Validation error' },
        },
      },
    },
    '/api/v1/me/mobile/verify': {
      post: {
        tags: ['Customer Self Profile'],
        summary: 'Verify OTP and update logged-in customer mobile number',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['mobile', 'otp'],
                properties: {
                  mobile: { type: 'string', example: '9876543299' },
                  otp: { type: 'string', example: '123456' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Mobile number updated successfully' },
          401: { description: 'Invalid or expired OTP' },
          409: errorResponse('Duplicate mobile', 'DUPLICATE_RESOURCE', 'Mobile number is already registered'),
        },
      },
    },

    // ================= MODULE 4.10: SALES MANAGEMENT =================
    '/api/v1/sales': {
      post: {
        tags: ['Sales Management'],
        summary: 'Create a draft sale (supports Idempotency-Key header)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', schema: { type: 'string' }, example: 'sale-test-1' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'items'],
                additionalProperties: false,
                properties: {
                  customerId: { type: 'string', example: '69c92a4c1b2c3d4e5f6a7b8c' },
                  salesPersonId: { type: 'string', example: '69c92a4c1b2c3d4e5f6a7b8d' },
                  enquiryId: { type: 'string' },
                  saleDate: { type: 'string', format: 'date-time', example: '2026-12-30T10:00:00.000Z' },
                  items: {
                    type: 'array',
                    minItems: 1,
                    items: {
                      type: 'object',
                      required: ['quantity', 'ratePaise'],
                      additionalProperties: false,
                      properties: {
                        productId: { type: 'string' },
                        itemName: { type: 'string', example: 'HD Dome CCTV Camera' },
                        description: { type: 'string', example: '2MP indoor camera' },
                        quantity: { type: 'number', example: 2 },
                        ratePaise: { type: 'integer', example: 250000 },
                        discountPaise: { type: 'integer', example: 0 },
                      },
                    },
                  },
                  remarks: { type: 'string', example: 'Walk-in order' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Sale created' },
          422: { description: 'Validation error' },
        },
      },
      get: {
        tags: ['Sales Management'],
        summary: 'List sales with filters and search',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Sales fetched' } },
      },
    },
    '/api/v1/sales/{id}': {
      get: {
        tags: ['Sales Management'],
        summary: 'Get sale by ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale fetched' } },
      },
      patch: {
        tags: ['Sales Management'],
        summary: 'Edit draft or returned sale',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale updated' }, 409: errorResponse('Sale locked', 'SALE_LOCKED', 'Sale cannot be edited') },
      },
    },
    '/api/v1/sales/{id}/submit': {
      post: {
        tags: ['Sales Management'],
        summary: 'Submit sale for Admin review',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale submitted' } },
      },
    },
    '/api/v1/sales/{id}/review': {
      post: {
        tags: ['Sales Management'],
        summary: 'Review submitted sale (sales.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale reviewed' } },
      },
    },
    '/api/v1/sales/{id}/return': {
      post: {
        tags: ['Sales Management'],
        summary: 'Return submitted sale with reason (sales.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale returned' } },
      },
    },
    '/api/v1/sales/{id}/cancel': {
      post: {
        tags: ['Sales Management'],
        summary: 'Cancel sale',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Sale cancelled' } },
      },
    },
    '/api/v1/sales-activities': {
      post: {
        tags: ['Sales Management'],
        summary: 'Log a sales activity',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Activity created' } },
      },
      get: {
        tags: ['Sales Management'],
        summary: 'List sales activities',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Activities fetched' } },
      },
    },
    '/api/v1/sales-activities/follow-ups': {
      get: {
        tags: ['Sales Management'],
        summary: 'List follow-ups due today, overdue, or upcoming (IST)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'query', name: 'due', schema: { type: 'string', enum: ['today', 'overdue', 'upcoming'], default: 'today' } }],
        responses: { 200: { description: 'Follow-ups fetched' } },
      },
    },
    '/api/v1/sales-activities/{id}': {
      patch: {
        tags: ['Sales Management'],
        summary: 'Update activity (owner within 24h)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Activity updated' } },
      },
      delete: {
        tags: ['Sales Management'],
        summary: 'Soft delete activity (owner within 24h)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Activity deleted' } },
      },
    },
    '/api/v1/sales-activities/{id}/follow-up-done': {
      patch: {
        tags: ['Sales Management'],
        summary: 'Mark activity follow-up as done',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Follow-up marked done' } },
      },
    },
    '/api/v1/sales-reports/summary': {
      get: {
        tags: ['Sales Management'],
        summary: 'Sales summary report (SUBMITTED & REVIEWED totals)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Summary fetched' } },
      },
    },

    // ================= MODULE 4.4: COMPLAINTS =================
    '/api/v1/me/complaints': {
      post: {
        tags: ['Complaints - Customer'],
        summary: 'Raise a new complaint (multipart: title, description, location JSON, photos, audios, videos)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['location'],
                properties: {
                  title: { type: 'string', example: 'CCTV camera not working' },
                  description: {
                    type: 'string',
                    example: 'Camera 2 near main gate is showing black screen since morning',
                  },
                  location: {
                    type: 'string',
                    description: 'JSON string for location object (MANUAL, CURRENT, or PREVIOUS)',
                    example: '{"type":"MANUAL","addressText":"Mota Varachha, Surat, Gujarat","city":"Surat","pincode":"394101"}',
                  },
                  productId: { type: 'string', description: 'Optional product ObjectId' },
                  photos: { type: 'array', items: { type: 'string', format: 'binary' } },
                  audios: { type: 'array', items: { type: 'string', format: 'binary' } },
                  videos: { type: 'array', items: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Complaint submitted' } },
      },
      get: {
        tags: ['Complaints - Customer'],
        summary: 'List own complaints',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Complaints fetched' } },
      },
    },
    '/api/v1/me/complaints/locations': {
      get: {
        tags: ['Complaints - Customer'],
        summary: 'Get distinct recent complaint locations for PREVIOUS option',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Locations fetched' } },
      },
    },
    '/api/v1/me/complaints/{id}': {
      get: {
        tags: ['Complaints - Customer'],
        summary: 'Get own complaint details',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Complaint fetched' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Complaint not found') },
      },
    },
    '/api/v1/me/complaints/{id}/attachments': {
      post: {
        tags: ['Complaints - Customer'],
        summary: 'Add attachments while status is NEW',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Attachments added' }, 409: errorResponse('Locked', 'COMPLAINT_LOCKED', 'Complaint is locked') },
      },
    },
    '/api/v1/me/complaints/{id}/location': {
      patch: {
        tags: ['Complaints - Customer'],
        summary: 'Update complaint location while status is NEW',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Location updated' } },
      },
    },
    '/api/v1/me/complaints/{id}/cancel': {
      post: {
        tags: ['Complaints - Customer'],
        summary: 'Cancel own complaint while status is NEW',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Complaint cancelled' } },
      },
    },
    '/api/v1/complaints': {
      post: {
        tags: ['Complaints - Staff'],
        summary: 'Create complaint on behalf of a customer (ADMIN / SUPER_ADMIN with complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['customerId', 'location'],
                properties: {
                  customerId: {
                    type: 'string',
                    description: 'Target customer MongoDB User ID',
                    example: '6b34e6b0e2411ccb53237f8e',
                  },
                  title: { type: 'string', example: 'CCTV camera not working' },
                  description: {
                    type: 'string',
                    example: 'Camera 2 near main gate is showing black screen since morning',
                  },
                  location: {
                    type: 'string',
                    description: 'JSON string for location object (MANUAL, CURRENT, or PREVIOUS)',
                    example: '{"type":"MANUAL","addressText":"Mota Varachha, Surat, Gujarat","city":"Surat","pincode":"394101"}',
                  },
                  productId: { type: 'string', description: 'Optional product ObjectId' },
                  photos: { type: 'array', items: { type: 'string', format: 'binary' } },
                  audios: { type: 'array', items: { type: 'string', format: 'binary' } },
                  videos: { type: 'array', items: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Complaint created' },
          404: errorResponse('Not found', 'NOT_FOUND', 'Customer not found'),
          422: { description: 'Validation error' },
        },
      },
      get: {
        tags: ['Complaints - Staff'],
        summary: 'List complaints (default FIFO priority queue)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'status', schema: { type: 'string' } },
          { in: 'query', name: 'priority', schema: { type: 'string', enum: ['NORMAL', 'HIGH', 'URGENT'] } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'sort', schema: { type: 'string', enum: ['queue', '-createdAt'], default: 'queue' } },
        ],
        responses: { 200: { description: 'Complaints fetched' } },
      },
    },
    '/api/v1/complaints/summary': {
      get: {
        tags: ['Complaints - Staff'],
        summary: 'Complaint counts by status and priority',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Summary fetched' } },
      },
    },
    '/api/v1/complaints/{id}': {
      get: {
        tags: ['Complaints - Staff'],
        summary: 'Get complaint details with full activity log',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Complaint fetched' } },
      },
      patch: {
        tags: ['Complaints - Staff'],
        summary: 'Update complaint fields (ADMIN / SUPER_ADMIN with complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string', example: 'CCTV camera 2 issue updated' },
                  description: { type: 'string', example: 'Updated problem description for main gate camera' },
                  priority: { type: 'string', enum: ['NORMAL', 'HIGH', 'URGENT'], example: 'HIGH' },
                  serviceCategoryId: { type: 'string', nullable: true },
                  location: {
                    type: 'object',
                    properties: {
                      type: { type: 'string', enum: ['MANUAL', 'CURRENT', 'PREVIOUS'], example: 'MANUAL' },
                      addressText: { type: 'string', example: 'Mota Varachha, Surat, Gujarat' },
                      city: { type: 'string', example: 'Surat' },
                      pincode: { type: 'string', example: '394101' },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Complaint updated' },
          404: errorResponse('Not found', 'NOT_FOUND', 'Complaint not found'),
          422: { description: 'Validation error' },
        },
      },
      delete: {
        tags: ['Complaints - Staff'],
        summary: 'Delete complaint and its attachments (ADMIN / SUPER_ADMIN with complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Complaint deleted' },
          404: errorResponse('Not found', 'NOT_FOUND', 'Complaint not found'),
        },
      },
    },
    '/api/v1/complaints/{id}/review': {
      patch: {
        tags: ['Complaints - Staff'],
        summary: 'Move complaint NEW -> UNDER_REVIEW (complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Moved to review' } },
      },
    },
    '/api/v1/complaints/{id}/priority': {
      patch: {
        tags: ['Complaints - Staff'],
        summary: 'Update complaint priority with reason (complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Priority updated' } },
      },
    },
    '/api/v1/complaints/{id}/notes': {
      post: {
        tags: ['Complaints - Staff'],
        summary: 'Add internal note (complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Note added' } },
      },
    },
    '/api/v1/complaints/{id}/cancel': {
      post: {
        tags: ['Complaints - Staff'],
        summary: 'Cancel complaint with reason (complaint.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Complaint cancelled' } },
      },
    },
    '/api/v1/attachments/{complaintId}/{attachmentId}/url': {
      get: {
        tags: ['Complaints - Attachments'],
        summary: 'Generate short-lived HMAC-signed URL for private complaint attachment',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'complaintId', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'attachmentId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Complaint not found') },
      },
    },

    // ================= MODULE 4.5: LOCATIONS =================
    '/api/v1/me/locations': {
      get: {
        tags: ['Locations - Customer'],
        summary: 'List own saved locations (default first, then lastUsedAt desc)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Locations fetched' } },
      },
      post: {
        tags: ['Locations - Customer'],
        summary: 'Create a saved location (deduplicates within LOCATION_DUPLICATE_METERS or address+pincode)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Location saved' }, 409: errorResponse('Limit reached', 'LOCATION_LIMIT_REACHED', 'Maximum saved locations allowed') },
      },
    },
    '/api/v1/me/locations/{id}': {
      patch: {
        tags: ['Locations - Customer'],
        summary: 'Update saved location (does not alter past complaints)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Location updated' } },
      },
      delete: {
        tags: ['Locations - Customer'],
        summary: 'Soft delete saved location',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Location deleted' } },
      },
    },
    '/api/v1/me/locations/{id}/default': {
      patch: {
        tags: ['Locations - Customer'],
        summary: 'Set default saved location',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Default location updated' } },
      },
    },
    '/api/v1/customers/{customerId}/locations': {
      get: {
        tags: ['Locations - Staff'],
        summary: 'List customer saved locations (customer.manage or owning SALES)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'customerId', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Locations fetched' } },
      },
      post: {
        tags: ['Locations - Staff'],
        summary: 'Add saved location for customer (customer.manage or owning SALES)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'customerId', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Location saved' } },
      },
    },
    '/api/v1/customers/{customerId}/locations/{id}': {
      patch: {
        tags: ['Locations - Staff'],
        summary: 'Update customer saved location (customer.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'customerId', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Location updated' } },
      },
      delete: {
        tags: ['Locations - Staff'],
        summary: 'Soft delete customer saved location (customer.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'customerId', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Location deleted' } },
      },
    },

    // ================= MODULE 4.6: ASSIGNMENT & ENGINEER JOBS =================
    '/api/v1/engineers': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'List active engineers with workload counts',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Engineers fetched' } },
      },
    },
    '/api/v1/engineers/{id}/profile': {
      put: {
        tags: ['Assignments & Engineers'],
        summary: 'Save engineer area, city, and skills',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Profile saved' } },
      },
    },
    '/api/v1/engineers/{id}/workload': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'Get engineer workload counts',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Workload fetched' } },
      },
    },
    '/api/v1/engineers/{id}/calendar': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'Get engineer calendar grouped by IST date (max 62 days)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'from', required: true, schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'to', required: true, schema: { type: 'string', format: 'date-time' } },
        ],
        responses: { 200: { description: 'Calendar fetched' } },
      },
    },
    '/api/v1/assignments': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'List assignments with filters and needsReassignment flag',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Assignments fetched' } },
      },
    },
    '/api/v1/complaints/{id}/assignment': {
      put: {
        tags: ['Assignments & Engineers'],
        summary: 'Assign or change complaint engineers (optimistic assignmentVersion lock)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Assigned' }, 409: errorResponse('Conflict', 'ASSIGNMENT_CONFLICT', 'Assignment conflict detected') },
      },
      delete: {
        tags: ['Assignments & Engineers'],
        summary: 'Unassign all engineers (ASSIGNED -> UNDER_REVIEW)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Unassigned' } },
      },
    },
    '/api/v1/complaints/{id}/assignment-history': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'Get append-only assignment history',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'History fetched' } },
      },
    },
    '/api/v1/reassignment-requests': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'List engineer reassignment requests',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Requests fetched' } },
      },
    },
    '/api/v1/reassignment-requests/{requestId}': {
      patch: {
        tags: ['Assignments & Engineers'],
        summary: 'Approve or reject a reassignment request',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'requestId', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Request decided' } },
      },
    },
    '/api/v1/assignment-options': {
      get: {
        tags: ['Assignments & Engineers'],
        summary: 'List configurable assignment options',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Options fetched' } },
      },
      post: {
        tags: ['Assignments & Engineers'],
        summary: 'Create assignment option (max 5 active)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Option created' }, 409: errorResponse('Limit reached', 'OPTION_LIMIT_REACHED', 'Maximum 5 active options allowed') },
      },
    },
    '/api/v1/assignment-options/{id}': {
      patch: {
        tags: ['Assignments & Engineers'],
        summary: 'Update assignment option',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Option updated' } },
      },
    },
    '/api/v1/engineer/jobs': {
      get: {
        tags: ['Engineer Jobs'],
        summary: 'List assigned jobs for logged-in engineer',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Jobs fetched' } },
      },
    },
    '/api/v1/engineer/jobs/{id}': {
      get: {
        tags: ['Engineer Jobs'],
        summary: 'Get assigned job detail',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Job fetched' }, 404: errorResponse('Not found', 'NOT_FOUND', 'Job not found') },
      },
    },
    '/api/v1/engineer/jobs/{id}/start': {
      post: {
        tags: ['Engineer Jobs'],
        summary: 'Start assigned job (ASSIGNED -> IN_PROGRESS)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Job started' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/updates': {
      post: {
        tags: ['Engineer Jobs'],
        summary: 'Add service progress update',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Update added' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/complete': {
      post: {
        tags: ['Engineer Jobs'],
        summary: 'Complete job (lead engineer only; IN_PROGRESS -> COMPLETED)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Job completed' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/reassignment-request': {
      post: {
        tags: ['Engineer Jobs'],
        summary: 'Request reassignment for assigned job',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Request submitted' } },
      },
    },

    // ================= MODULE 4.16: TASKS & REMINDERS =================
    '/api/v1/tasks': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Admin task list with bucket (new|today|upcoming) and filters',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Tasks fetched' } },
      },
      post: {
        tags: ['Tasks & Reminders'],
        summary: 'Create a WORK task (task.manage)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'WORK task created' } },
      },
    },
    '/api/v1/tasks/counts': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Admin task counts (new, today, upcoming, overdue, pending)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Counts fetched' } },
      },
    },
    '/api/v1/tasks/history': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Admin task history',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'History fetched' } },
      },
    },
    '/api/v1/tasks/{id}': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Get task detail',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Task fetched' } },
      },
      patch: {
        tags: ['Tasks & Reminders'],
        summary: 'Update open task',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Task updated' }, 409: errorResponse('Locked', 'TASK_LOCKED', 'Task cannot be edited') },
      },
    },
    '/api/v1/engineer/tasks': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Engineer task list by bucket (new|today|upcoming)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Tasks fetched' } },
      },
    },
    '/api/v1/engineer/tasks/counts': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Engineer task counts',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Counts fetched' } },
      },
    },
    '/api/v1/engineer/tasks/history': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Engineer task history (including REASSIGNED entries)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'History fetched' } },
      },
    },
    '/api/v1/engineer/tasks/{id}': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Get task detail (marks seenAt once)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Task fetched' } },
      },
    },
    '/api/v1/service-categories': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'List service categories',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Categories fetched' } },
      },
      post: {
        tags: ['Tasks & Reminders'],
        summary: 'Create service category',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Category created' } },
      },
    },
    '/api/v1/service-categories/{id}': {
      patch: {
        tags: ['Tasks & Reminders'],
        summary: 'Update service category',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Category updated' } },
      },
    },
    '/api/v1/reminders': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'List reminders',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Reminders fetched' } },
      },
      post: {
        tags: ['Tasks & Reminders'],
        summary: 'Create CUSTOM or RULE reminder',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Reminder created' } },
      },
    },
    '/api/v1/reminders/{id}': {
      patch: {
        tags: ['Tasks & Reminders'],
        summary: 'Update reminder',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Reminder updated' } },
      },
    },
    '/api/v1/notifications': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'List own notifications',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Notifications fetched' } },
      },
    },
    '/api/v1/notifications/unread-count': {
      get: {
        tags: ['Tasks & Reminders'],
        summary: 'Get unread notification count',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Unread count fetched' } },
      },
    },
    '/api/v1/notifications/{id}/read': {
      patch: {
        tags: ['Tasks & Reminders'],
        summary: 'Mark notification as read',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Marked as read' } },
      },
    },
    '/api/v1/notifications/{id}/complete': {
      patch: {
        tags: ['Tasks & Reminders'],
        summary: 'Mark notification as complete',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Marked as complete' } },
      },
    },
    // ===================== MODULE 4.17: TICKET TIME & AGING =====================
    '/api/v1/tickets/aging': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'List tickets filtered by age (open or resolved)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'ageFrom', schema: { type: 'integer' } },
          { in: 'query', name: 'ageTo', schema: { type: 'integer' } },
          { in: 'query', name: 'agePreset', schema: { type: 'string', example: '0-1' } },
          { in: 'query', name: 'ageState', schema: { type: 'string', enum: ['open', 'resolved'], default: 'open' } },
          { in: 'query', name: 'sort', schema: { type: 'string', enum: ['oldest', 'newest'], default: 'oldest' } },
          { in: 'query', name: 'status', schema: { type: 'string' } },
          { in: 'query', name: 'priority', schema: { type: 'string' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Aging tickets fetched' } },
      },
    },
    '/api/v1/tickets/aging/summary': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'Get ticket counts per age preset bucket',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'ageState', schema: { type: 'string', enum: ['open', 'resolved'], default: 'open' } },
          { in: 'query', name: 'priority', schema: { type: 'string' } },
          { in: 'query', name: 'categoryId', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Aging summary fetched' } },
      },
    },
    '/api/v1/tickets/time-report': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'Get average/median response, service, and resolution times (IST, max 366 days)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'from', schema: { type: 'string', example: '2026-01-01' } },
          { in: 'query', name: 'to', schema: { type: 'string', example: '2026-01-31' } },
          { in: 'query', name: 'engineerId', schema: { type: 'string' } },
          { in: 'query', name: 'categoryId', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Time report fetched' } },
      },
    },
    '/api/v1/tickets/{id}/timeline': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'Get full chronological ticket timeline (Admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Timeline fetched' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/accept': {
      post: {
        tags: ['Ticket Time & Aging'],
        summary: 'Engineer accepts assigned job (requires ENABLE_ENGINEER_ACCEPT=true)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Job accepted (idempotent)' },
          403: { description: 'FEATURE_DISABLED' },
        },
      },
    },
    '/api/v1/engineer/jobs/{id}/visit': {
      post: {
        tags: ['Ticket Time & Aging'],
        summary: 'Engineer marks first arrival on site (idempotent)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Arrival recorded' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/timeline': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'Get ticket timeline for assigned job (Engineer)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Timeline fetched' } },
      },
    },
    '/api/v1/me/complaints/{id}/timeline': {
      get: {
        tags: ['Ticket Time & Aging'],
        summary: 'Get simplified customer ticket timeline',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Customer timeline fetched' } },
      },
    },
    // ===================== MODULE 4.18: CLOSURE, FEEDBACK & REVIEW =====================
    '/api/v1/me/complaints/{id}/close': {
      post: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Customer closes eligible COMPLETED ticket',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { remarks: { type: 'string', maxLength: 1000 } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Ticket closed' },
          403: { description: 'ADMIN_CLOSURE_REQUIRED or FEATURE_DISABLED' },
        },
      },
    },
    '/api/v1/me/complaints/{id}/reopen': {
      post: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Customer reopens ticket (if CUSTOMER_REOPEN_ENABLED=true and within window)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason'],
                properties: { reason: { type: 'string', minLength: 5, maxLength: 500 } },
              },
            },
          },
        },
        responses: { 200: { description: 'Ticket reopened' } },
      },
    },
    '/api/v1/tickets/pending-closure': {
      get: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'List COMPLETED tickets awaiting closure (Admin)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Pending closure tickets fetched' } },
      },
    },
    '/api/v1/tickets/{id}/close': {
      post: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Admin closes a COMPLETED ticket (remarks required)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['remarks'],
                properties: { remarks: { type: 'string', minLength: 1, maxLength: 1000 } },
              },
            },
          },
        },
        responses: { 200: { description: 'Ticket closed' } },
      },
    },
    '/api/v1/tickets/{id}/reopen': {
      post: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Admin reopens COMPLETED/CLOSED ticket (archives cycle, increments cycle)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason'],
                properties: { reason: { type: 'string', minLength: 5, maxLength: 500 } },
              },
            },
          },
        },
        responses: { 200: { description: 'Ticket reopened' } },
      },
    },
    '/api/v1/tickets/{id}/closure-control': {
      patch: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Toggle adminClosureRequired flag before CLOSED',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['adminClosureRequired'],
                properties: { adminClosureRequired: { type: 'boolean' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Closure control updated' } },
      },
    },
    '/api/v1/tickets/{id}/closure-history': {
      get: {
        tags: ['Ticket Closure & Reopen'],
        summary: 'Get closure history across cycles',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Closure history fetched' } },
      },
    },
    '/api/v1/me/complaints/{id}/feedback': {
      post: {
        tags: ['Feedback & Google Review'],
        summary: 'Customer submits feedback (once per cycle, always returns review URL)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['rating'],
                properties: {
                  rating: { type: 'integer', minimum: 1, maximum: 5 },
                  remarks: { type: 'string', maxLength: 1000 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Feedback submitted' },
          409: { description: 'DUPLICATE_RESOURCE' },
        },
      },
      get: {
        tags: ['Feedback & Google Review'],
        summary: 'Customer views own feedback and review URL for ticket',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Feedback fetched' } },
      },
    },
    '/api/v1/feedback': {
      get: {
        tags: ['Feedback & Google Review'],
        summary: 'List customer feedback (Admin, feedback.view)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'customerId', schema: { type: 'string' } },
          { in: 'query', name: 'engineerId', schema: { type: 'string' } },
          { in: 'query', name: 'categoryId', schema: { type: 'string' } },
          { in: 'query', name: 'rating', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { in: 'query', name: 'from', schema: { type: 'string', example: '2026-01-01' } },
          { in: 'query', name: 'to', schema: { type: 'string', example: '2026-01-31' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Feedback list fetched' } },
      },
    },
    '/api/v1/feedback/summary': {
      get: {
        tags: ['Feedback & Google Review'],
        summary: 'Get feedback summary, average, per-rating, by engineer/category, share count',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'from', schema: { type: 'string' } },
          { in: 'query', name: 'to', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Feedback summary fetched' } },
      },
    },
    '/api/v1/settings/google-review-url': {
      get: {
        tags: ['Feedback & Google Review'],
        summary: 'Get configured Google Review URL',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Google Review URL fetched' } },
      },
      put: {
        tags: ['Feedback & Google Review'],
        summary: 'Set Google Review URL (https + allowed Google host)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['url'],
                properties: { url: { type: 'string', example: 'https://g.page/r/araanto-review/review' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Google Review URL updated' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/review-link': {
      get: {
        tags: ['Feedback & Google Review'],
        summary: 'Engineer gets Google Review link & ready message after completion',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Review link fetched' },
          409: { description: 'REVIEW_LINK_NOT_CONFIGURED' },
        },
      },
    },
    '/api/v1/engineer/jobs/{id}/review-link/shared': {
      post: {
        tags: ['Feedback & Google Review'],
        summary: 'Record that engineer shared the Google Review link',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Share recorded' } },
      },
    },
    // ===================== MODULE 4.28: ASSET MANAGEMENT =====================
    '/api/v1/asset-categories': {
      get: {
        tags: ['Assets Management'],
        summary: 'List asset categories (asset.view)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Asset categories fetched' } },
      },
      post: {
        tags: ['Assets Management'],
        summary: 'Create asset category (asset.manage)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'CCTV' },
                  types: { type: 'array', items: { type: 'string' }, example: ['Dome', 'Bullet'] },
                  sortOrder: { type: 'integer', default: 0 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Asset category created' } },
      },
    },
    '/api/v1/asset-categories/{id}': {
      patch: {
        tags: ['Assets Management'],
        summary: 'Update asset category (asset.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Asset category updated' } },
      },
    },
    '/api/v1/assets': {
      post: {
        tags: ['Assets Management'],
        summary: 'Register asset against customer or completed WORK ticket (asset.manage)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'categoryId'],
                properties: {
                  customerId: { type: 'string' },
                  workTicketId: { type: 'string' },
                  name: { type: 'string', example: 'Main Gate Camera 2' },
                  categoryId: { type: 'string' },
                  type: { type: 'string', example: 'Bullet' },
                  brand: { type: 'string', example: 'Hikvision' },
                  model: { type: 'string' },
                  serialNumber: { type: 'string', example: 'HK-001-ABC' },
                  savedLocationId: { type: 'string' },
                  placement: { type: 'string', example: 'Main gate, camera 2' },
                  installedOn: { type: 'string', format: 'date-time' },
                  warrantyEndDate: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Asset registered' } },
      },
      get: {
        tags: ['Assets Management'],
        summary: 'List & search assets (asset.view)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'customerId', schema: { type: 'string' } },
          { in: 'query', name: 'categoryId', schema: { type: 'string' } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['ACTIVE', 'UNDER_REPAIR', 'INACTIVE', 'REPLACED', 'REMOVED'] } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Assets fetched' } },
      },
    },
    '/api/v1/assets/{id}': {
      get: {
        tags: ['Assets Management'],
        summary: 'Get asset details (asset.view)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Asset fetched' } },
      },
      patch: {
        tags: ['Assets Management'],
        summary: 'Update asset fields (asset.manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Asset updated' } },
      },
    },
    '/api/v1/assets/{id}/status': {
      patch: {
        tags: ['Assets Management'],
        summary: 'Change asset status (REPLACED requires replacedByAssetId of same customer)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status', 'reason'],
                properties: {
                  status: { type: 'string', enum: ['ACTIVE', 'UNDER_REPAIR', 'INACTIVE', 'REPLACED', 'REMOVED'] },
                  reason: { type: 'string' },
                  replacedByAssetId: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Asset status updated' } },
      },
    },
    '/api/v1/assets/{id}/files': {
      post: {
        tags: ['Assets Management'],
        summary: 'Upload private asset file (JPEG, PNG, WEBP, PDF)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: { file: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: { 201: { description: 'File uploaded' } },
      },
    },
    '/api/v1/assets/{id}/files/{fileId}': {
      patch: {
        tags: ['Assets Management'],
        summary: 'Toggle visibleToCustomer on asset file',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['visibleToCustomer'],
                properties: { visibleToCustomer: { type: 'boolean' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Visibility updated' } },
      },
      delete: {
        tags: ['Assets Management'],
        summary: 'Delete asset file',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'File deleted' } },
      },
    },
    '/api/v1/assets/files/{id}/{fileId}': {
      get: {
        tags: ['Assets Management'],
        summary: 'Stream private asset file via HMAC-signed URL (public, verified by exp & sig)',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } },
          { in: 'query', name: 'sig', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Private file stream' },
          403: { description: 'MEDIA_LINK_INVALID (expired or invalid signature)' },
        },
      },
    },
    '/api/v1/attachments/stream/{complaintId}/{attachmentId}': {
      get: {
        tags: ['Complaints - Attachments'],
        summary: 'Stream private complaint attachment via HMAC-signed URL (supports Range requests)',
        parameters: [
          { in: 'path', name: 'complaintId', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'attachmentId', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } },
          { in: 'query', name: 'sig', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Private attachment stream' },
          206: { description: 'Partial content stream (Range request)' },
          403: { description: 'MEDIA_LINK_INVALID (expired or invalid signature)' },
        },
      },
    },
    '/api/v1/assets/{id}/files/{fileId}/url': {
      get: {
        tags: ['Assets Management'],
        summary: 'Get short-lived signed URL for asset file (Admin)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' } },
      },
    },
    '/api/v1/assets/{id}/history': {
      get: {
        tags: ['Assets Management'],
        summary: 'Get asset history (tickets, activity, repairs, challans)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'section', schema: { type: 'string', enum: ['tickets', 'activity', 'repairs', 'challans'] } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Asset history fetched' } },
      },
    },
    '/api/v1/tickets/{id}/asset': {
      put: {
        tags: ['Assets Management'],
        summary: 'Link asset to non-CLOSED ticket (sets adminClosureRequired=true)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['assetId'],
                properties: { assetId: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Asset linked' } },
      },
      delete: {
        tags: ['Assets Management'],
        summary: 'Unlink asset from non-CLOSED ticket (keeps adminClosureRequired=true)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason'],
                properties: { reason: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Asset unlinked' } },
      },
    },
    '/api/v1/me/assets': {
      get: {
        tags: ['Assets Management'],
        summary: 'Customer lists own assets (limited fields)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Customer assets fetched' } },
      },
    },
    '/api/v1/me/assets/{id}': {
      get: {
        tags: ['Assets Management'],
        summary: 'Customer views own asset detail',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Asset fetched' } },
      },
    },
    '/api/v1/me/assets/{id}/history': {
      get: {
        tags: ['Assets Management'],
        summary: 'Customer views own asset history',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Asset history fetched' } },
      },
    },
    '/api/v1/me/assets/{id}/files/{fileId}/url': {
      get: {
        tags: ['Assets Management'],
        summary: 'Customer gets signed URL for visible asset file',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/asset': {
      get: {
        tags: ['Assets Management'],
        summary: 'Engineer views asset summary & recent history for assigned job',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Job asset fetched' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/asset/history': {
      get: {
        tags: ['Assets Management'],
        summary: 'Engineer views full asset history for assigned job',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Job asset history fetched' } },
      },
    },
    '/api/v1/engineer/jobs/{id}/asset/files/{fileId}/url': {
      get: {
        tags: ['Assets Management'],
        summary: 'Engineer gets signed URL for asset file of assigned job',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' } },
      },
    },
    // ===================== MODULE 4.7: CHALLAN MANAGEMENT =====================
    '/api/v1/challans': {
      post: {
        tags: ['Challan Management'],
        summary: 'Create challan DRAFT (supports Idempotency-Key header)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', required: false, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['transactionType', 'challanDate', 'customerId', 'items'],
                properties: {
                  transactionType: {
                    type: 'string',
                    enum: ['SALE_DELIVERY', 'INSTALLATION', 'SERVICE', 'RETURNABLE', 'OTHER'],
                    example: 'SALE_DELIVERY',
                  },
                  challanDate: {
                    type: 'string',
                    format: 'date-time',
                    example: '2026-12-30T10:00:00.000Z',
                  },
                  customerId: {
                    type: 'string',
                    example: '6b34e6b0e2411ccb53237f8e',
                  },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['itemName', 'quantity'],
                      properties: {
                        itemName: { type: 'string', example: 'HD CCTV Camera' },
                        description: { type: 'string', example: '2MP Dome Camera' },
                        quantity: { type: 'number', example: 2 },
                        unit: { type: 'string', enum: ['NOS', 'PCS', 'SET', 'MTR', 'BOX', 'KG'], example: 'NOS' },
                        remarks: { type: 'string', example: 'Site delivery' },
                      },
                    },
                  },
                  deliveryAddress: {
                    type: 'object',
                    properties: {
                      addressText: { type: 'string', example: 'Mota Varachha, Surat' },
                      city: { type: 'string', example: 'Surat' },
                      state: { type: 'string', example: 'Gujarat' },
                      pincode: { type: 'string', example: '394101' },
                      contactName: { type: 'string', example: 'Demo Customer' },
                      contactMobile: { type: 'string', example: '9000000005' },
                    },
                  },
                  notes: { type: 'string', example: 'Urgent delivery' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Challan draft created' },
          422: { description: 'Validation error' },
        },
      },
      get: {
        tags: ['Challan Management'],
        summary: 'List & search challans (challan.view)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'customerId', schema: { type: 'string' } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['DRAFT', 'ISSUED', 'CANCELLED'] } },
          { in: 'query', name: 'transactionType', schema: { type: 'string', enum: ['SALE_DELIVERY', 'INSTALLATION', 'SERVICE', 'RETURNABLE', 'OTHER'] } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', example: '2026-04-01' } },
          { in: 'query', name: 'to', schema: { type: 'string', example: '2027-03-31' } },
          { in: 'query', name: 'sort', schema: { type: 'string', enum: ['challanDate', '-challanDate'], default: '-challanDate' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Challans fetched' } },
      },
    },
    '/api/v1/challans/{id}': {
      get: {
        tags: ['Challan Management'],
        summary: 'Get challan detail (challan.view)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Challan fetched' } },
      },
      patch: {
        tags: ['Challan Management'],
        summary: 'Update challan (DRAFT only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Draft updated' }, 409: { description: 'CHALLAN_LOCKED' } },
      },
    },
    '/api/v1/challans/{id}/issue': {
      post: {
        tags: ['Challan Management'],
        summary: 'Issue DRAFT challan (assigns atomic FY challan number)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Challan issued' }, 409: { description: 'CHALLAN_LOCKED' } },
      },
    },
    '/api/v1/challans/{id}/cancel': {
      post: {
        tags: ['Challan Management'],
        summary: 'Cancel DRAFT or ISSUED challan (reason required)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } },
            },
          },
        },
        responses: { 200: { description: 'Challan cancelled' } },
      },
    },
    '/api/v1/challans/{id}/replacement': {
      post: {
        tags: ['Challan Management'],
        summary: 'Create replacement DRAFT copy from a CANCELLED challan',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Replacement draft created' } },
      },
    },
    '/api/v1/challans/{id}/release': {
      patch: {
        tags: ['Challan Management'],
        summary: 'Release or unrelease ISSUED challan to customer',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['releasedToCustomer'], properties: { releasedToCustomer: { type: 'boolean' } } },
            },
          },
        },
        responses: { 200: { description: 'Release updated' } },
      },
    },
    '/api/v1/challans/{id}/pdf': {
      get: {
        tags: ['Challan Management'],
        summary: 'Download A4 Delivery Challan PDF (Admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'PDF stream' } },
      },
    },
    '/api/v1/challans/{id}/files': {
      post: {
        tags: ['Challan Management'],
        summary: 'Upload signed copy or supporting file (PDF, JPEG, PNG, WEBP)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: {
                  file: { type: 'string', format: 'binary' },
                  type: { type: 'string', enum: ['SIGNED_COPY', 'SUPPORTING'] },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'File uploaded' } },
      },
    },
    '/api/v1/challans/{id}/files/{fileId}/url': {
      get: {
        tags: ['Challan Management'],
        summary: 'Get short-lived signed URL for challan file',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' } },
      },
    },
    '/api/v1/challans/files/{id}/{fileId}': {
      get: {
        tags: ['Challan Management'],
        summary: 'Stream private challan file via HMAC-signed URL',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } },
          { in: 'query', name: 'sig', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Private file stream' } },
      },
    },
    '/api/v1/me/challans': {
      get: {
        tags: ['Challan Management'],
        summary: 'Customer lists own released ISSUED challans',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Challans fetched' } },
      },
    },
    '/api/v1/me/challans/{id}': {
      get: {
        tags: ['Challan Management'],
        summary: 'Customer views own released ISSUED challan',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Challan fetched' } },
      },
    },
    '/api/v1/me/challans/{id}/pdf': {
      get: {
        tags: ['Challan Management'],
        summary: 'Customer downloads PDF of own released ISSUED challan',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'PDF stream' } },
      },
    },
    // ===================== MODULE 4.8: DISPATCH MANAGEMENT =====================
    '/api/v1/challans/{id}/dispatch-summary': {
      get: {
        tags: ['Dispatch Management'],
        summary: 'Get ordered, dispatched, and pending quantities per challan item',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Dispatch summary fetched' } },
      },
    },
    '/api/v1/dispatches': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Plan dispatch against an ISSUED challan (PLANNED)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', required: false, schema: { type: 'string' } }],
        responses: { 201: { description: 'Dispatch planned' } },
      },
      get: {
        tags: ['Dispatch Management'],
        summary: 'List & search dispatches (dispatch.view)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'customerId', schema: { type: 'string' } },
          { in: 'query', name: 'challanId', schema: { type: 'string' } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['PLANNED', 'DISPATCHED', 'DELIVERED', 'RETURNED', 'CANCELLED'] } },
          { in: 'query', name: 'mode', schema: { type: 'string', enum: ['COURIER', 'TRANSPORT', 'OWN_VEHICLE', 'HAND_DELIVERY', 'ENGINEER'] } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Dispatches fetched' } },
      },
    },
    '/api/v1/dispatches/{id}': {
      get: {
        tags: ['Dispatch Management'],
        summary: 'Get dispatch details',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Dispatch fetched' } },
      },
      patch: {
        tags: ['Dispatch Management'],
        summary: 'Update dispatch (PLANNED only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Dispatch updated' } },
      },
    },
    '/api/v1/dispatches/{id}/dispatch': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Execute dispatch and reserve quantity in challan ledger',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Dispatch executed' },
          409: { description: 'QUANTITY_EXCEEDS_PENDING or DISPATCH_LOCKED' },
        },
      },
    },
    '/api/v1/dispatches/{id}/deliver': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Mark dispatch as DELIVERED',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['receivedByName'],
                properties: {
                  receivedByName: { type: 'string' },
                  receivedByMobile: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Marked delivered' } },
      },
    },
    '/api/v1/dispatches/{id}/return': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Mark dispatch as RETURNED (releases quantity back to pending)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason'],
                properties: { reason: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Marked returned' } },
      },
    },
    '/api/v1/dispatches/{id}/cancel': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Cancel PLANNED dispatch',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason'],
                properties: { reason: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Dispatch cancelled' } },
      },
    },
    '/api/v1/dispatches/{id}/files': {
      post: {
        tags: ['Dispatch Management'],
        summary: 'Upload delivery proof (JPEG, PNG, WEBP, PDF)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: { file: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: { 201: { description: 'Delivery proof uploaded' } },
      },
    },
    '/api/v1/dispatches/{id}/files/{fileId}/url': {
      get: {
        tags: ['Dispatch Management'],
        summary: 'Get short-lived signed URL for delivery proof',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL generated' } },
      },
    },
    '/api/v1/dispatches/files/{id}/{fileId}': {
      get: {
        tags: ['Dispatch Management'],
        summary: 'Stream private delivery proof via HMAC-signed URL',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'fileId', required: true, schema: { type: 'string' } },
          { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } },
          { in: 'query', name: 'sig', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Private file stream' } },
      },
    },
    // ===================== MODULE 4.19: REPAIR MANAGEMENT =====================
    '/api/v1/repair-categories': {
      get: { tags: ['Repair Management'], summary: 'List repair categories', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Repair Management'], summary: 'Create repair category', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/repair-categories/{id}': {
      patch: { tags: ['Repair Management'], summary: 'Update repair category', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/repair-locations': {
      get: { tags: ['Repair Management'], summary: 'List repair locations', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Repair Management'], summary: 'Create repair location', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/repair-locations/{id}': {
      patch: { tags: ['Repair Management'], summary: 'Update repair location', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/repairs': {
      post: { tags: ['Repair Management'], summary: 'Create repair (supports Idempotency-Key)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
      get: { tags: ['Repair Management'], summary: 'List repairs (Admin/Accountant)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/repairs/{id}': {
      get: { tags: ['Repair Management'], summary: 'Get repair detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['Repair Management'], summary: 'Update repair', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/repairs/{id}/assignment': {
      put: { tags: ['Repair Management'], summary: 'Assign responsible staff & lead', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Assigned' } } },
    },
    '/api/v1/repairs/{id}/status': {
      post: { tags: ['Repair Management'], summary: 'Change repair status (Admin)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/repairs/{id}/movements': {
      post: { tags: ['Repair Management'], summary: 'Record location/custody movement', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Recorded' } } },
    },
    '/api/v1/repairs/{id}/challans': {
      post: { tags: ['Repair Management'], summary: 'Create RETURNABLE draft challan from repair', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Draft challan created' } } },
    },
    '/api/v1/repairs/{id}/photos': {
      post: { tags: ['Repair Management'], summary: 'Upload BEFORE/AFTER photo (EXIF stripped)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Uploaded' } } },
    },
    '/api/v1/repairs/{id}/photos/{photoId}/url': {
      get: { tags: ['Repair Management'], summary: 'Get signed URL for repair photo', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'path', name: 'photoId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'URL generated' } } },
    },
    '/api/v1/repairs/photos/{id}/{photoId}': {
      get: { tags: ['Repair Management'], summary: 'Stream private repair photo via HMAC-signed URL', parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'path', name: 'photoId', required: true, schema: { type: 'string' } }, { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } }, { in: 'query', name: 'sig', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Image stream' } } },
    },
    '/api/v1/repair-reports/{type}': {
      get: { tags: ['Repair Management'], summary: 'Get repair report (pending, by-category, by-location, by-responsible, turnaround, materials)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string', enum: ['pending', 'by-category', 'by-location', 'by-responsible', 'turnaround', 'materials'] } }], responses: { 200: { description: 'Report fetched' } } },
    },
    '/api/v1/staff/repairs': {
      get: { tags: ['Repair Management'], summary: 'List assigned repairs for staff', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/staff/repairs/{id}': {
      get: { tags: ['Repair Management'], summary: 'Get assigned repair detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/staff/repairs/{id}/status': {
      post: { tags: ['Repair Management'], summary: 'Update status of assigned repair', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/staff/repairs/{id}/progress': {
      post: { tags: ['Repair Management'], summary: 'Add progress note to assigned repair', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Added' } } },
    },
    '/api/v1/staff/repairs/{id}/materials': {
      post: { tags: ['Repair Management'], summary: 'Record USED/RETURNED material', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Recorded' } } },
    },
    '/api/v1/staff/repairs/{id}/materials/{materialId}/void': {
      patch: { tags: ['Repair Management'], summary: 'Void material entry with reason', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'path', name: 'materialId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Voided' } } },
    },
    '/api/v1/staff/repairs/{id}/movements': {
      post: { tags: ['Repair Management'], summary: 'Record movement for assigned repair', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Recorded' } } },
    },
    '/api/v1/me/repairs': {
      get: { tags: ['Repair Management'], summary: 'Customer lists own repairs (limited fields)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/repairs/{id}': {
      get: { tags: ['Repair Management'], summary: 'Customer views own repair (limited fields)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    // ===================== MODULE 4.20: RECONCILIATION =====================
    '/api/v1/engineer/office-challans': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'List office challans visible to engineer', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/office-challans/{id}': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Get office challan with current reconciliation balance', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/challans': {
      post: { tags: ['Reconciliation & Engineer Challans'], summary: 'Create engineer challan DRAFT', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'List own engineer challans', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/challans/{id}': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Get own engineer challan detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['Reconciliation & Engineer Challans'], summary: 'Update DRAFT or REJECTED engineer challan', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/engineer/challans/{id}/submit': {
      post: { tags: ['Reconciliation & Engineer Challans'], summary: 'Submit engineer challan & update office ledger atomically', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Submitted' } } },
    },
    '/api/v1/engineer/material-balance': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Get engineer own material balance', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/challans/{id}/material-holder': {
      put: { tags: ['Reconciliation & Engineer Challans'], summary: 'Assign engineer material holder on office challan', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Assigned' } } },
    },
    '/api/v1/challans/{id}/reconciliation': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Get office challan reconciliation view', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/challans/{id}/reconciliation/close': {
      post: { tags: ['Reconciliation & Engineer Challans'], summary: 'Close office challan reconciliation with balance', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Closed' } } },
    },
    '/api/v1/challans/{id}/amount': {
      put: { tags: ['Reconciliation & Engineer Challans'], summary: 'Set internal office challan amount (paise)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/engineer-challans': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Office lists engineer challans', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer-challans/{id}': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Office gets engineer challan detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer-challans/{id}/approve': {
      post: { tags: ['Reconciliation & Engineer Challans'], summary: 'Approve engineer challan & decide additional items', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Approved' } } },
    },
    '/api/v1/engineer-challans/{id}/reject': {
      post: { tags: ['Reconciliation & Engineer Challans'], summary: 'Reject engineer challan & remove ledger entry', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Rejected' } } },
    },
    '/api/v1/reconciliations': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'List office challan reconciliations', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/reconciliations/engineer-balances': {
      get: { tags: ['Reconciliation & Engineer Challans'], summary: 'Get balance summary per engineer', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    // ===================== MODULE 4.21: INVENTORY & STOCK =====================
    '/api/v1/inventory-categories': {
      get: { tags: ['Inventory & Stock'], summary: 'List inventory categories', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Inventory & Stock'], summary: 'Create inventory category', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/inventory-categories/{id}': {
      patch: { tags: ['Inventory & Stock'], summary: 'Update inventory category', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/godowns': {
      get: { tags: ['Inventory & Stock'], summary: 'List godowns', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Inventory & Stock'], summary: 'Create godown', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/godowns/{id}': {
      patch: { tags: ['Inventory & Stock'], summary: 'Update godown', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/suppliers': {
      get: { tags: ['Inventory & Stock'], summary: 'List suppliers', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Inventory & Stock'], summary: 'Create supplier', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/suppliers/{id}': {
      patch: { tags: ['Inventory & Stock'], summary: 'Update supplier', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/items': {
      get: { tags: ['Inventory & Stock'], summary: 'List inventory items', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Inventory & Stock'], summary: 'Create inventory item', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/items/{id}': {
      patch: { tags: ['Inventory & Stock'], summary: 'Update inventory item', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/stock/opening': {
      post: { tags: ['Inventory & Stock'], summary: 'Post opening stock (once per item & godown)', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Posted' } } },
    },
    '/api/v1/stock/inward': {
      post: { tags: ['Inventory & Stock'], summary: 'Post inward stock', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Posted' } } },
    },
    '/api/v1/stock/outward': {
      post: { tags: ['Inventory & Stock'], summary: 'Post outward stock', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Posted' }, 409: { description: 'INSUFFICIENT_STOCK' } } },
    },
    '/api/v1/stock/transfers': {
      post: { tags: ['Inventory & Stock'], summary: 'Transfer stock between godowns', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Transferred' } } },
    },
    '/api/v1/stock/adjustments': {
      post: { tags: ['Inventory & Stock'], summary: 'Adjust stock with reason (inventory.adjust)', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Adjusted' } } },
    },
    '/api/v1/stock/movements/{id}/reverse': {
      post: { tags: ['Inventory & Stock'], summary: 'Reverse a stock movement (inventory.adjust)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Reversed' } } },
    },
    '/api/v1/stock/balances': {
      get: { tags: ['Inventory & Stock'], summary: 'List stock balances', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/stock/movements': {
      get: { tags: ['Inventory & Stock'], summary: 'List stock movements', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/stock/alerts': {
      get: { tags: ['Inventory & Stock'], summary: 'Get low/zero/negative stock and pending engineer return alerts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/inventory-reports/{type}': {
      get: { tags: ['Inventory & Stock'], summary: 'Get inventory report', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string', enum: ['current-stock', 'stock-value', 'inward', 'outward', 'engineer-balance', 'history'] } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/stock': {
      get: { tags: ['Inventory & Stock'], summary: 'Engineer views own stock balance (no rates)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    // ===================== MODULE 4.9: DOCUMENT MANAGEMENT =====================
    '/api/v1/documents': {
      post: {
        tags: ['Document Management'],
        summary: 'Upload one or more customer documents/bills (multipart files[])',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['files', 'customerId', 'category', 'title'],
                properties: {
                  files: { type: 'array', items: { type: 'string', format: 'binary' } },
                  customerId: { type: 'string' },
                  category: { type: 'string', enum: ['BILL', 'CHALLAN', 'PRODUCT', 'SERVICE', 'OTHER'] },
                  title: { type: 'string' },
                  visibleToCustomer: { type: 'boolean', default: false },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Uploaded' } },
      },
      get: { tags: ['Document Management'], summary: 'List & search documents (staff)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/documents/{id}': {
      get: { tags: ['Document Management'], summary: 'Get document detail (staff)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['Document Management'], summary: 'Update document metadata', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/documents/{id}/visibility': {
      patch: { tags: ['Document Management'], summary: 'Toggle visibleToCustomer', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/documents/{id}/replace': {
      post: { tags: ['Document Management'], summary: 'Replace document file (keeps previous version)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Replaced' } } },
    },
    '/api/v1/documents/{id}/archive': {
      post: { tags: ['Document Management'], summary: 'Archive document (revokes customer access)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Archived' } } },
    },
    '/api/v1/documents/{id}/restore': {
      post: { tags: ['Document Management'], summary: 'Restore archived document', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Restored' } } },
    },
    '/api/v1/documents/{id}/url': {
      get: { tags: ['Document Management'], summary: 'Get short-lived signed URL for document (staff)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'query', name: 'version', schema: { type: 'string', default: 'current' } }], responses: { 200: { description: 'URL generated' } } },
    },
    '/api/v1/documents/stream/{id}': {
      get: { tags: ['Document Management'], summary: 'Stream private document via HMAC-signed URL (re-checks visibility)', parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'query', name: 'version', schema: { type: 'string' } }, { in: 'query', name: 'aud', schema: { type: 'string' } }, { in: 'query', name: 'exp', required: true, schema: { type: 'integer' } }, { in: 'query', name: 'sig', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'File stream' } } },
    },
    '/api/v1/me/documents': {
      get: { tags: ['Document Management'], summary: 'Customer lists own visible ACTIVE documents', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/documents/{id}': {
      get: { tags: ['Document Management'], summary: 'Customer views own visible ACTIVE document', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/documents/{id}/url': {
      get: { tags: ['Document Management'], summary: 'Customer gets signed URL for own visible ACTIVE document', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'URL generated' } } },
    },
    // ===================== MODULE 4.22: ACCOUNTING & FINANCE =====================
    '/api/v1/invoices': {
      post: { tags: ['Accounting & Finance'], summary: 'Create invoice DRAFT (PAKKA/KACHA)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
      get: { tags: ['Accounting & Finance'], summary: 'List invoices', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/invoices/{id}': {
      get: { tags: ['Accounting & Finance'], summary: 'Get invoice detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['Accounting & Finance'], summary: 'Update DRAFT invoice', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/invoices/{id}/issue': {
      post: { tags: ['Accounting & Finance'], summary: 'Issue invoice atomically (posts ledger debit, supersedes challan debits)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Issued' } } },
    },
    '/api/v1/invoices/{id}/cancel': {
      post: { tags: ['Accounting & Finance'], summary: 'Cancel invoice (finance.cancel)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/invoices/{id}/release': {
      patch: { tags: ['Accounting & Finance'], summary: 'Release invoice to customer', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/invoices/{id}/credit-notes': {
      post: { tags: ['Accounting & Finance'], summary: 'Issue credit note against invoice', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/credit-notes': {
      get: { tags: ['Accounting & Finance'], summary: 'List credit notes', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/payments': {
      post: { tags: ['Accounting & Finance'], summary: 'Record payment & allocate to invoices', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Recorded' } } },
      get: { tags: ['Accounting & Finance'], summary: 'List payments', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/payments/{id}': {
      get: { tags: ['Accounting & Finance'], summary: 'Get payment detail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/payments/{id}/allocate': {
      post: { tags: ['Accounting & Finance'], summary: 'Allocate unallocated payment advance', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Allocated' } } },
    },
    '/api/v1/payments/{id}/reverse': {
      post: { tags: ['Accounting & Finance'], summary: 'Reverse recorded payment (finance.cancel)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Reversed' } } },
    },
    '/api/v1/customers/{id}/ledger': {
      get: { tags: ['Accounting & Finance'], summary: 'Get customer ledger statement with running balance', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/customers/{id}/ledger/opening': {
      post: { tags: ['Accounting & Finance'], summary: 'Set one-time customer opening balance', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Set' } } },
    },
    '/api/v1/customers/{id}/ledger/adjustments': {
      post: { tags: ['Accounting & Finance'], summary: 'Post debit/credit ledger adjustment', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'header', name: 'Idempotency-Key', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Posted' } } },
    },
    '/api/v1/challans/{id}/charge': {
      put: { tags: ['Accounting & Finance'], summary: 'Mark ISSUED challan chargeable and post/update ledger charge', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/financial-reports/{type}': {
      get: { tags: ['Accounting & Finance'], summary: 'Get financial report (revenue, receivables, collections, kacha-pakka, ledger-summary)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string', enum: ['revenue', 'receivables', 'collections', 'kacha-pakka', 'ledger-summary'] } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/invoices': {
      get: { tags: ['Accounting & Finance'], summary: 'Customer lists own released ISSUED invoices', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/invoices/{id}': {
      get: { tags: ['Accounting & Finance'], summary: 'Customer views own released ISSUED invoice', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/balance': {
      get: { tags: ['Accounting & Finance'], summary: 'Customer views own ledger balance', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    // ===================== MODULE 4.23: BILLING SYNC =====================
    '/api/v1/billing-sync/status': {
      get: { tags: ['Billing Sync'], summary: 'Get adapter, direction, last success, outbox & unmatched counts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/billing-sync/test': {
      post: { tags: ['Billing Sync'], summary: 'Test configured billing adapter connection', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Tested' } } },
    },
    '/api/v1/billing-sync/templates/{entity}': {
      get: { tags: ['Billing Sync'], summary: 'Download CSV/XLSX import template', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'entity', required: true, schema: { type: 'string', enum: ['INVOICE', 'PAYMENT'] } }, { in: 'query', name: 'format', schema: { type: 'string', enum: ['csv', 'xlsx'], default: 'csv' } }], responses: { 200: { description: 'Template file' } } },
    },
    '/api/v1/billing-sync/import': {
      post: { tags: ['Billing Sync'], summary: 'Upload CSV/XLSX file and generate import PREVIEW', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Preview created' } } },
    },
    '/api/v1/billing-sync/import/{runId}/confirm': {
      post: { tags: ['Billing Sync'], summary: 'Confirm a previewed import run once', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'runId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Confirmed' } } },
    },
    '/api/v1/billing-sync/export': {
      get: { tags: ['Billing Sync'], summary: 'Export invoices or payments as CSV/XLSX', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'entity', schema: { type: 'string', enum: ['INVOICE', 'PAYMENT'] } }, { in: 'query', name: 'format', schema: { type: 'string', enum: ['csv', 'xlsx'], default: 'csv' } }], responses: { 200: { description: 'Export file' } } },
    },
    '/api/v1/billing-sync/runs': {
      get: { tags: ['Billing Sync'], summary: 'List sync runs', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/billing-sync/runs/{id}/records': {
      get: { tags: ['Billing Sync'], summary: 'List records of a sync run', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/billing-sync/unmatched': {
      get: { tags: ['Billing Sync'], summary: 'List unmatched customer records', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/billing-sync/unmatched/{recordId}/map': {
      post: { tags: ['Billing Sync'], summary: 'Map unmatched external customer to local customer', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'recordId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Mapped' } } },
    },
    '/api/v1/billing-sync/conflicts/{recordId}/resolve': {
      post: { tags: ['Billing Sync'], summary: 'Resolve sync conflict record', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'recordId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Resolved' } } },
    },
    '/api/v1/billing-sync/outbox/{id}/retry': {
      post: { tags: ['Billing Sync'], summary: 'Retry outbox push item', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Retried' } } },
    },
    // ===================== MODULE 4.11: EMPLOYEE LOCATION TRACKING =====================
    '/api/v1/me/tracking/status': {
      get: { tags: ['Employee Location Tracking'], summary: 'Employee views own tracking status & consent', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/tracking/consent': {
      post: { tags: ['Employee Location Tracking'], summary: 'Accept or withdraw tracking consent', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/me/tracking/duty/start': {
      post: { tags: ['Employee Location Tracking'], summary: 'Start duty session (requires current consent)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Started' }, 403: { description: 'CONSENT_REQUIRED' } } },
    },
    '/api/v1/me/tracking/duty/stop': {
      post: { tags: ['Employee Location Tracking'], summary: 'Stop active duty session', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Stopped' } } },
    },
    '/api/v1/me/tracking/points': {
      post: { tags: ['Employee Location Tracking'], summary: 'Upload batch of location points inside duty session', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Processed' } } },
    },
    '/api/v1/me/tracking/permission': {
      put: { tags: ['Employee Location Tracking'], summary: 'Report OS location permission status', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/me/tracking/history': {
      get: { tags: ['Employee Location Tracking'], summary: 'Employee views own location history (IST date)', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'date', schema: { type: 'string', example: '2026-12-29' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/employee-locations': {
      get: { tags: ['Employee Location Tracking'], summary: 'Admin lists employees with live/stale/off-duty status', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'role', schema: { type: 'string', enum: ['SALES', 'ENGINEER'] } }, { in: 'query', name: 'status', schema: { type: 'string', enum: ['ON_DUTY_LIVE', 'ON_DUTY_STALE', 'OFF_DUTY', 'NO_CONSENT'] } }, { in: 'query', name: 'search', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/employee-locations/{userId}': {
      get: { tags: ['Employee Location Tracking'], summary: 'Admin views employee latest location (logged)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'userId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/employee-locations/{userId}/history': {
      get: { tags: ['Employee Location Tracking'], summary: 'Admin views employee history for IST date (logged)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'userId', required: true, schema: { type: 'string' } }, { in: 'query', name: 'date', schema: { type: 'string', example: '2026-12-29' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/complaints/{id}/nearby-engineers': {
      get: { tags: ['Employee Location Tracking'], summary: 'Suggest ON_DUTY_LIVE engineers near complaint coordinates', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/attendance/today': {
      get: { tags: ['Attendance Management'], summary: 'Get today attendance status and sessions', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/attendance/clock-in': {
      post: { tags: ['Attendance Management'], summary: 'Clock in (idempotent via clientRequestId)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Clocked in' }, 200: { description: 'Idempotent replay' }, 409: { description: 'Already clocked in' } } },
    },
    '/api/v1/me/attendance/clock-out': {
      post: { tags: ['Attendance Management'], summary: 'Clock out and compute worked minutes', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Clocked out' }, 409: { description: 'Not clocked in' } } },
    },
    '/api/v1/me/attendance': {
      get: { tags: ['Attendance Management'], summary: 'List own attendance sessions', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }, { in: 'query', name: 'state', schema: { type: 'string', enum: ['OPEN', 'CLOSED', 'INCOMPLETE', 'REGULARISED'] } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/attendance/summary': {
      get: { tags: ['Attendance Management'], summary: 'Get own working hours summary', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/regularisations': {
      post: { tags: ['Attendance Management'], summary: 'Submit attendance regularisation request', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' }, 409: { description: 'Duplicate pending request' } } },
      get: { tags: ['Attendance Management'], summary: 'List own regularisation requests', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/regularisations/{id}/cancel': {
      post: { tags: ['Attendance Management'], summary: 'Cancel own pending regularisation request', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/attendance': {
      get: { tags: ['Attendance Management'], summary: 'Admin list attendance sessions', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'userId', schema: { type: 'string' } }, { in: 'query', name: 'role', schema: { type: 'string' } }, { in: 'query', name: 'state', schema: { type: 'string' } }, { in: 'query', name: 'presence', schema: { type: 'string' } }, { in: 'query', name: 'approvalStatus', schema: { type: 'string' } }, { in: 'query', name: 'date', schema: { type: 'string' } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/attendance/presence': {
      get: { tags: ['Attendance Management'], summary: 'Admin live presence summary (IN_OFFICE / ON_FIELD / UNKNOWN)', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'date', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/attendance/pending-approvals': {
      get: { tags: ['Attendance Management'], summary: 'Admin list sessions with pending IN/OUT approvals', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/attendance/export': {
      get: { tags: ['Attendance Management'], summary: 'Admin export attendance sessions as CSV', security: [{ bearerAuth: [] }], responses: { 200: { description: 'CSV file' } } },
    },
    '/api/v1/attendance/users/{userId}/summary': {
      get: { tags: ['Attendance Management'], summary: 'Admin get user working hours summary', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'userId', required: true, schema: { type: 'string' } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/attendance/{id}': {
      get: { tags: ['Attendance Management'], summary: 'Admin get attendance session detail and audit trail', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 404: { description: 'Not found' } } },
    },
    '/api/v1/attendance/{id}/approve': {
      post: { tags: ['Attendance Management'], summary: 'Admin approve or reject IN/OUT punch', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Decided' }, 403: { description: 'Self-approval denied' }, 409: { description: 'Already decided' } } },
    },
    '/api/v1/regularisations': {
      get: { tags: ['Attendance Management'], summary: 'Admin list regularisation requests', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'status', schema: { type: 'string' } }, { in: 'query', name: 'userId', schema: { type: 'string' } }, { in: 'query', name: 'workDate', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/regularisations/{id}/decide': {
      post: { tags: ['Attendance Management'], summary: 'Admin approve or reject regularisation request', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Decided' }, 403: { description: 'Self-approval denied' }, 409: { description: 'Overlap or already decided' } } },
    },
    '/api/v1/office-locations': {
      get: { tags: ['Attendance Management'], summary: 'Admin list office locations', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Attendance Management'], summary: 'Admin create office location', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/office-locations/{id}': {
      patch: { tags: ['Attendance Management'], summary: 'Admin update office location', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
      delete: { tags: ['Attendance Management'], summary: 'Admin deactivate office location', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Deactivated' } } },
    },
    '/api/v1/performance/metrics': {
      get: { tags: ['KRA & Performance'], summary: 'List metric definitions and availability', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/performance/employees': {
      get: { tags: ['KRA & Performance'], summary: 'List employees with period metrics (batched)', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'role', schema: { type: 'string', enum: ['SALES', 'ENGINEER'] } }, { in: 'query', name: 'search', schema: { type: 'string' } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }, { in: 'query', name: 'page', schema: { type: 'integer' } }, { in: 'query', name: 'limit', schema: { type: 'integer' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/performance/employees/{id}': {
      get: { tags: ['KRA & Performance'], summary: 'Get employee performance detail with active KRA targets', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/performance/employees/{id}/activity': {
      get: { tags: ['KRA & Performance'], summary: 'Drill-down underlying records for an employee metric', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'query', name: 'type', schema: { type: 'string', enum: ['tasks', 'feedback', 'attendance', 'regularisations', 'sales', 'salesActivities', 'customers'] } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/kra-templates': {
      get: { tags: ['KRA & Performance'], summary: 'List KRA templates', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['KRA & Performance'], summary: 'Create KRA template', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/kra-templates/{id}': {
      patch: { tags: ['KRA & Performance'], summary: 'Update KRA template', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/kra-assignments': {
      get: { tags: ['KRA & Performance'], summary: 'List KRA assignments', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['KRA & Performance'], summary: 'Assign KRA template snapshot to employee for a period', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Assigned' } } },
    },
    '/api/v1/performance-reviews': {
      get: { tags: ['KRA & Performance'], summary: 'List performance reviews', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['KRA & Performance'], summary: 'Create draft performance review', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/performance-reviews/{id}': {
      get: { tags: ['KRA & Performance'], summary: 'Get review (live snapshot for DRAFT, frozen for PUBLISHED)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['KRA & Performance'], summary: 'Update draft performance review', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' }, 409: { description: 'Review locked' } } },
    },
    '/api/v1/performance-reviews/{id}/publish': {
      post: { tags: ['KRA & Performance'], summary: 'Publish review and freeze snapshot', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Published' } } },
    },
    '/api/v1/performance-reviews/{id}/revise': {
      post: { tags: ['KRA & Performance'], summary: 'Create revision on published review preserving previous snapshot', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Revised' } } },
    },
    '/api/v1/me/performance': {
      get: { tags: ['KRA & Performance'], summary: 'Employee views own performance (if feature enabled)', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 403: { description: 'Feature disabled' } } },
    },
    '/api/v1/me/performance-reviews': {
      get: { tags: ['KRA & Performance'], summary: 'Employee views own published reviews (if feature enabled)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' }, 403: { description: 'Feature disabled' } } },
    },
    '/api/v1/employees': {
      get: { tags: ['HRM & Payroll'], summary: 'List employee profiles', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create employee profile for staff user', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/employees/{id}': {
      get: { tags: ['HRM & Payroll'], summary: 'Get employee profile by ID', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['HRM & Payroll'], summary: 'Update employee profile', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/employees/{id}/attendance-summary': {
      get: { tags: ['HRM & Payroll'], summary: 'Get classified monthly attendance summary for employee', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }, { in: 'query', name: 'month', required: true, schema: { type: 'string', example: '2026-11' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/employees/{id}/salary-structures': {
      get: { tags: ['HRM & Payroll'], summary: 'List employee salary structures', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create new effective-dated salary structure', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/departments': {
      get: { tags: ['HRM & Payroll'], summary: 'List departments', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create department', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/departments/{id}': {
      patch: { tags: ['HRM & Payroll'], summary: 'Update department', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/designations': {
      get: { tags: ['HRM & Payroll'], summary: 'List designations', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create designation', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/designations/{id}': {
      patch: { tags: ['HRM & Payroll'], summary: 'Update designation', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/shifts': {
      get: { tags: ['HRM & Payroll'], summary: 'List shifts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create shift', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/shifts/{id}': {
      patch: { tags: ['HRM & Payroll'], summary: 'Update shift', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/holidays': {
      get: { tags: ['HRM & Payroll'], summary: 'List holidays', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create holiday', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/holidays/{id}': {
      patch: { tags: ['HRM & Payroll'], summary: 'Update holiday', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/leave-records': {
      get: { tags: ['HRM & Payroll'], summary: 'List leave records', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create leave record', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/leave-records/{id}/void': {
      post: { tags: ['HRM & Payroll'], summary: 'Void a leave record', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Voided' } } },
    },
    '/api/v1/payroll/policies': {
      get: { tags: ['HRM & Payroll'], summary: 'List payroll policies', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create payroll policy', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/payroll/runs': {
      get: { tags: ['HRM & Payroll'], summary: 'List payroll runs', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['HRM & Payroll'], summary: 'Create draft payroll run', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' }, 409: { description: 'Policy missing' } } },
    },
    '/api/v1/payroll/runs/{id}': {
      get: { tags: ['HRM & Payroll'], summary: 'Get payroll run by ID', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/payroll/runs/{id}/calculate': {
      post: { tags: ['HRM & Payroll'], summary: 'Calculate payroll run and generate/update payslips', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Calculated' } } },
    },
    '/api/v1/payroll/runs/{id}/submit-review': {
      post: { tags: ['HRM & Payroll'], summary: 'Submit draft payroll run for review', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Submitted' } } },
    },
    '/api/v1/payroll/runs/{id}/finalize': {
      post: { tags: ['HRM & Payroll'], summary: 'Finalize payroll run and publish payslips', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Finalized' }, 409: { description: 'Blockers or locked' } } },
    },
    '/api/v1/payroll/runs/{id}/reopen': {
      post: { tags: ['HRM & Payroll'], summary: 'SUPER_ADMIN reopens finalized run when no payslip is PAID', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Reopened' } } },
    },
    '/api/v1/payroll/runs/{id}/payslips': {
      get: { tags: ['HRM & Payroll'], summary: 'List payslips for a payroll run', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/payroll/runs/{id}/export': {
      get: { tags: ['HRM & Payroll'], summary: 'Export payroll run payslips as CSV', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'CSV file' } } },
    },
    '/api/v1/payslips/{id}/adjustments': {
      post: { tags: ['HRM & Payroll'], summary: 'Add incentive or deduction adjustment to payslip', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/payslips/{id}/payment': {
      patch: { tags: ['HRM & Payroll'], summary: 'Record manual payment status on payslip', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/payslips/{id}/pdf': {
      get: { tags: ['HRM & Payroll'], summary: 'Download payslip PDF (admin)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'PDF file' } } },
    },
    '/api/v1/me/employee-profile': {
      get: { tags: ['HRM & Payroll'], summary: 'Staff views own employee profile', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/payslips': {
      get: { tags: ['HRM & Payroll'], summary: 'Employee lists own published payslips', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/payslips/{id}/pdf': {
      get: { tags: ['HRM & Payroll'], summary: 'Employee downloads own published payslip PDF', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'PDF file' } } },
    },
    '/api/v1/clock/now': {
      get: { tags: ['Master Clock & Presence'], summary: 'Authoritative server UTC & IST time', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/widgets/attendance': {
      get: { tags: ['Master Clock & Presence'], summary: 'Lightweight attendance widget summary with ETag / 304 support', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' }, 304: { description: 'Not Modified' } } },
    },
    '/api/v1/presence/board': {
      get: { tags: ['Master Clock & Presence'], summary: 'Admin live presence board with totals', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'date', schema: { type: 'string' } }, { in: 'query', name: 'role', schema: { type: 'string' } }, { in: 'query', name: 'departmentId', schema: { type: 'string' } }, { in: 'query', name: 'presence', schema: { type: 'string' } }, { in: 'query', name: 'search', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/presence/totals': {
      get: { tags: ['Master Clock & Presence'], summary: 'Presence totals by status and role', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/presence/hours': {
      get: { tags: ['Master Clock & Presence'], summary: 'Day, week, or month worked/approved hour summaries', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'period', schema: { type: 'string', enum: ['day', 'week', 'month'] } }, { in: 'query', name: 'date', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/presence/hours/export': {
      get: { tags: ['Master Clock & Presence'], summary: 'Export hour summaries as CSV', security: [{ bearerAuth: [] }], responses: { 200: { description: 'CSV file' } } },
    },
    '/api/v1/geofences': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'List geofences', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Geofencing & Area Monitoring'], summary: 'Create geofence (HOME_BASE / CUSTOMER_SITE / AREA)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/geofences/{id}': {
      patch: { tags: ['Geofencing & Area Monitoring'], summary: 'Update geofence (resets state if moved/deactivated)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/geofence-events': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'List geofence ENTER/EXIT events', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'userId', schema: { type: 'string' } }, { in: 'query', name: 'geofenceId', schema: { type: 'string' } }, { in: 'query', name: 'date', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/area-monitor': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Area-wise live staff and task counts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/area-monitor/suggestions': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Suggest nearby on-duty engineers for unassigned tasks', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/area-monitor/{geofenceId}': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Area monitor detail for a single AREA fence', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'geofenceId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/complaints/{id}/engineer-distances': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Approximate straight-line distance from assigned engineers to site', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/employee-locations/permissions': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Overview of employee OS location permission statuses', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/geofences': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Employee views applicable geofences', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/geofences/{id}/acknowledge': {
      post: { tags: ['Geofencing & Area Monitoring'], summary: 'Employee acknowledges HOME_BASE geofence', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Acknowledged' } } },
    },
    '/api/v1/me/geofence-events': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Employee views own geofence events', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/jobs/nearby': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Assigned open jobs sorted by approximate distance', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/engineer/jobs/{id}/distance': {
      get: { tags: ['Geofencing & Area Monitoring'], summary: 'Approximate distance to a single assigned job', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/chat/config': {
      get: { tags: ['AI Chatbot'], summary: 'Customer chatbot enabled status, remaining quota, and disclaimer', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/chat/messages': {
      post: { tags: ['AI Chatbot'], summary: 'Send message to AI chatbot (masked, grounded in published KB)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Replied' }, 403: { description: 'Disabled' }, 429: { description: 'Limit reached' }, 503: { description: 'Unavailable' } } },
    },
    '/api/v1/chat/conversations': {
      get: { tags: ['AI Chatbot'], summary: 'Customer lists own chat conversations', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/chat/conversations/{id}': {
      get: { tags: ['AI Chatbot'], summary: 'Customer fetches own conversation messages', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 404: { description: 'Not found' } } },
      delete: { tags: ['AI Chatbot'], summary: 'Customer soft-deletes own conversation', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Deleted' } } },
    },
    '/api/v1/chat/messages/{id}/feedback': {
      patch: { tags: ['AI Chatbot'], summary: 'Customer rates assistant message UP or DOWN', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Saved' } } },
    },
    '/api/v1/chat/usage': {
      get: { tags: ['AI Chatbot'], summary: 'Admin views global daily token & request usage', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/chat/feedback': {
      get: { tags: ['AI Chatbot'], summary: 'Admin lists answers marked DOWN (without customer identity)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/knowledge-articles': {
      get: { tags: ['AI Chatbot'], summary: 'Admin lists knowledge articles', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['AI Chatbot'], summary: 'Admin creates knowledge article', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/knowledge-articles/{id}': {
      patch: { tags: ['AI Chatbot'], summary: 'Admin updates knowledge article', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/video/config': {
      get: { tags: ['Video Calls (Popin)'], summary: 'Customer video call enabled status & missing contact fields', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/video/slots': {
      get: { tags: ['Video Calls (Popin)'], summary: 'List available Popin booking slots (cached 60s)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/video/sessions/instant': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Create/reuse instant video call session', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Ready' }, 422: { description: 'Missing contact details' } } },
    },
    '/api/v1/video/sessions/schedule': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Schedule a future video call slot', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Scheduled' }, 409: { description: 'Slot not available' } } },
    },
    '/api/v1/video/sessions/mine': {
      get: { tags: ['Video Calls (Popin)'], summary: 'Customer lists own video call sessions', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/video/sessions/invite': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Staff invites customer to a video call', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Invited' } } },
    },
    '/api/v1/video/sessions': {
      get: { tags: ['Video Calls (Popin)'], summary: 'Staff lists video call sessions', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/video/sessions/{id}': {
      get: { tags: ['Video Calls (Popin)'], summary: 'Get video call session details', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 404: { description: 'Not found' } } },
    },
    '/api/v1/video/sessions/{id}/cancel': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Cancel video call session', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/video/sessions/{id}/status': {
      patch: { tags: ['Video Calls (Popin)'], summary: 'Staff updates video session status', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/video/sessions/{id}/provider-cancel-confirmed': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Staff confirms cancellation in Popin dashboard', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Confirmed' } } },
    },
    '/api/v1/video/webhook-events': {
      get: { tags: ['Video Calls (Popin)'], summary: 'List unmatched Popin webhook events', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/video/webhook-events/{id}/link': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Manually link unmatched webhook event to a session', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Linked' } } },
    },
    '/api/v1/webhooks/popin': {
      post: { tags: ['Video Calls (Popin)'], summary: 'Receive Popin call lifecycle webhooks (X-API-KEY required)', responses: { 200: { description: 'Processed' }, 401: { description: 'Invalid key' } } },
    },
    '/api/v1/app/config': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Public app payment flags & config', responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/home': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer home summary counts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/payables': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer released unpaid invoices', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/payments/orders': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Create/reuse Razorpay order for payable invoice', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Order created' } } },
    },
    '/api/v1/me/payments/verify': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Verify Razorpay signature and settle invoice', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Verified & settled' }, 400: { description: 'Bad signature' } } },
    },
    '/api/v1/me/payments': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer lists own online payment attempts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/payments/{id}': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer gets own online payment attempt', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 404: { description: 'Not found' } } },
    },
    '/api/v1/me/cod-requests': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer requests Cash on Delivery for invoice', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Requested' } } },
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer lists own COD requests', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/cod-requests/{id}/cancel': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Customer cancels COD request', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/online-payments': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Staff lists online payments', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/online-payments/{id}/recheck': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Run reconciliation recheck on pending payments', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Rechecked' } } },
    },
    '/api/v1/online-payments/{id}/review': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Clear needsReview flag with note', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Reviewed' } } },
    },
    '/api/v1/invoices/{id}/cod': {
      patch: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Enable/disable COD for an invoice', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/cod-requests': {
      get: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Staff lists COD requests', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/cod-requests/{id}/approve': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Approve and assign COD request', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Approved' } } },
    },
    '/api/v1/cod-requests/{id}/reject': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Reject COD request with reason', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Rejected' } } },
    },
    '/api/v1/cod-requests/{id}/collect': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Assigned staff marks COD cash collected', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Collected' } } },
    },
    '/api/v1/cod-requests/{id}/confirm': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Confirm cash received and post 4.22 CASH payment', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Confirmed' } } },
    },
    '/api/v1/webhooks/razorpay': {
      post: { tags: ['Customer App & Payments (Razorpay / COD)'], summary: 'Razorpay raw-body HMAC webhook endpoint', responses: { 200: { description: 'Processed' }, 400: { description: 'Invalid signature' } } },
    },
    '/api/v1/me/notifications': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'List own notifications (unread filter, pagination)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/notifications/unread-count': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'Get unread notification count', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/notifications/read-all': {
      post: { tags: ['Customer Notifications & Google Review'], summary: 'Mark all own notifications as read', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/me/notifications/{id}/read': {
      patch: { tags: ['Customer Notifications & Google Review'], summary: 'Mark single notification as read', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' }, 404: { description: 'Not found' } } },
    },
    '/api/v1/me/devices': {
      post: { tags: ['Customer Notifications & Google Review'], summary: 'Register push device token (moves to latest user)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Registered' } } },
      delete: { tags: ['Customer Notifications & Google Review'], summary: 'Remove push device token', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Removed' } } },
    },
    '/api/v1/me/notification-preferences': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'Get own push/sms/whatsapp preferences', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      patch: { tags: ['Customer Notifications & Google Review'], summary: 'Update own notification preferences', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/notification-settings': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'Admin get event channel settings', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
      put: { tags: ['Customer Notifications & Google Review'], summary: 'Admin update event channel settings', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/notification-deliveries': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'Admin list notification outbox deliveries', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/notification-deliveries/{id}/retry': {
      post: { tags: ['Customer Notifications & Google Review'], summary: 'Admin retry failed/dead delivery', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Queued' } } },
    },
    '/api/v1/review-settings': {
      put: { tags: ['Customer Notifications & Google Review'], summary: 'Admin configure Google Review link (https Google hosts only)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/complaints/{id}/review-share': {
      post: { tags: ['Customer Notifications & Google Review'], summary: 'Assigned engineer or admin shares Google Review link', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Shared' }, 429: { description: 'Cooldown/limit reached' } } },
    },
    '/api/v1/me/review-shares/{id}/opened': {
      post: { tags: ['Customer Notifications & Google Review'], summary: 'Customer records opening the Google Review link', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Recorded' } } },
    },
    '/api/v1/review-shares': {
      get: { tags: ['Customer Notifications & Google Review'], summary: 'Admin lists Google Review shares', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/widgets/token': {
      post: { tags: ['Mobile Widgets'], summary: 'Issue read-only widget token for current session', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Issued' } } },
      delete: { tags: ['Mobile Widgets'], summary: 'Revoke widget token for current session', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Revoked' } } },
    },
    '/api/v1/widgets/summary': {
      get: { tags: ['Mobile Widgets'], summary: 'Combined widget summary (attendance, tasks, reminders, bell) with ETag/304', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'X-Widget-Token', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 304: { description: 'Not Modified' }, 401: { description: 'Invalid/expired token' } } },
    },
    '/api/v1/widgets/tasks': {
      get: { tags: ['Mobile Widgets'], summary: 'Short widget task list by bucket (new/today/upcoming)', security: [{ bearerAuth: [] }], parameters: [{ in: 'header', name: 'X-Widget-Token', schema: { type: 'string' } }, { in: 'query', name: 'bucket', schema: { type: 'string', enum: ['new', 'today', 'upcoming'] } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/lookups': {
      get: { tags: ['Master Data & Categories'], summary: 'Active dropdown options by type (ETag/304, optional areaId/locationId)', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'types', schema: { type: 'string', example: 'SERVICE_CATEGORY,UNIT' } }, { in: 'query', name: 'areaId', schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' }, 304: { description: 'Not Modified' } } },
    },
    '/api/v1/master-types': {
      get: { tags: ['Master Data & Categories'], summary: 'List registered master data types and metadata', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/master-data/{type}': {
      get: { tags: ['Master Data & Categories'], summary: 'List master values for a type', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      post: { tags: ['Master Data & Categories'], summary: 'Create master value for a type', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Created' } } },
    },
    '/api/v1/master-data/{type}/{id}': {
      patch: { tags: ['Master Data & Categories'], summary: 'Update master value', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }, { in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
      delete: { tags: ['Master Data & Categories'], summary: 'Delete unused non-system master value', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }, { in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Deleted' }, 409: { description: 'Protected or in use' } } },
    },
    '/api/v1/master-data/{type}/{id}/status': {
      patch: { tags: ['Master Data & Categories'], summary: 'Activate or deactivate master value', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }, { in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/master-data/{type}/{id}/usage': {
      get: { tags: ['Master Data & Categories'], summary: 'Check reference usage counts for a master value', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }, { in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/master-data/{type}/{id}/history': {
      get: { tags: ['Master Data & Categories'], summary: 'Get audit history for a master value', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'type', required: true, schema: { type: 'string' } }, { in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/category-mappings/{sourceType}/{categoryId}': {
      get: { tags: ['Master Data & Categories'], summary: 'Get area/location mapping for a category', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'sourceType', required: true, schema: { type: 'string' } }, { in: 'path', name: 'categoryId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
      put: { tags: ['Master Data & Categories'], summary: 'Update area/location mapping for a category', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'sourceType', required: true, schema: { type: 'string' } }, { in: 'path', name: 'categoryId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Updated' } } },
    },
    '/api/v1/reminders/{id}/cancel': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'Cancel reminder and stop future occurrences', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/me/reminders': {
      get: { tags: ['Reminders & Super Admin Approvals'], summary: 'List own reminder assignments', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'status', schema: { type: 'string', enum: ['pending', 'completed', 'overdue'] } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/reminders/counts': {
      get: { tags: ['Reminders & Super Admin Approvals'], summary: 'Get own reminder pending/completed/overdue counts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/me/reminders/{assignmentId}/complete': {
      patch: { tags: ['Reminders & Super Admin Approvals'], summary: 'Mark own reminder assignment completed', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'assignmentId', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Completed' } } },
    },
    '/api/v1/approval-requests': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'Admin requests Super Admin approval for deactivate/archive/delete', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' }, 409: { description: 'Already open' } } },
      get: { tags: ['Reminders & Super Admin Approvals'], summary: 'List approval requests (Admin sees own, Super Admin all)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/approval-requests/{id}': {
      get: { tags: ['Reminders & Super Admin Approvals'], summary: 'Get approval request details and history', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/approval-requests/{id}/cancel': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'Requester cancels pending approval request', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Cancelled' } } },
    },
    '/api/v1/approval-requests/{id}/approve': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'SUPER_ADMIN approves and executes request (password re-entry required)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Executed' }, 403: { description: 'Wrong password or forbidden' } } },
    },
    '/api/v1/approval-requests/{id}/reject': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'SUPER_ADMIN rejects pending request with remarks', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Rejected' } } },
    },
    '/api/v1/approval-requests/{id}/retry': {
      post: { tags: ['Reminders & Super Admin Approvals'], summary: 'SUPER_ADMIN retries failed or stuck approval execution', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Retried' } } },
    },
    '/api/v1/reports': {
      get: { tags: ['Reports & Analytics'], summary: 'List reports the current user has permission to run', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/reports/{key}': {
      get: { tags: ['Reports & Analytics'], summary: 'Run a report with IST date filters, pagination, and full summary', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'key', required: true, schema: { type: 'string' } }, { in: 'query', name: 'from', schema: { type: 'string' } }, { in: 'query', name: 'to', schema: { type: 'string' } }, { in: 'query', name: 'page', schema: { type: 'integer' } }, { in: 'query', name: 'limit', schema: { type: 'integer' } }], responses: { 200: { description: 'Generated' }, 403: { description: 'Missing source permission' }, 404: { description: 'Not found' } } },
    },
    '/api/v1/reports/{key}/export': {
      get: { tags: ['Reports & Analytics'], summary: 'Export report as CSV (UTF-8 BOM) or XLSX', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'key', required: true, schema: { type: 'string' } }, { in: 'query', name: 'format', schema: { type: 'string', enum: ['csv', 'xlsx'] } }], responses: { 200: { description: 'File stream' }, 422: { description: 'Too many rows' } } },
    },
    '/api/v1/dashboard/summary': {
      get: { tags: ['Reports & Analytics'], summary: 'Permission-scoped management dashboard cards', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
    '/api/v1/report-exports': {
      get: { tags: ['Reports & Analytics'], summary: 'SUPER_ADMIN list report export audit logs', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Fetched' } } },
    },
  },
};

module.exports = swaggerSpec;

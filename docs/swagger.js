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
        summary: 'Password login (loginId, customerId, or mobile)',
        description:
          'Authenticates PASSWORD-method users using `loginId`, `customerId`, or `mobile` (e.g. `superadmin`, `CUS-000001`, or `9876543210`). Returns `{ otpRequired: true, challengeToken }` for CUSTOMER when `CUSTOMER_LOGIN_OTP_REQUIRED=true`. Locks account for `LOGIN_LOCK_MINUTES` after `LOGIN_MAX_FAILED` failures.',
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
                  website: { type: 'string', description: 'Honeypot field - leave empty' },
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
        responses: { 201: { description: 'Product created' } },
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
        responses: { 201: { description: 'Customer created' }, 409: errorResponse('Duplicate mobile/email', 'DUPLICATE_RESOURCE', 'Mobile number is already registered') },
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
      patch: {
        tags: ['Customers Management'],
        summary: 'Update customer profile fields and name',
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
        responses: { 200: { description: 'Customer type updated' } },
      },
    },
    '/api/v1/customers/{id}/mobile': {
      patch: {
        tags: ['Customers Management'],
        summary: 'Update customer mobile (revokes all sessions) - customer.manage only',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Customer mobile updated' }, 409: errorResponse('Duplicate mobile', 'DUPLICATE_RESOURCE', 'Mobile number is already registered') },
      },
    },
    '/api/v1/customers/{id}/status': {
      patch: {
        tags: ['Customers Management'],
        summary: 'Activate/deactivate customer - customer.manage only',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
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

    // ================= MODULE 4.10: SALES MANAGEMENT =================
    '/api/v1/sales': {
      post: {
        tags: ['Sales Management'],
        summary: 'Create a draft sale (supports Idempotency-Key header)',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'header', name: 'Idempotency-Key', schema: { type: 'string' } }],
        responses: { 201: { description: 'Sale created' } },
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
  },
};

module.exports = swaggerSpec;

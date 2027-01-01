const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const swaggerSpec = require('./docs/swagger');
const { enrichSwagger } = require('./docs/enrichSwagger');
const { env } = require('./config/env');
const connectDB = require('./config/db');
const { logger } = require('./config/logger');
const requestId = require('./middlewares/requestId');
const { globalRateLimiter } = require('./middlewares/rateLimiters');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');
const { startBackgroundJobs } = require('./services/jobs');
const v1Routes = require('./routes');

const app = express();
app.set('trust proxy', 1);

app.use(requestId);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
        imgSrc: ["'self'", 'data:', 'https://cdnjs.cloudflare.com', 'https://*.blob.vercel-storage.com'],
        fontSrc: ["'self'", 'data:', 'https://cdnjs.cloudflare.com'],
      },
    },
  })
);
app.use(
  cors({
    origin(_origin, callback) {
      return callback(null, true);
    },
    credentials: true,
    exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
  })
);
const { handleRazorpayWebhook } = require('./controllers/razorpayWebhook.controller');

// Raw body route MUST be mounted BEFORE express.json() for HMAC signature verification
app.post('/api/v1/webhooks/razorpay', express.raw({ type: 'application/json', limit: '100kb' }), handleRazorpayWebhook);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(hpp());
app.use(globalRateLimiter);
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(path.join(__dirname, 'public', 'uploads'))
);
app.use(
  '/storage/profilephoto',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(path.join(__dirname, 'storage', 'profilephoto'))
);
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Araanto Management System API is running',
    docs: '/api-docs',
    health: '/api/v1/health',
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

const SWAGGER_CDN_VERSION = '5.17.14';
const SWAGGER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Araanto Management System API Docs</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/${SWAGGER_CDN_VERSION}/swagger-ui.min.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/${SWAGGER_CDN_VERSION}/swagger-ui-bundle.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/${SWAGGER_CDN_VERSION}/swagger-ui-standalone-preset.min.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: '/api-docs.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout',
        persistAuthorization: true,
        validatorUrl: null,
      });
    };
  </script>
</body>
</html>`;

app.get('/api-docs.json', (_req, res) => {
  res.status(200).json(swaggerSpec);
});
app.get(['/api-docs', '/api-docs/'], (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(SWAGGER_HTML);
});

app.use('/api/v1', v1Routes);
enrichSwagger(swaggerSpec, v1Routes, '/api/v1');

app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    await connectDB();
    startBackgroundJobs();
    app.listen(env.PORT, () => {
      logger.info(`Server running on port ${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;

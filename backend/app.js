const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const requestLogger = require('./middleware/requestLogger');
const rateLimit = require('./middleware/rateLimit');
const sanitize = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const health = require('./controllers/healthController');

const app = express();
app.set('trust proxy', 1); // behind the gateway / nginx / Render: req.ip is the real client address

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // security headers
// CORS: only our React app (CLIENT_URL list) or local development origins
const allowed = env.CLIENT_URL.split(',').map((s) => s.trim());
const isLocal = (o) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.includes(origin) || (env.NODE_ENV !== 'production' && isLocal(origin))), credentials: true }));
app.use(requestLogger);                         // request id + Morgan access log -> Winston
app.use(express.json({ limit: '100kb' }));
app.use(sanitize);

// Only avatars are public static files. Medical documents are NOT (they need an authorized download).
app.use('/uploads/avatars', express.static(path.join(env.UPLOAD_DIR, 'avatars')));
app.get('/api/health', health.health);
app.get('/api/health/ready', health.ready);
app.use('/api', rateLimit({ name: 'global' })); // global rate limit per IP

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/doctors', require('./routes/doctorRoutes'));
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/consults', require('./routes/consultRoutes'));
app.use('/api/prescriptions', require('./routes/prescriptionRoutes'));
app.use('/api/records', require('./routes/recordRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/medicines', require('./routes/medicineRoutes'));
app.use('/api/documents', require('./routes/documentRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/audit', require('./routes/auditRoutes'));

app.use(notFound);     // error handling always last
app.use(errorHandler);
module.exports = app;

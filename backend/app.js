const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const logger = require('./middleware/logger');
const sanitize = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // security headers (images dusre origin se load ho sakein)
// CORS: sirf hamara React app (CLIENT_URL list) ya local development origins
const allowed = env.CLIENT_URL.split(',').map((s) => s.trim());
const isLocal = (o) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.includes(origin) || (env.NODE_ENV !== 'production' && isLocal(origin))), credentials: true }));
app.use(express.json({ limit: '100kb' }));
if (env.NODE_ENV !== 'test') app.use(logger);
app.use(sanitize);

// Sirf avatars public static hain. Medical documents NAHI (wo authorized download se milte hain).
app.use('/uploads/avatars', express.static(path.join(env.UPLOAD_DIR, 'avatars')));
app.get('/api/health', (req, res) => res.json({ success: true, message: 'MediConnect API is running' }));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/doctors', require('./routes/doctorRoutes'));
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/documents', require('./routes/documentRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

app.use(notFound);     // error handling hamesha last me
app.use(errorHandler);
module.exports = app;

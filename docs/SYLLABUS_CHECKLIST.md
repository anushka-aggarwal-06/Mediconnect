# MediConnect v3 - Syllabus and Project-Brief Coverage

Project 17: *Telemedicine & Doctor Appointment Platform with Video Consults* (Hitbullseye MERN projects).
Every topic of the 8 syllabus units is mapped to a real file you can open and explain in the viva.

## Unit 1 - Web fundamentals (CE-1)
| Topic | Where in MediConnect |
|---|---|
| HTML, CSS, Dev Tools | `frontend/index.html`, `src/index.css`, Bootstrap 5 layout |
| Git/GitHub | `.github/workflows/*` (CI/CD runs on every push) |
| JavaScript, DOM, events, ES6 | all React code; `src/utils/*` (pure ES6 modules) |
| Async JS, Fetch, Promises, async/await | `src/services/*` (Axios + async/await), `services/channels.js` (native `fetch`, `AbortSignal.timeout`) |
| NPM, Node basics, package.json | `backend/package.json`, `frontend/package.json`, scripts (`dev`, `test`, `lint`) |

## Unit 2 - Node.js fundamentals and core modules
| Topic | Where |
|---|---|
| Event loop, REPL, global objects | `server.js` (SIGTERM graceful shutdown, `process`), timers in `reminderJob.js` |
| CommonJS vs ES modules | backend = CommonJS (`require`), frontend = ES modules (`import`) |
| **fs, path** | `middleware/upload.js`, `models/MedicalDocument.js`, `config/logger.js` (log folder) |
| **Streams, Buffers** | prescription PDF **streamed** into the response (`services/pdfService.js`); `utils/crypto.js` uses Buffers; `gateway/gateway.js` pipes request/response streams |
| **http module, creating a server** | `server.js` (`http.createServer(app)`), **`gateway/gateway.js` and `notification-service/server.js` are written with only the core `http` + `net` modules** |
| **Events, EventEmitter** | `events/eventBus.js` (booking events -> notifications) |
| Error handling | `middleware/errorHandler.js`, `utils/errors.js` |
| npm packages, scripts, dependencies | `package.json` (dependencies vs devDependencies) |

## Unit 3 - Frontend basics, project and debugging
| Topic | Where |
|---|---|
| Bootstrap, component styling, reusable UI | `components/ui/*`, `DoctorCard`, `Modal`, `CheckoutModal` |
| JSON, Fetch/Axios | `services/api.js` (interceptors) |
| Frontend testing | `src/test/*.test.jsx` (Vitest + React Testing Library) |
| Polishing UI/UX | loading/empty/error states, toasts, notification bell, countdown timer |
| **Debugging Node apps, ESLint, logging** | `backend/eslint.config.js`, `frontend/eslint.config.js` (`npm run lint`); **Winston + Morgan** structured logs with request ids (`config/logger.js`, `middleware/requestLogger.js`) |

## Unit 4 - Express.js and REST APIs
| Topic | Where |
|---|---|
| Middleware (built-in, custom, error) | `middleware/requestLogger.js` (request id), `rateLimit.js`, `sanitize.js`, `validate.js`, `errorHandler.js` |
| Routing, route params, query params, body parsing | `routes/*`, `controllers/doctorController.js` (filters, sort, pagination) |
| REST design, CRUD, status codes (201, 400, 401, 403, 404, 409, 429, 502, 503) | all controllers |
| Validation, sanitization | `utils/validators.js`, `middleware/sanitize.js` (NoSQL-injection keys removed) |
| JWT, password hashing, auth + role middleware, protected routes | `middleware/auth.js`, `models/User.js` (bcrypt) |
| **File upload (Multer), cloud storage introduction** | `middleware/upload.js`, consult file sharing; S3 private bucket + signed URLs described in `README` (deployment) |
| Testing APIs with Postman | `docs/MediConnect.postman_collection.json` |

## Unit 5 - MongoDB and Mongoose (CE-2)
Schemas/models/validation (`models/*`), CRUD, `populate` (nested), **aggregation** (`reportService.js`, `doctorController.earnings`, `auditController.summary`), **indexes** (unique partial compound index on appointments, unique `{doctor,startAt}` on slots, TTL indexes on notifications and audit log), middleware (`pre('validate')`, `pre('deleteOne')`, error `post('save')`), virtuals, static + instance methods, referencing vs embedding (prescription embedded; patient/doctor referenced), custom errors, **field-level encryption via getters/setters** (`utils/crypto.js`).

## Unit 6 - React fundamentals
Components, props, state, hooks (`useState`, `useEffect`, `useRef`, `useMemo`, `useCallback`, **useReducer** in AuthContext), custom hooks (`useFetch`, `useDebounce`, `usePagination`), controlled forms, conditional rendering, lists + keys, **Context API** (`AuthContext`, `ToastContext`), React Router (route params, nested routes, protected + role routes), Axios integration, cleanup functions (timers, sockets, camera tracks in `VideoConsult.jsx`).

## Unit 7 - Full-stack integration
CORS (`app.js`), environment variables (`config/env.js`, `.env.example`), Vite proxy (`vite.config.js`, including WebSocket), JWT storage + Auth context, protected/role-based UI, CRUD full stack, loading/error states, **file upload with progress bar** (`consultService.uploadFile`), search/filters/pagination, form validation, integration + e2e tests (`backend/tests/api*.test.js`, `e2e/`).

## Unit 8 - Advanced backend and DevOps (this is what v3 adds)
| Topic | Where |
|---|---|
| **Microservices basics** | `notification-service/` is a separate process; the API calls it over HTTP (`services/channels.js`) and falls back to in-process delivery |
| **API gateway** | `gateway/gateway.js` - single entry point, routing table, rate limit, request id, WebSocket proxy |
| **Service discovery** | services register at `POST /_registry/register` and send heartbeats; gateway health-checks and round-robins (`/_gateway/status`) |
| **Logging, Winston/Morgan, structured logging** | `config/logger.js`, `middleware/requestLogger.js` (JSON lines, `logs/app.log`, `logs/error.log`) |
| **Caching, Redis, cache strategies** | `config/cache.js` - cache-aside + TTL + invalidate-on-write; Redis with in-memory fallback; also backs the rate limiter |
| **Docker basics, Dockerfile, Compose** | `backend/Dockerfile`, `frontend/Dockerfile` (multi-stage), `docker-compose.yml` (mongo, redis, api, gateway, notification, frontend, optional coturn) |
| **CI/CD, GitHub Actions, deploy workflow** | `.github/workflows/ci.yml` (lint, unit, integration, build, docker build), `deploy.yml` (Render + Vercel) |
| Deployment, cloud platforms, environment configs | `render.yaml`, `frontend/vercel.json`, `.env.example`, `.env.docker.example` |

## Project-brief requirements (Project 17 PDF)
| Requirement | Status / file |
|---|---|
| Doctor discovery by specialisation, city, language, fee, rating, next-available slot | `doctorController.list`, `slotService.nextAvailable`, `DoctorsPage.jsx` |
| Availability builder: weekly schedule, slot duration, leaves, buffer | `DoctorAvailability.jsx`, `PUT /doctors/me/schedule`, `utils/slots.js` |
| Slot generation from recurring rules, **time-zone safe** (DST) | `utils/timezone.js`, `services/slotService.js`; DST gap and overlap are unit tested |
| **Double-booking prevention** | atomic compare-and-set on `Slot` + unique `{doctor,startAt}` index + partial unique index on appointments |
| Hold -> pay -> confirm (payment verified, transaction-safe) | `POST /appointments/hold`, `/payments/order`, `/appointments/:id/confirm`; MongoDB transaction when on a replica set (Atlas) |
| Payment (Razorpay/Stripe) | `paymentService.js`: Razorpay orders/refunds + HMAC signature verification; **mock gateway** for the demo |
| Rescheduling and cancellation policy | `PATCH /reschedule` (max 2, not within 2 h), `PATCH /cancel` + refund 100% / 50% / 0% (`utils/cancellationPolicy.js`) |
| **Video consultation: WebRTC + Socket.io signalling + STUN/TURN** | `sockets/signaling.js`, `VideoConsult.jsx`, `utils/signing.js` (short-lived coturn credentials) |
| Chat, file sharing, **waiting room** | `consult:admit` flow, `chat:message`, `POST /consults/:id/files` |
| Short-lived room token after verifying both parties | `POST /consults/:id/token` |
| Digital prescription, medicine database, **signed PDF** | `Medicine` model + autocomplete, `pdfService.js` (pdfkit), HMAC signature, public `/verify/:code` |
| Patient health record vault (allergies, history timeline) | `HealthRecord`, `PatientRecords.jsx`, `GET /records/me` (own data only) |
| **Field-level encryption** of sensitive data | AES-256-GCM (`utils/crypto.js`) on reason, notes, prescription, allergies, conditions, history, chat |
| **Audit log** + access control + retention | `AuditLog` (TTL), `auditService.js`, admin `AdminAuditLogs.jsx` |
| Notifications: email, SMS, in-app reminders | `notificationService.js`, `channels.js` (SMTP / Twilio / MSG91 / mock), `reminderJob.js` (node-cron), `NotificationBell.jsx` |
| Doctor dashboard: earnings + consultation history | `EarningsPanel.jsx`, `GET /doctors/me/earnings` |
| Deployment blueprint (HTTPS, TURN, private files, backups, retention) | `README.md` section "Deployment" |

### Honest scope notes (say these confidently in the viva)
* Frontend is **React 18 + Vite in JavaScript** (the brief suggests TypeScript/Redux Toolkit; the syllabus teaches Context API + Bootstrap, which is what we use).
* Payments run in **mock mode** by default so no real money or keys are needed; Razorpay mode is implemented and enabled with two environment variables.
* Email/SMS use **mock providers** by default (messages are logged and shown in the notification-service outbox); real SMTP/Twilio/MSG91 are enabled via `.env`.
* The "two different networks" TURN proof must be done on the deployed site with a real TURN server (Metered, Twilio or the included coturn profile).

# MediConnect v3 - Telemedicine & Doctor Appointment Platform with Video Consults

Full-stack **MERN** application (React 18 + Vite, Express, MongoDB/Mongoose) with JWT auth and three role panels, extended in v3 with
real-time **WebRTC video consultations (Socket.io signalling)**, slot generation with **double-booking prevention**, **payments**, **signed PDF prescriptions**,
**field-level encryption + audit log**, **Redis caching**, **Winston/Morgan logging**, a small **microservice + API gateway**, **Docker** and **CI/CD**.
Coverage of every syllabus topic: see `docs/SYLLABUS_CHECKLIST.md`.

## 1. What each role can do
| Role | Features |
|---|---|
| **Patient** | search doctors (specialisation, city, language, fee, rating, available-on date, next free slot) - hold a slot and pay (5-minute hold) - reschedule / cancel with refund policy - join **video consult** (waiting room, chat, file share) - download **signed prescription PDF** - **health record vault** (allergies, conditions, history timeline) - rate doctors - notifications (in-app, email, SMS) |
| **Doctor** | **availability builder** (weekly hours, slot length, buffer, leave days, time zone) - accept / reject / complete - start video call, admit patient from waiting room - prescriptions with **medicine database autocomplete** (signed PDF) - patient safety summary (audited) - earnings dashboard + consultation history |
| **Admin** | platform overview (aggregations, revenue, system health, cache hit rate) - doctors / users / appointments management - **audit log viewer** (filters, retention) |
| **Anyone** | `/verify/<code>` checks that a prescription is genuine (no medical details revealed) |

## 2. Architecture
```
Browser (React, Vite :5173)
   | HTTP /api      | WebSocket /socket.io  (signalling only - video flows peer-to-peer or via TURN)
   v                v
[ API gateway :8080 ]  (optional in dev, used by Docker)  <---- services register themselves (service discovery)
   v                                  v
[ Express API + Socket.io :5001 ]   [ Notification microservice :6001 ]
   |  events (EventEmitter) -> notifications / audit / cache invalidation
   v                      v
MongoDB Atlas          Redis (cache, rate limit)   S3 / private files (optional)
```
Booking flow: **hold slot (atomic compare-and-set) -> create payment order -> gateway signs payment -> server verifies HMAC signature -> confirm (transaction when on a replica set) -> video room id created -> reminders by node-cron**.

## 3. Quick start (development)
Requirements: Node 20+ (22 recommended), a MongoDB (Atlas free M0 or local), optional Redis.

```bash
# backend
cd backend
cp .env.example .env        # fill MONGODB_URI; for secrets see below
npm install
npm run seed:reset          # demo data: 8 doctors, patients, appointments, 30 medicines
npm run dev                 # http://localhost:5001

# frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```
Generate the secrets once:
```bash
node -e "console.log('ENCRYPTION_KEY='+require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('JWT_SECRET='+require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('PDF_SIGNING_SECRET='+require('crypto').randomBytes(32).toString('hex'))"
```
> **Important:** losing `ENCRYPTION_KEY` makes encrypted records unreadable. Keep it safe, never commit `.env`.
> After pulling v3, run `npm install` in `backend/` and `frontend/` once (new packages: socket.io, pdfkit, winston, morgan, node-cron, ioredis, nodemailer, socket.io-client).

Demo logins (password `Demo@123`): `admin@mediconnect.demo`, `dr.sharma@mediconnect.demo`, `patient@mediconnect.demo`, `riya@mediconnect.demo`.

### Try the video consultation on one computer
1. Patient window: book a **video** appointment with Dr. Sharma, pay (mock gateway), open *My Appointments*.
2. Doctor window (private/incognito): login as `dr.sharma@mediconnect.demo` -> Appointments -> **Start**.
3. Patient clicks **Join** -> sees the waiting room -> doctor clicks **Admit patient** -> video connects. Try chat and file sharing.
(`CONSULT_STRICT_WINDOW=false` in `.env` lets you join at any time during the demo.)

## 4. Run everything with Docker
```bash
cp .env.docker.example .env.docker      # fill the secrets
docker compose up --build               # http://localhost:8080
docker compose exec api node utils/seed.js --reset
docker compose --profile turn up        # adds a coturn TURN server
```
Services: `frontend (nginx) -> gateway -> api -> mongo + redis`, `notification` registers itself with the gateway (`GET /_gateway/status`).

## 5. Testing, linting
| Command | What it runs |
|---|---|
| `cd backend && npm test` | model validation + business-logic unit tests (time zones/DST, slots, refund policy, encryption, signatures, cache) - **no database needed** |
| `npm run test:db` / `npm run test:v3` | integration tests on a real MongoDB; set `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/mediconnect_test` (database name must end in `_test`) |
| `cd frontend && npm test` | Vitest + React Testing Library |
| `npm run lint` (both) | ESLint |
| `python e2e/ui_e2e.py` | Playwright browser flow (optional) |
GitHub Actions (`.github/workflows/ci.yml`) runs lint + all tests + builds on every push.

## 6. Key API endpoints (new in v3)
| Endpoint | Purpose |
|---|---|
| `GET /api/doctors?specialization=&city=&language=&minRating=&availableOn=&sort=` | discovery with next-available slot |
| `GET /api/doctors/:id/slots?date=` | exact free slots (never cached) |
| `PUT /api/doctors/me/schedule` | availability builder (rules, slotMins, buffer, leaves, timezone) |
| `POST /api/appointments/hold` -> `POST /api/payments/order` -> `POST /api/appointments/:id/confirm` | hold, pay, confirm |
| `PATCH /api/appointments/:id/reschedule` / `cancel`, `GET .../cancel-preview` | reschedule, cancel with refund quote |
| `POST /api/consults/:id/token` | short-lived room token + ICE servers |
| socket events | `consult:join`, `consult:admit`, `webrtc:offer`, `webrtc:answer`, `webrtc:ice-candidate`, `chat:message`, `consult:joined` ... |
| `POST /api/appointments/:id/prescription`, `GET /api/prescriptions/:id/pdf`, `GET /api/prescriptions/verify/:code` | signed prescription |
| `GET /api/records/me`, `PUT /api/records/me` | patient vault (own records only) |
| `GET /api/notifications` | in-app notifications |
| `GET /api/audit` (admin) | audit trail |
| `GET /api/health`, `/api/health/ready` | liveness / readiness |

## 7. Security and privacy summary (good viva answers)
* **At rest:** AES-256-GCM field-level encryption (reason, notes, prescription, allergies, history, chat); Atlas encryption + private bucket for files.
* **In transit:** HTTPS everywhere (also required for camera access); WebRTC media is DTLS-SRTP encrypted.
* **Access control:** JWT + role middleware; `/records/me` takes identity from the token (no id to tamper with); doctors see a patient only with a live appointment; room tokens only for the two participants.
* **Audit:** every record view, download, prescription PDF, failed login and admin audit view is logged (TTL retention `AUDIT_RETENTION_DAYS`).
* **Integrity:** prescriptions carry an HMAC signature, verified by `/verify/:code`; payments are accepted only with a valid gateway signature (constant-time compare).
* **Abuse protection:** helmet, CORS allow-list, NoSQL-injection sanitising, rate limiting (Redis-backed), Multer size/type limits.

## 8. Deployment
1. **Database:** MongoDB Atlas (enable encryption at rest, restrict network access, turn on automated backups). Atlas is a replica set, so confirm uses real transactions.
2. **API + signalling:** Render / Railway / EC2 with WebSocket support (`render.yaml` included). Set `NODE_ENV=production`, `MONGODB_URI`, `REDIS_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, `PDF_SIGNING_SECRET`, `CLIENT_URL`, `PUBLIC_URL`.
3. **Frontend:** Vercel (`frontend/vercel.json`); set `VITE_API_URL=https://<api>/api` and `VITE_SOCKET_URL=https://<api>`.
4. **TURN (mandatory in production):** Metered/Twilio, or self-hosted coturn (`docker compose --profile turn`). Set `TURN_URLS` and either `TURN_USERNAME`/`TURN_CREDENTIAL` or `TURN_SECRET` (short-lived credentials).
5. **Proof for evaluation:** open a consultation on two devices on **different networks** (e.g. Wi-Fi and mobile data). The call screen shows `relay (TURN)` or `direct` under the title.
6. **Files:** keep medical files in a private bucket with short-lived signed URLs; log every access (already done for downloads).
7. **Retention:** documented policy = notifications 90 days, audit log `AUDIT_RETENTION_DAYS`, backups per Atlas schedule.
8. **CI/CD:** add `RENDER_DEPLOY_HOOK_URL`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` as repository secrets; `deploy.yml` deploys after CI passes.

## 9. Folder structure (v3)
```
mediconnect/
├── backend/   config/ (env, db, logger, cache)  controllers/  events/  middleware/  models/  routes/
│              services/ (appointment, slot, payment, notification, reminderJob, pdf, consult, audit, channels)
│              sockets/signaling.js  utils/ (timezone, slots, crypto, signing, cancellationPolicy, validators, seed)  tests/
├── frontend/  src/ components/  pages/ (patient, doctor, admin, VideoConsult, VerifyPrescription)  services/  context/  hooks/  utils/  test/
├── gateway/ + notification-service/    (Node core modules only)
├── docker-compose.yml, render.yaml, .github/workflows/ (ci.yml, deploy.yml)
└── docs/ (SYLLABUS_CHECKLIST.md, Postman collection)
```

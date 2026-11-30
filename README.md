# MediConnect – Healthcare & Doctor Appointment Management Platform

Full-stack MERN application: **React (Vite) + Express + MongoDB (Mongoose)** with JWT authentication and three role-based panels (Patient, Doctor, Admin).

## 1. What it does
| Role | Features |
|---|---|
| **Patient** | Register / login, dashboard, search + filter + sort doctors (paginated), view doctor profile, book appointments in free slots, appointment history with status filter + cancel, upload medical documents (upload progress bar) and attach them to an appointment, view prescriptions, update profile / photo / password |
| **Doctor** | Login, dashboard, accept / reject / complete appointments, view patient details and attached documents, write prescriptions, manage weekly availability, edit professional profile |
| **Admin** | Platform overview (aggregation reports), add / edit / deactivate / delete doctors, manage users and roles, view all appointments |

## 2. Architecture
```
React (Vite, port 5173)
  pages -> components -> hooks / context (useReducer) -> services (Axios)
        |  /api/*  (Vite proxy in development, CORS in production)
        v
Express (port 5001)
  helmet -> cors -> json -> logger -> sanitize -> routes -> protect/authorize -> controller -> service
        |
        v
Mongoose models (User, Doctor, Appointment, MedicalDocument)  ->  MongoDB Atlas
```
Request flow: **React component -> Axios service -> Express route -> middleware -> controller -> service -> Mongoose -> MongoDB -> JSON response -> React state -> UI update**.

## 3. Folder structure
```
mediconnect/
├── backend/
│   ├── config/        env.js, db.js (Atlas connection)
│   ├── controllers/   auth, user, doctor, appointment, document, report
│   ├── middleware/    auth (JWT + roles), sanitize, validate, upload (Multer), errorHandler, logger
│   ├── models/        User, Doctor, Appointment, MedicalDocument
│   ├── routes/        one file per resource
│   ├── services/      appointmentService (booking rules), reportService (aggregation)
│   ├── utils/         errors (custom classes), pagination, validators, token, seed.js
│   ├── uploads/       documents/ (private), avatars/ (public)
│   ├── tests/         models.test.js (no DB), api.test.js (real MongoDB)
│   ├── server.js, app.js, .env.example
├── frontend/src/
│   ├── components/    ui/ (Modal, Pagination, FormField...), layout/ (Navbar, Sidebar...), DoctorCard, AppointmentTable
│   ├── pages/         public pages + patient/ doctor/ admin/
│   ├── context/       AuthContext, ToastContext (both useReducer)
│   ├── hooks/         useFetch, useDebounce, usePagination
│   ├── routes/        AppRoutes (nested routes), ProtectedRoute, RoleGuard
│   ├── services/      api.js (Axios instance + interceptors) + one service per resource
│   ├── utils/         validators, format
│   └── test/          Vitest tests
├── e2e/ui_e2e.py      browser test (Playwright)
├── docs/              SYLLABUS_CHECKLIST.md, Postman collection, screenshots/
└── README.md, .gitignore
```

## 4. Setup

### 4.1 MongoDB Atlas (about 10 minutes)
1. Create a free account at https://www.mongodb.com/atlas and create a free **M0** cluster.
2. **Database Access** -> add a database user (username + password).
3. **Network Access** -> add your IP address (or `0.0.0.0/0` for a demo).
4. **Connect -> Drivers** -> copy the connection string and replace `<db_password>`. If the password has special characters (`@ : / ?`) URL-encode them. Add the database name `mediconnect` before the `?`.

A local MongoDB also works: `MONGODB_URI=mongodb://127.0.0.1:27017/mediconnect`.

### 4.2 Run (macOS / Linux)
```bash
# Terminal 1 - backend
cd backend
cp .env.example .env          # then edit .env: set MONGODB_URI and JWT_SECRET
npm install
npm run seed                  # demo data (8 doctors, 5 patients, ~50 appointments, 1 admin)
npm start                     # http://localhost:5001

# Terminal 2 - frontend
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```
**Windows:** use `copy .env.example .env` instead of `cp`.
Open **http://localhost:5173**. (The API uses port 5001 because macOS reserves 5000 for AirPlay.)

### 4.3 Environment variables
| File | Variable | Meaning |
|---|---|---|
| backend/.env | `MONGODB_URI` | Atlas (or local) connection string |
| backend/.env | `JWT_SECRET` | secret used to sign tokens - use a long random string |
| backend/.env | `JWT_EXPIRES_IN` | token lifetime (default `1d`) |
| backend/.env | `CLIENT_URL` | allowed front-end origin(s) for CORS |
| backend/.env | `PORT`, `MAX_UPLOAD_MB` | API port (5001), document size limit (5) |
| frontend/.env | `VITE_API_URL` | `/api` in development (proxy); full backend URL in production |

Never commit `.env`. Secrets exist only in the backend; the frontend never sees them.

### 4.4 Demo logins (password `Demo@123`)
| Role | Email |
|---|---|
| Admin | admin@mediconnect.demo |
| Doctor | dr.sharma@mediconnect.demo (also dr.verma@, dr.gill@, dr.kapoor@, dr.singh@, dr.mehta@, dr.malhotra@, dr.bedi@) |
| Patient | patient@mediconnect.demo (also riya@, karan@, simran@, arjun@) |

`npm run seed:reset` deletes everything and reseeds.

## 5. REST API
All responses are JSON: `{ success: true, ... }` or `{ success: false, message, errors? }`. Protected routes need `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /api/auth/register | public | register a patient |
| POST | /api/auth/login | public | login, returns JWT |
| GET / PUT | /api/auth/me | logged in | current user / update name, phone |
| PATCH | /api/auth/password | logged in | change password |
| POST | /api/auth/me/avatar | logged in | profile photo (Multer, images, 2 MB) |
| GET | /api/doctors?q=&specialization=&minFee=&maxFee=&sort=&page=&limit= | public | search, filter, sort, paginate |
| GET | /api/doctors/specializations | public | filter options |
| GET | /api/doctors/:id , /api/doctors/:id/slots?date= | public | profile, free/booked slots |
| GET / PUT | /api/doctors/me/profile | doctor | own professional details |
| PUT | /api/doctors/me/availability | doctor | weekly slots |
| GET | /api/doctors/admin/all | admin | all doctors incl. inactive |
| POST / PUT / DELETE | /api/doctors , /api/doctors/:id | admin | create, update, delete |
| POST | /api/appointments | patient | book |
| GET | /api/appointments/my , /doctor , / | patient, doctor, admin | paginated lists (`status`, `date`) |
| GET | /api/appointments/:id | owner patient, owner doctor, admin | details |
| PATCH | /api/appointments/:id/cancel | patient, admin | cancel |
| PATCH | /api/appointments/:id/status | owner doctor | confirm, reject, complete, cancel |
| POST | /api/appointments/:id/prescription | owner doctor | embedded prescription |
| GET | /api/appointments/:id/documents | owner patient, owner doctor, admin | attached documents |
| POST | /api/documents | patient | upload (multipart `file`, `title`, `appointment?`) |
| GET | /api/documents/my | patient | own documents (paginated) |
| GET | /api/documents/:id/download | owner, appointment's doctor, admin | authorized download |
| DELETE | /api/documents/:id | owner, admin | delete record and file |
| GET / PATCH / DELETE | /api/users , /api/users/:id | admin | list, role / active, delete |
| GET | /api/reports/summary , /by-doctor , /monthly | admin | aggregation reports |

A Postman collection is in `docs/MediConnect.postman_collection.json` (run **Login** first - it saves the token).

## 6. Security
bcrypt password hashing (pre-save hook) · JWT in the Authorization header · role-based authorization + ownership checks · input validation (Mongoose + custom) · sanitization (HTML tags removed, `$`/`.` keys removed against NoSQL injection) · helmet security headers · CORS allow-list · secrets in `.env` · uploads limited by type and size, documents are never served statically.
Known limitation: the JWT is stored in `localStorage` (acceptable for coursework; httpOnly cookies are safer for production).

## 7. Tests
```bash
cd backend  && npm test            # 9 unit tests, no database needed
cd backend  && npm run test:db     # 23 integration tests on a REAL MongoDB
cd frontend && npm test            # 13 component / logic tests
python3 e2e/ui_e2e.py              # 51 browser checks (needs everything running; see the file header)
```
`test:db` wipes its database, so it only runs on a database whose name ends with `_test`:
`TEST_MONGODB_URI="mongodb+srv://.../mediconnect_test?..." npm run test:db`.

**Verified in the development environment** (Linux, Node 22, MongoDB 8.3 local server, headless Chromium): 9/9 unit, 23/23 integration, 13/13 frontend, 51/51 browser checks, production build OK.
**Not verified:** a live MongoDB Atlas connection (needs your own cluster and credentials - the same Mongoose code and driver are used for local and Atlas), macOS / Windows machines, Firefox / Safari, the Postman application itself.

## 8. Troubleshooting
| Symptom | Fix |
|---|---|
| `MONGODB_URI is not set` | copy `backend/.env.example` to `backend/.env` and fill it in |
| `bad auth` / `ENOTFOUND` / timeout on start | wrong Atlas user or password (URL-encode special characters), or your IP is not in Atlas Network Access |
| "Cannot reach the server" (or an empty error) in the browser | the backend is not running or crashed on start. Look at the backend terminal for the reason (usually the MongoDB connection), then check http://localhost:5001/api/health |
| `Port 5001 already in use` | change `PORT` in `backend/.env` and the proxy target in `frontend/vite.config.js` |
| No doctors on the page | run `npm run seed` in `backend` |

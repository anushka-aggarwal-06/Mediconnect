# MediConnect – Syllabus Checklist & Viva Guide (Units 5, 6, 7)

"Verified" = covered by an automated test that was actually run (see README section 7). **Atlas itself was not tested**: all database tests ran on a local MongoDB server using the same Mongoose code.

## Unit 5 – MongoDB & Mongoose
| Concept | Where it is demonstrated | Verified by |
|---|---|---|
| MongoDB setup, Atlas connection | `backend/config/db.js`, `server.js` (server starts only after the DB connects), `.env.example` | local MongoDB (Atlas: your cluster, untested) |
| CRUD operations | Doctors: `doctorController` create / list / update / remove. Appointments, documents, users: create, read, update, delete | api.test.js |
| Mongoose setup, schemas, models | `backend/models/` (User, Doctor, Appointment, MedicalDocument) | models.test.js |
| Schema validation | `required`, `minlength`, `min/max`, `match`, `enum`, custom validators in every model | models.test.js, api.test.js (400 + messages) |
| Queries: find, findOne, findById | `doctorController.list` (find + filter), `User.findByEmailWithPassword` (findOne), `appointmentController` (findById) | api.test.js |
| Populate | `doctors?...` populates `user`; appointments use a **nested populate** (appointment -> doctor -> user) | api.test.js |
| Aggregation pipeline | `services/reportService.js`: `$group`, `$lookup`, `$unwind`, `$project`, `$sort`, `$substrBytes`; shown on the Admin overview | api.test.js (totals cross-checked with countDocuments) |
| Indexing and performance | Doctor: compound `{specialization, fee}`, text index; Appointment: `{patient, date}`, `{doctor, status, date}`; Document: `{patient, createdAt}` | api.test.js reads the indexes from MongoDB |
| Compound index | **Unique partial compound index** `{doctor, date, slot}` where `holdsSlot: true` - the database itself refuses a double booking, while cancelled slots can be reused | api.test.js (race of 2 simultaneous requests: one 201, one 409; direct insert is rejected) |
| Middleware (pre / post hooks) | `User.pre('save')` hashes the password; `post('save')` error hooks turn duplicate keys into 409; `Doctor.pre('validate')` cleans availability; `Appointment.pre('validate')` sets `holdsSlot`; `MedicalDocument.pre('deleteOne')` deletes the file | models.test.js, api.test.js (file really removed from disk) |
| Virtual properties | `User.initials`, `Doctor.availableDays`, `Appointment.isUpcoming`, `MedicalDocument.sizeLabel` | models.test.js |
| Static and instance methods | statics: `User.findByEmailWithPassword`, `Doctor.specializations`, `Appointment.isSlotFree`, `Appointment.statusStats`; methods: `comparePassword`, `slotsForDay` | models.test.js, api.test.js |
| Relationships; referencing vs embedding | **Referenced:** Doctor -> User, Appointment -> patient and doctor, Document -> patient and appointment. **Embedded:** Doctor.availability, Appointment.prescription | - |
| Error handling, custom error classes, validation errors | `utils/errors.js` (AppError, NotFoundError, ConflictError...), `middleware/errorHandler.js` maps Mongoose ValidationError, CastError, duplicate key, JWT, Multer | models.test.js, api.test.js |

## Unit 6 – React
| Concept | Where | Verified by |
|---|---|---|
| Setup with Vite | `frontend/` (`vite.config.js`, `npm run dev`) | build + browser test |
| JSX, components, functional components | every file in `components/` and `pages/` | frontend + browser tests |
| Props and state | `DoctorCard(doctor)`, `Pagination(pagination, onPage)`, `AppointmentTable(appointments, role, renderActions)`; state with `useState` in forms and pages | frontend tests |
| useState, useEffect | forms; `useFetch`; debounced search; slot reset when the date changes; cleanup flags | browser test |
| Event handling, forms, controlled components | `LoginPage`, `RegisterPage`, `DoctorFormModal` (`value` + `onChange`, `preventDefault`) | browser test |
| Conditional rendering | `ConfirmModal`, `Modal` (`show`), loading / error / empty states, role-based buttons | frontend + browser tests |
| Lists and keys | doctor cards, appointment rows, slots, medicines (`key=`) | browser test |
| useContext | `useAuth()`, `useToast()` | browser test |
| useReducer | `AuthContext` (`authReducer`: SET_SESSION, UPDATE_USER, LOGOUT), `ToastContext` (ADD, REMOVE) | frontend tests (reducer) |
| Custom hooks | `useFetch`, `useDebounce`, `usePagination` | browser test |
| React Router, route parameters, nested routes | `routes/AppRoutes.jsx`: `/doctors/:id`, `/app/doctor/appointments/:id`; layouts with `<Outlet />`; `RoleGuard` nested guard | frontend + browser tests |
| API integration (Axios) | `services/api.js` and one service per resource | browser test |
| State management, Context API, prop drilling | Login state lives in Context, so `Navbar`, `Sidebar`, `DashboardLayout` and pages read the user without receiving it through every component in between (that is how prop drilling is avoided). One-level prop passing example: `DashboardLayout -> Sidebar(role, open, onNavigate)` | - |
| Styling | Bootstrap 5 + Bootstrap Icons + `index.css` (Tailwind is not used) | browser test (desktop and mobile) |

## Unit 7 – Full-stack integration
| Concept | Where | Verified by |
|---|---|---|
| React <-> Express | Axios services -> `/api/*` -> Express routes | browser test |
| CORS | `backend/app.js` (allow-list from `CLIENT_URL`, local origins in development) | api.test.js indirectly; README |
| Environment variables (dotenv) | `backend/config/env.js`, `.env.example` (both apps) | server start |
| Proxy | `frontend/vite.config.js` proxies `/api` and `/uploads` to port 5001 | browser test |
| Authentication flow, JWT generation and storage | login -> `utils/token.js` signs `{id, role}` -> `localStorage` (`mc_token`) -> Axios request interceptor adds the header | api.test.js, browser test |
| Auth Context, login, logout | `context/AuthContext.jsx` (restores the session from `/auth/me`, reacts to expired tokens through the response interceptor) | browser test |
| Protected routes, role-based UI | `ProtectedRoute`, `RoleGuard`, role-specific `Sidebar` menus; server side `protect` + `authorize` | frontend + api + browser tests |
| Full-stack CRUD | Admin -> Doctors (create / edit / deactivate / delete with confirm and error messages) | api + browser tests |
| Loading, error and empty states | `Spinner`, `ErrorAlert` (with Retry), `EmptyState` on every list | browser test |
| File upload with progress | `PatientDocuments`: FormData + `onUploadProgress` -> progress bar; backend Multer (type and size limits) | api.test.js, browser test (progress bar itself is shown only while uploading) |
| Search, filters, frontend pagination | `DoctorsPage` (search, specialization, max fee, sort, page - kept in the URL), `Pagination` component + backend `skip/limit` | api + browser tests |
| Form validation | `utils/validators.js` (client) + Mongoose and `utils/validators.js` (server) | frontend tests, api.test.js |
| User-friendly errors, UX | `getErrorMessage`, toasts, confirm modals, debounce, responsive sidebar | browser test |
| Integration testing, debugging | `backend/tests/api.test.js`, `e2e/ui_e2e.py` | run results in README |

## How the pieces talk (booking example)
1. `DoctorDetailPage` -> `handleBook()` validates the form, then calls `appointmentService.book()`.
2. Axios adds `Authorization: Bearer <token>` and sends `POST /api/appointments`.
3. Express: helmet -> cors -> `express.json()` -> logger -> sanitize -> route -> `protect` (verifies JWT, loads user) -> `authorize('patient')` -> `validate(checkBooking)`.
4. `appointmentController.book` -> `appointmentService.book`: doctor exists, date not past, slot in the doctor's availability, slot free, then `Appointment.create`.
5. MongoDB: the unique partial index guarantees no duplicate even if two requests arrive together.
6. JSON response `201` (or `409` with a message) -> the page shows a toast and navigates to My Appointments.

## Viva questions (short answers)
1. **MongoDB kya hai?** NoSQL document database; data JSON jaise documents me collections me store hota hai.
2. **Mongoose kyun?** ODM hai: schema, validation, hooks, populate deta hai; JS objects aur MongoDB documents ke beech bridge.
3. **Schema aur Model?** Schema structure + rules batata hai; Model us schema se collection ke saath kaam karne wali class hai.
4. **Referencing vs Embedding?** Reference = doosre document ka `_id` rakhna (User, Doctor alag). Embedding = data usi document ke andar (availability, prescription, kyunki wo sirf usi ke hain).
5. **Populate kya karta hai?** Reference wale `_id` ko asli document se replace karta hai (appointment ke andar doctor aur user ka naam).
6. **Aggregation pipeline?** Stages ki chain (`$group`, `$lookup`...) jisme data ek stage se doosre me jata hai; hum reports (doctor wise count, revenue) banate hain.
7. **Index kyun?** Search fast karne ke liye. Compound index kai fields par; **unique partial index** ne hamare project me double booking database level par roki.
8. **Partial index kyun?** Cancelled appointment ka slot dobara book hona chahiye, isliye unique rule sirf `holdsSlot: true` documents par lagta hai.
9. **Pre aur post hooks?** Operation se pehle / baad chalne wale functions: `pre('save')` password hash karta hai; `post('save')` duplicate error ko 409 me badalta hai.
10. **Virtual?** Database me store nahi hota, calculate hota hai (`initials`, `sizeLabel`).
11. **Static vs method?** Static model par (`Appointment.isSlotFree`), method ek document par (`user.comparePassword`).
12. **Validation error kahan se aata hai?** Mongoose schema rules se; errorHandler use 400 aur messages ki list me badal deta hai.
13. **CastError?** Galat `ObjectId` (jaise `/doctors/abc`) par aata hai; hum 400 dete hain.
14. **Password hashing?** bcrypt salt ke saath one-way hash; sirf hash store hota hai, `select: false` se query me bhi nahi aata.
15. **JWT kaise kaam karta hai?** Login par server `{id, role}` sign karke token deta hai; client har request me header me bhejta hai; server secret se verify karta hai.
16. **401 vs 403?** 401 = login nahi / token galat; 403 = login hai par permission nahi.
17. **NoSQL injection?** `{"$gt": ""}` jaise operators body me bhejna. Hamara sanitize middleware `$` wale keys hata deta hai.
18. **CORS kya hai? Proxy kyun?** Browser dusre origin ke response ko tabhi padhne deta hai jab server allow kare. Development me Vite proxy `/api` ko backend tak bhejta hai, isliye CORS ki dikkat nahi aati.
19. **useReducer kab?** Jab state ke kai actions ho (login, logout, update). `AuthContext` aur `ToastContext` me use hua.
20. **Context API aur prop drilling?** Prop drilling = data beech ke components se pass karna. Context se user seedha Navbar, Sidebar, pages me milta hai.
21. **Custom hook?** Reusable logic wala function jo `use` se shuru hota hai (`useFetch`: data, loading, error).
22. **Protected route aur role guard?** Client side UI guard (login / role check). Asli security server ke `protect` + `authorize` me hai.
23. **Nested routes aur `Outlet`?** Parent layout (sidebar) fixed rehta hai, child page `<Outlet />` me badalta hai.
24. **Upload progress kaise?** Axios `onUploadProgress` loaded/total deta hai; usse progress bar ki width set hoti hai. (`fetch` me ye nahi hota.)
25. **Documents static folder me kyun nahi?** Private reports hain. Download endpoint token check karta hai (owner, us appointment ka doctor, admin).
26. **Pagination kaise?** Frontend `?page=2&limit=6` bhejta hai; backend `skip/limit` lagata hai aur `{page, pages, total}` wapas deta hai.
27. **Debounce kyun?** Har key par API call na ho; typing rukne ke 400ms baad hi search chalta hai.
28. **Duplicate booking kaise roki?** Do layers: service me slot free check (friendly message), aur database ka unique partial index (race condition me bhi 409).
29. **Controller aur service me fark?** Controller request/response sambhalta hai; service me business rules hain (booking rules, reports).
30. **Atlas aur local MongoDB me kya fark?** Atlas cloud hosted hai (connection string `mongodb+srv://`), local aapke computer par. Code same hai, sirf `MONGODB_URI` badalta hai.

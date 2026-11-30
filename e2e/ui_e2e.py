"""Browser end-to-end test (Playwright + Chromium). Drives the REAL app: React -> Express -> MongoDB.
Prerequisites: MongoDB running, `npm run seed:reset` in backend, backend on :5001, frontend (npm run dev) on :5173.
Run: python3 e2e/ui_e2e.py"""
import datetime, os, re, sys
from playwright.sync_api import sync_playwright, expect

U = "http://localhost:5173"
SHOTS = os.path.join(os.path.dirname(__file__), "..", "docs", "screenshots")
os.makedirs(SHOTS, exist_ok=True)
results = []
def check(name, cond):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, flush=True)

d = datetime.date.today()
while d.weekday() != 0 or d <= datetime.date.today(): d += datetime.timedelta(days=1)
MONDAY = (d + datetime.timedelta(days=28)).isoformat()   # seed ke future appointments se door
open("/tmp/e2e-report.pdf", "w").write("%PDF-1.4 e2e test report")
EMAIL, PW = "e2e.patient@example.com", "secret12"

def login_as(page, email, password="Demo@123"):
    page.goto(U + "/login"); page.fill("#email", email); page.fill("#password", password)
    page.click("button:has-text('Login')"); page.wait_for_url(re.compile(r".*/app/.*"))
def logout(page):
    page.click("button:has-text('Logout')"); page.wait_for_url(U + "/")
def toast(page, text):
    page.wait_for_selector(f".mc-toast:has-text('{text}')", timeout=8000); return True
def book(page, doctor_query, slot_label, reason):
    page.goto(f"{U}/doctors?q={doctor_query}"); page.wait_for_selector(".doctor-card")
    page.locator("text=Book Appointment").first.click(); page.wait_for_selector("input#date")
    page.fill("input#date", MONDAY); page.wait_for_selector(f"button:has-text('{slot_label}')")
    page.click(f"button:has-text('{slot_label}')"); page.fill("#reason", reason); page.click("button:has-text('Confirm Booking')")

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True); pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))

    # ---------- A. public pages ----------
    pg.goto(U); pg.wait_for_selector(".doctor-card")
    check("Home shows 3 featured doctors", pg.locator(".doctor-card").count() == 3)
    pg.screenshot(path=SHOTS + "/01-home.png")
    pg.goto(U + "/doctors"); pg.wait_for_selector(".doctor-card")
    check("Doctors page: 6 cards on page 1 with pagination", pg.locator(".doctor-card").count() == 6 and pg.locator("text=Page 1 of 2").count() == 1)
    pg.screenshot(path=SHOTS + "/02-find-doctors.png")
    pg.click("button:has-text('Next')"); pg.wait_for_selector("text=Page 2 of 2"); pg.wait_for_timeout(300)
    check("Pagination: page 2 shows the remaining 2 doctors and updates the URL", pg.locator(".doctor-card").count() == 2 and "page=2" in pg.url)
    pg.goto(U + "/doctors"); pg.wait_for_selector(".doctor-card")
    pg.fill("input[aria-label='Search doctors']", "heart"); pg.wait_for_function("document.querySelectorAll('.doctor-card').length === 2")
    check("Search 'heart' (debounced) finds 2 doctors and keeps q in the URL", "q=heart" in pg.url)
    pg.fill("input[aria-label='Search doctors']", ""); pg.wait_for_function("document.querySelectorAll('.doctor-card').length === 6")
    pg.select_option("select[aria-label='Specialization']", "Dermatologist"); pg.wait_for_function("document.querySelectorAll('.doctor-card').length === 2")
    check("Specialization filter works", True)
    pg.select_option("select[aria-label='Sort']", "fee_asc"); pg.wait_for_timeout(600)
    check("Sort by fee low to high puts the cheapest first", "₹450" in pg.locator(".doctor-card").first.inner_text())
    pg.goto(U + "/doctors?q=zzzz"); pg.wait_for_selector("text=No doctors found")
    check("Empty state for no results", True)
    pg.goto(U + "/app"); pg.wait_for_url(re.compile(r".*/login"))
    check("Protected route: anonymous /app redirects to /login", True)

    # ---------- B. register ----------
    pg.goto(U + "/register"); pg.click("button:has-text('Register')")
    check("Register: empty form shows validation messages", pg.locator(".invalid-feedback").count() >= 3)
    pg.screenshot(path=SHOTS + "/03-register-validation.png")
    pg.fill("#name", "E2E Patient"); pg.fill("#email", EMAIL); pg.fill("#phone", "9000000009"); pg.fill("#password", PW); pg.fill("#confirm", PW)
    pg.click("button:has-text('Register')"); pg.wait_for_url(re.compile(r".*/app/patient"))
    check("Register: success redirects to the patient dashboard with a toast", toast(pg, "Account created"))
    pg.wait_for_selector("text=Hello, E2E")

    # ---------- C. booking + cancel + rebook ----------
    pg.goto(f"{U}/doctors?q=sharma"); pg.wait_for_selector(".doctor-card"); pg.locator("text=Book Appointment").first.click()
    pg.wait_for_selector("input#date"); pg.fill("input#date", MONDAY); pg.wait_for_selector("button:has-text('10:00 AM')")
    pg.click("button:has-text('Confirm Booking')")
    check("Booking: submitting without slot/reason shows validation", pg.locator("text=Please select a time slot").count() == 1 and pg.locator("text=Please describe your problem").count() == 1)
    pg.click("button:has-text('10:00 AM')"); pg.fill("#reason", "Chest discomfort while climbing stairs")
    pg.screenshot(path=SHOTS + "/04-booking.png", full_page=True)
    pg.click("button:has-text('Confirm Booking')"); pg.wait_for_url(re.compile(r".*/app/patient/appointments"))
    check("Booking succeeds and opens My Appointments", toast(pg, "Appointment requested"))
    pg.wait_for_selector("tbody tr")
    check("Appointment appears as pending", pg.locator("tbody .badge:has-text('pending')").count() == 1)
    pg.click("tbody button.btn-outline-danger:has-text('Cancel')"); pg.wait_for_selector(".modal:has-text('Cancel appointment?')")
    pg.click("button:has-text('Yes, cancel')")
    check("Cancel appointment through the confirm modal", toast(pg, "Appointment cancelled"))
    pg.click("button.nav-link:has-text('cancelled')"); pg.wait_for_selector("tbody .badge:has-text('cancelled')")
    check("Cancelled appointment is listed under the cancelled tab", True)
    pg.goto(f"{U}/doctors?q=sharma"); pg.wait_for_selector(".doctor-card"); pg.locator("text=Book Appointment").first.click()
    pg.wait_for_selector("input#date"); pg.fill("input#date", MONDAY); pg.wait_for_selector("button:has-text('10:00 AM')")
    check("Cancelled slot is free again (not marked booked)", pg.locator("button:has-text('10:00 AM (booked)')").count() == 0)
    pg.click("button:has-text('10:00 AM')"); pg.fill("#reason", "Rebooking after cancelling earlier"); pg.click("button:has-text('Confirm Booking')")
    pg.wait_for_url(re.compile(r".*/app/patient/appointments")); toast(pg, "Appointment requested")

    # ---------- D. documents (upload with progress, download, attach) ----------
    pg.goto(U + "/app/patient/documents"); pg.wait_for_selector("text=No documents yet")
    pg.click("button:has-text('Upload document')")
    check("Documents: empty upload shows validation", pg.locator("text=Title must be at least 2 characters").count() == 1 and pg.locator("text=Please choose a file").count() == 1)
    pg.fill("#doc-title", "E2E blood report"); pg.select_option("#doc-appt", index=1); pg.set_input_files("#doc-file", "/tmp/e2e-report.pdf")
    pg.click("button:has-text('Upload document')")
    check("Documents: upload succeeds", toast(pg, "Document uploaded"))
    pg.wait_for_selector("tbody tr:has-text('E2E blood report')")
    check("Uploaded document is listed with its file name", pg.locator("tbody tr:has-text('e2e-report.pdf')").count() == 1)
    pg.screenshot(path=SHOTS + "/05-documents.png")
    with pg.expect_download() as dl: pg.locator("tbody tr button.btn-outline-primary").first.click()
    check("Authorized download delivers the file", dl.value.suggested_filename == "e2e-report.pdf")

    # ---------- E. profile + password ----------
    pg.goto(U + "/app/patient/profile"); pg.fill("#p-name", "E2E Patient Renamed"); pg.click("button:has-text('Save changes')")
    check("Profile update shows toast and new name in the top bar", toast(pg, "Profile updated") and pg.locator(".dash-top:has-text('E2E Patient Renamed')").count() == 1)
    pg.fill("#pw-cur", "wrong-password"); pg.fill("#pw-new", "newsecret1"); pg.fill("#pw-conf", "newsecret1"); pg.click("button:has-text('Update password')")
    check("Wrong current password is rejected", toast(pg, "Current password is incorrect"))

    # ---------- F. role guard ----------
    pg.goto(U + "/app/admin"); pg.wait_for_url(re.compile(r".*/app/patient"))
    check("Role guard: patient cannot open the admin area", True)
    pg.goto(U + "/app/patient"); pg.wait_for_selector("text=Hello, E2E")
    pg.screenshot(path=SHOTS + "/06-patient-dashboard.png")
    logout(pg)

    # ---------- G. doctor ----------
    login_as(pg, "dr.sharma@mediconnect.demo")
    pg.wait_for_selector("text=New appointment requests"); pg.screenshot(path=SHOTS + "/07-doctor-dashboard.png")
    check("Doctor dashboard lists the patient's request", pg.locator("tbody tr:has-text('E2E Patient Renamed')").count() == 1)
    pg.locator("tbody tr:has-text('E2E Patient Renamed') button:has-text('Accept')").click()
    check("Doctor accepts the appointment", toast(pg, "Appointment confirmed"))
    pg.goto(U + "/app/doctor/appointments"); pg.click("button.nav-link:has-text('confirmed')")
    pg.wait_for_selector("tbody tr:has-text('E2E Patient Renamed')"); pg.locator("tbody tr:has-text('E2E Patient Renamed') a:has-text('Details')").click()
    pg.wait_for_selector("text=Appointment details")
    check("Appointment detail shows patient info", pg.locator("text=e2e.patient@example.com").count() >= 1)
    check("Doctor sees the document attached to the appointment", pg.locator("text=E2E blood report").count() == 1)
    with pg.expect_download() as dl2: pg.locator(".list-group button").click()
    check("Doctor can download the patient's attached document", dl2.value.suggested_filename == "e2e-report.pdf")
    pg.click("button:has-text('Save prescription')")
    check("Prescription form validates", pg.locator(".alert-danger:has-text('Diagnosis is required')").count() == 1)
    pg.fill("#diagnosis", "Mild hypertension"); pg.fill("input[aria-label='Medicine 1 name']", "Amlodipine 5mg"); pg.fill("input[aria-label='Medicine 1 dosage']", "1 tablet daily"); pg.fill("input[aria-label='Medicine 1 duration']", "30 days")
    pg.click("button:has-text('Save prescription')")
    check("Doctor saves a prescription", toast(pg, "Prescription saved"))
    pg.wait_for_selector("text=Amlodipine 5mg"); pg.screenshot(path=SHOTS + "/08-doctor-appointment-detail.png", full_page=True)
    pg.click("button:has-text('Mark complete')")
    check("Doctor marks the appointment complete", toast(pg, "Appointment completed"))
    pg.goto(U + "/app/doctor/availability"); pg.wait_for_selector(".availability-day")
    pg.screenshot(path=SHOTS + "/09-availability.png", full_page=True)
    pg.locator(".availability-day").first.locator("button.chip:has-text('5:00 PM')").click(); pg.click("button:has-text('Save availability')")
    check("Doctor saves availability", toast(pg, "Availability saved"))
    pg.goto(U + "/app/doctor/profile"); pg.wait_for_selector("text=Professional details"); pg.fill("#d-fee", "850"); pg.click("button:has-text('Save professional details')")
    check("Doctor updates professional details", toast(pg, "Professional details updated"))
    logout(pg)

    # ---------- H. patient sees the prescription ----------
    login_as(pg, EMAIL, PW); pg.goto(U + "/app/patient/appointments"); pg.click("button.nav-link:has-text('completed')")
    pg.wait_for_selector("tbody tr"); pg.click("button:has-text('Prescription')")
    pg.wait_for_selector(".modal:has-text('Mild hypertension')")
    check("Patient views the prescription written by the doctor", pg.locator(".modal:has-text('Amlodipine 5mg')").count() == 1)
    pg.keyboard.press("Escape"); pg.click(".modal .btn-close")
    pg.goto(U + "/app/patient/documents"); pg.wait_for_selector("tbody tr")
    pg.locator("tbody tr button[aria-label^='Delete']").click(); pg.click(".modal button:has-text('Delete')")
    check("Patient deletes a document", toast(pg, "Document deleted"))
    logout(pg)

    # ---------- I. admin ----------
    login_as(pg, "admin@mediconnect.demo"); pg.wait_for_selector("text=Platform overview"); pg.wait_for_selector("text=Appointments by doctor")
    check("Admin overview shows aggregation tables", pg.locator("table tbody tr").count() >= 5 and pg.locator("text=Appointments per month").count() == 1)
    pg.screenshot(path=SHOTS + "/10-admin-overview.png", full_page=True)
    pg.goto(U + "/app/admin/doctors"); pg.wait_for_selector("tbody tr")
    pg.click("button:has-text('Add doctor')"); pg.click(".modal button:has-text('Create doctor')")
    check("Admin doctor form validates", pg.locator(".modal .invalid-feedback").count() >= 5)
    pg.fill("#f-name", "Dr. E2E Kumar"); pg.fill("#f-email", "dr.e2e@example.com"); pg.fill("#f-pass", "secret12"); pg.fill("#f-spec", "ENT"); pg.fill("#f-hosp", "E2E Clinic"); pg.fill("#f-exp", "6"); pg.fill("#f-fee", "400")
    pg.click(".modal button:has-text('Create doctor')")
    check("Admin creates a doctor", toast(pg, "Doctor created"))
    pg.fill("input[aria-label='Search doctors']", "E2E Kumar"); pg.wait_for_selector("tbody tr:has-text('Dr. E2E Kumar')")
    pg.locator("tbody tr:has-text('Dr. E2E Kumar') button[aria-label^='Edit']").click(); pg.fill("#f-fee", "450"); pg.click(".modal button:has-text('Save changes')")
    check("Admin edits the doctor's fee", toast(pg, "Doctor updated") and pg.wait_for_selector("tbody tr:has-text('₹450')") is not None)
    pg.locator("tbody tr:has-text('Dr. E2E Kumar') button:has-text('Deactivate')").click()
    pg.wait_for_selector("tbody tr:has-text('Dr. E2E Kumar') .badge:has-text('Inactive')")
    check("Admin deactivates the doctor (still visible in admin list)", True)
    pg.goto(U + "/doctors?q=E2E"); pg.wait_for_selector("text=No doctors found")
    check("Deactivated doctor disappears from the public list", True)
    pg.goto(U + "/app/admin/doctors"); pg.fill("input[aria-label='Search doctors']", "E2E Kumar"); pg.wait_for_selector("tbody tr:has-text('Dr. E2E Kumar')")
    pg.locator("tbody tr:has-text('Dr. E2E Kumar') button[aria-label^='Delete']").click(); pg.click(".modal button:has-text('Delete')")
    check("Admin deletes the doctor", toast(pg, "Doctor deleted"))
    pg.fill("input[aria-label='Search doctors']", "Sharma"); pg.wait_for_selector("tbody tr:has-text('Dr. Aarav Sharma')")
    pg.locator("tbody tr:has-text('Dr. Aarav Sharma') button[aria-label^='Delete']").click(); pg.click(".modal button:has-text('Delete')")
    check("Doctor with appointment history cannot be deleted (409 message)", toast(pg, "appointment history"))
    pg.goto(U + "/app/admin/users"); pg.fill("input[aria-label='Search users']", "e2e.patient"); pg.wait_for_selector("tbody tr:has-text('E2E Patient Renamed')")
    pg.screenshot(path=SHOTS + "/11-admin-users.png")
    pg.locator("tbody tr:has-text('E2E Patient Renamed') button:has-text('Deactivate')").click()
    check("Admin deactivates a user", toast(pg, "User deactivated"))
    pg.select_option("select[aria-label='Filter by role']", "doctor"); pg.fill("input[aria-label='Search users']", ""); pg.wait_for_selector("tbody tr:has-text('Dr. ')")
    check("Admin filters users by role", pg.locator("tbody tr:has-text('patient')").count() == 0)
    pg.goto(U + "/app/admin/appointments"); pg.click("button.nav-link:has-text('completed')"); pg.wait_for_selector("tbody tr")
    check("Admin all-appointments list with status filter", pg.locator("tbody .badge:not(:has-text('completed'))").count() == 0)
    logout(pg)
    login_as_fail = None
    pg.goto(U + "/login"); pg.fill("#email", EMAIL); pg.fill("#password", PW); pg.click("button:has-text('Login')")
    pg.wait_for_selector(".alert-danger"); check("Deactivated user cannot login", "deactivated" in pg.inner_text(".alert-danger"))

    # ---------- J. backend down + K. mobile ----------
    down = ctx.new_page(); down.route("**/api/**", lambda r: r.abort()); down.goto(U + "/doctors"); down.wait_for_selector(".alert-danger")
    check("Backend down: friendly error with Retry button", "Cannot reach the server" in down.inner_text(".alert-danger") and down.locator("button:has-text('Retry')").count() == 1)
    m = b.new_context(viewport={"width": 390, "height": 780}).new_page(); m.goto(U + "/login"); m.fill("#email", "patient@mediconnect.demo"); m.fill("#password", "Demo@123")
    m.click("button:has-text('Login')"); m.wait_for_url(re.compile(r".*/app/patient")); m.wait_for_selector("text=Hello,")
    check("Mobile: sidebar is hidden until the menu button is used", "open" not in (m.locator(".sidebar").get_attribute("class") or ""))
    m.click("button[aria-label='Toggle menu']"); m.wait_for_selector(".sidebar.open")
    m.screenshot(path=SHOTS + "/12-mobile-sidebar.png")
    m.click(".sidebar-link:has-text('My Appointments')"); m.wait_for_url(re.compile(r".*/appointments"))
    check("Mobile: sidebar opens and closes after choosing a link", "open" not in (m.locator(".sidebar").get_attribute("class") or ""))
    check("No uncaught JavaScript errors", not errors)
    if errors: print("PAGE ERRORS:", errors[:3])
    b.close()
print(f"{sum(1 for _, ok in results if ok)} / {len(results)} passed")
sys.exit(0 if all(ok for _, ok in results) else 1)

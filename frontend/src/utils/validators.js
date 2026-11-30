// FORM VALIDATION (client side): har function errors ka object {field: message} deta hai. {} = sab sahi.
const EMAIL = /^\S+@\S+\.\S+$/;

export function validateLogin({ email, password }) {
  const e = {};
  if (!EMAIL.test(email || '')) e.email = 'Enter a valid email';
  if (!password) e.password = 'Password is required';
  return e;
}
export function validateRegister({ name, email, phone, password, confirm }) {
  const e = {};
  if ((name || '').trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!EMAIL.test(email || '')) e.email = 'Enter a valid email';
  if (phone && !/^\d{10}$/.test(phone)) e.phone = 'Phone must be 10 digits';
  if ((password || '').length < 6) e.password = 'Password must be at least 6 characters';
  if (password !== confirm) e.confirm = 'Passwords do not match';
  return e;
}
export function validateProfile({ name, phone }) {
  const e = {};
  if ((name || '').trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (phone && !/^\d{10}$/.test(phone)) e.phone = 'Phone must be 10 digits';
  return e;
}
export function validatePasswordChange({ currentPassword, newPassword, confirm }) {
  const e = {};
  if (!currentPassword) e.currentPassword = 'Current password is required';
  if ((newPassword || '').length < 6) e.newPassword = 'New password must be at least 6 characters';
  if (newPassword !== confirm) e.confirm = 'Passwords do not match';
  return e;
}
export function validateBooking({ slot, reason }) {
  const e = {};
  if (!slot) e.slot = 'Please select a time slot';
  if ((reason || '').trim().length < 5) e.reason = 'Please describe your problem (at least 5 characters)';
  return e;
}
export function validateDoctorForm(v, isEdit) {
  const e = {};
  if ((v.name || '').trim().length < 3) e.name = 'Name must be at least 3 characters';
  if (!isEdit && !EMAIL.test(v.email || '')) e.email = 'Enter a valid email';
  if (!isEdit && (v.password || '').length < 6) e.password = 'Password must be at least 6 characters';
  if (!(v.specialization || '').trim()) e.specialization = 'Specialization is required';
  if (!(v.hospital || '').trim()) e.hospital = 'Hospital is required';
  if (v.fee === '' || Number(v.fee) < 0 || Number.isNaN(Number(v.fee))) e.fee = 'Enter a valid fee';
  if (v.experience === '' || !Number.isInteger(Number(v.experience)) || Number(v.experience) < 0 || Number(v.experience) > 60) e.experience = 'Experience must be 0-60 years';
  return e;
}
export function validateDocument({ title, file }, maxMb = 5) {
  const e = {};
  if ((title || '').trim().length < 2) e.title = 'Title must be at least 2 characters';
  if (!file) e.file = 'Please choose a file';
  else if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)) e.file = 'Only PDF, JPG, PNG or WEBP files are allowed';
  else if (file.size > maxMb * 1024 * 1024) e.file = `File must be under ${maxMb} MB`;
  return e;
}

import { forwardRef } from 'react';
// Reusable form field: label + input/select/textarea + error message. Controlled component (value + onChange parent se).
// forwardRef: parent ref de sake (jaise file input reset karne ke liye).
const FormField = forwardRef(function FormField({ label, id, error, hint, as = 'input', children, className = '', ...props }, ref) {
  const Tag = as;
  const cls = `${as === 'select' ? 'form-select' : 'form-control'} ${error ? 'is-invalid' : ''}`;
  return (
    <div className={`mb-3 ${className}`}>
      {label && <label className="form-label fw-medium" htmlFor={id}>{label}</label>}
      <Tag id={id} ref={ref} className={cls} {...props}>{children}</Tag>
      {hint && !error && <div className="form-text">{hint}</div>}
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
});
export default FormField;

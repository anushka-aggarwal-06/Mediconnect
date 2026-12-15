import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import * as adminService from '../services/adminService';
import Spinner from '../components/ui/Spinner';

// PUBLIC page: anyone (a pharmacist) can check that a prescription code is genuine. No medical details are shown.
export default function VerifyPrescription() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(code || '');
  const result = useFetch(() => (code ? adminService.verifyPrescription(code) : Promise.resolve(null)), [code]);
  const r = result.data;
  return (
    <div className="container my-5" style={{ maxWidth: 560 }}>
      <h3 className="mb-3"><i className="bi bi-patch-check me-2 text-primary" />Verify a prescription</h3>
      <form className="input-group mb-4" onSubmit={(e) => { e.preventDefault(); if (input.trim()) navigate(`/verify/${input.trim().toUpperCase()}`); }}>
        <input className="form-control" aria-label="Verification code" placeholder="MC-XXXXXXXXXXXX" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="btn btn-primary">Verify</button>
      </form>
      {code && (result.loading ? <Spinner text="Checking signature..." /> : r && (
        <div className={`alert ${r.valid ? 'alert-success' : 'alert-danger'}`} role="status">
          <h5 className="alert-heading">{r.valid ? 'Genuine prescription' : 'Not verified'}</h5>
          <p className="mb-2">{r.message}</p>
          {r.valid && <ul className="mb-0 small"><li>Doctor: {r.doctor} (Reg. {r.regNumber || 'N/A'})</li><li>Patient: {r.patient}</li><li>Signed: {new Date(r.signedAt).toLocaleString('en-IN')}</li></ul>}
        </div>))}
    </div>
  );
}

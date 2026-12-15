// Reusable prescription view (patient and doctor both use it). Shows the verification code of the digital signature.
export default function PrescriptionView({ prescription }) {
  if (!prescription) return null;
  return (
    <div>
      <p className="mb-2"><strong>Diagnosis:</strong> {prescription.diagnosis}</p>
      <table className="table table-sm">
        <thead><tr><th>Medicine</th><th>Dosage</th><th>Duration</th></tr></thead>
        <tbody>{prescription.medicines.map((m, i) => <tr key={i}><td>{m.name}</td><td>{m.dosage}</td><td>{m.duration || '-'}</td></tr>)}</tbody>
      </table>
      {prescription.advice && <p className="small text-muted"><i className="bi bi-chat-left-text me-1" />{prescription.advice}</p>}
      {prescription.code && <p className="small mb-0"><i className="bi bi-patch-check-fill text-success me-1" />Digitally signed by {prescription.signedBy}. Code <code>{prescription.code}</code> · <a href={`/verify/${prescription.code}`} target="_blank" rel="noreferrer">verify</a></p>}
    </div>
  );
}

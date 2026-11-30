export default function Spinner({ text = 'Loading...', small = false }) {
  return (
    <div className={`text-center ${small ? 'py-2' : 'py-5'} text-muted`} role="status">
      <div className={`spinner-border text-primary ${small ? 'spinner-border-sm' : ''}`} />
      {text && <div className="mt-2 small">{text}</div>}
    </div>
  );
}

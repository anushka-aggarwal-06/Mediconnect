// Frontend pagination: backend se aaya {page, pages, total} dikhata hai.
export default function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return pagination ? <div className="small text-muted text-end mt-2">{pagination.total} result{pagination.total === 1 ? '' : 's'}</div> : null;
  const { page, pages, total } = pagination;
  const numbers = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) numbers.push(i);
  return (
    <nav className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3" aria-label="Pagination">
      <span className="small text-muted">Page {page} of {pages} ({total} results)</span>
      <ul className="pagination pagination-sm mb-0">
        <li className={`page-item ${page === 1 ? 'disabled' : ''}`}><button className="page-link" onClick={() => onPage(page - 1)}>Previous</button></li>
        {numbers.map((n) => (
          <li key={n} className={`page-item ${n === page ? 'active' : ''}`}><button className="page-link" onClick={() => onPage(n)} aria-label={`Page ${n}`}>{n}</button></li>
        ))}
        <li className={`page-item ${page === pages ? 'disabled' : ''}`}><button className="page-link" onClick={() => onPage(page + 1)}>Next</button></li>
      </ul>
    </nav>
  );
}

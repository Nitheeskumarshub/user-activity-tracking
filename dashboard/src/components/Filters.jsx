export default function Filters({ filters, setFilters, onApply, compact = false }) {
  const update = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div className={`filters${compact ? " filters-compact" : ""}`}>
      {/* User ID, User Name, and Status filters are intentionally hidden. */}
      <input type="datetime-local" aria-label="Start date and time" value={filters.date_from} onChange={update("date_from")} />
      <input type="datetime-local" aria-label="End date and time" value={filters.date_to} onChange={update("date_to")} />
      <button onClick={onApply}>Apply</button>
    </div>
  );
}

export default function Filters({ filters, setFilters, onApply, employeeIds = [], employeeNames = [] }) {
  const update = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div className="filters">
      <input
        list="employee-id-suggestions"
        placeholder="Employee ID"
        value={filters.employee_id}
        onChange={update("employee_id")}
        autoComplete="off"
      />
      <datalist id="employee-id-suggestions">
        {employeeIds.map((id) => <option key={id} value={id} />)}
      </datalist>

      <input
        list="employee-name-suggestions"
        placeholder="Employee Name"
        value={filters.employee_name}
        onChange={update("employee_name")}
        autoComplete="off"
      />
      <datalist id="employee-name-suggestions">
        {employeeNames.map((name) => <option key={name} value={name} />)}
      </datalist>

      <select value={filters.session_status} onChange={update("session_status")}>
        <option value="">All Statuses</option>
        <option value="ACTIVE">ACTIVE</option>
        <option value="COMPLETED">COMPLETED</option>
        <option value="EXPIRED">EXPIRED</option>
        <option value="INTERRUPTED">INTERRUPTED</option>
      </select>
      <input type="datetime-local" value={filters.date_from} onChange={update("date_from")} />
      <input type="datetime-local" value={filters.date_to} onChange={update("date_to")} />
      <button onClick={onApply}>Apply</button>
    </div>
  );
}

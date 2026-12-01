import { formatDateTime, formatDuration } from "../api";

export default function SessionTable({ sessions, onViewSession }) {
  if (!sessions.length) return <p>No sessions found.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Employee ID</th>
            <th>Employee Name</th>
            <th>Application</th>
            <th>Login</th>
            <th>Logout</th>
            <th>Total Duration</th>
            <th>Status</th>
            <th>Page Details View</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.session_id}>
              <td>{s.employee_id}</td>
              <td>{s.employee_name || "-"}</td>
              <td>{s.application_name}</td>
              <td>{formatDateTime(s.login_timestamp)}</td>
              <td>{formatDateTime(s.logout_timestamp)}</td>
              <td>{formatDuration(s.session_duration_seconds)}</td>
              <td className={`status-${s.session_status}`}>{s.session_status}</td>
              <td>
                <button type="button" className="view-details-button" onClick={() => onViewSession(s)}>
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

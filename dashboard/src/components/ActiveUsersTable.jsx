import { formatDateTime } from "../api";

export default function ActiveUsersTable({ sessions = [], onViewSession }) {
  if (!sessions.length) return null;

  return (
    <div className="active-users-table-wrap">
      <table className="active-users-table">
        <thead>
          <tr>
            <th>User ID</th>
            <th>User Name</th>
            <th>Project</th>
            <th>Login Time</th>
            <th>Last Heartbeat</th>
            <th>Status</th>
            <th>Page Details</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.session_id}>
              <td>{session.employee_id || "—"}</td>
              <td>{session.employee_name || "—"}</td>
              <td>{session.application_name || "—"}</td>
              <td>{formatDateTime(session.login_timestamp)}</td>
              <td>{formatDateTime(session.last_heartbeat)}</td>
              <td><span className="active-status-pill">ACTIVE</span></td>
              <td>
                <button type="button" className="view-details-button" onClick={() => onViewSession(session)}>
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

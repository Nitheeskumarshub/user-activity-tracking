import { formatDateTime, formatDuration } from "../api";

export default function ActivityTable({ activities }) {
  if (!activities.length) return <p>No page activities found.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Employee ID</th>
            <th>Employee Name</th>
            <th>Page</th>
            <th>Entry</th>
            <th>Exit</th>
            <th>Duration</th>
            <th>Active</th>
          </tr>
        </thead>
        <tbody>
          {activities.map((a) => (
            <tr key={a.page_visit_id}>
              <td>{a.employee_id}</td>
              <td>{a.employee_name || "-"}</td>
              <td>{a.page_name}</td>
              <td>{formatDateTime(a.entry_timestamp)}</td>
              <td>{formatDateTime(a.exit_timestamp)}</td>
              <td>{formatDuration(a.page_duration_seconds)}</td>
              <td>{formatDuration(a.active_duration_seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

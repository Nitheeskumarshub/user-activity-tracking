import { useEffect, useState } from "react";
import { api, formatDuration } from "../api";

export default function EmployeeDetail({ employeeId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.employeeReport(employeeId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [employeeId]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0 }}>Employee {employeeId}</h2>
          <button className="secondary" onClick={onClose}>Close</button>
        </div>

        {loading && <p>Loading...</p>}
        {error && <p style={{ color: "#b91c1c" }}>{error}</p>}

        {data && (
          <>
            <p>
              <strong>{data.employee_name || "-"}</strong> - Total Sessions: {data.total_sessions} -
              Total Time: {formatDuration(data.total_duration_seconds)}
            </p>
            <h3>Page Summary</h3>
            <table>
              <thead>
                <tr><th>Page</th><th>Visits</th><th>Total Duration</th></tr>
              </thead>
              <tbody>
                {data.page_summary.map((p) => (
                  <tr key={p.page_name + p.page_url}>
                    <td>{p.page_name}</td>
                    <td>{p.visit_count}</td>
                    <td>{formatDuration(p.total_duration_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

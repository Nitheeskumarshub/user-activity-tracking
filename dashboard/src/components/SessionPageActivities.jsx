
import { useEffect, useState } from "react";
import { api, formatDateTime, formatDuration } from "../api";
import ActivityTable from "./ActivityTable";

export default function SessionPageActivities({ session, onBack }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    api.sessionDetail(session.session_id)
      .then((result) => {
        if (!cancelled) setDetails(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err?.response?.data?.detail ||
            err.message ||
            "Unable to load page activities."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session.session_id]);

  const sessionInfo = details?.session || session;

  async function handleExportPageActivities() {
    try {
      setExporting(true);
      await api.exportSessionPageActivities(session.session_id);
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
        err.message ||
        "Unable to export page activities."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="content-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">SESSION DETAILS</div>
          <div className="working-hours-title">
            <button type="button" className="chart-back-button" onClick={onBack} aria-label="Go back" title="Go back">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
            </button>
            <h2>Page Activities</h2>
          </div>
          <p>
            {session.employee_name || "-"} ({session.employee_id})
            {" · "}{session.application_name}
          </p>
        </div>

        <div className="page-actions">
          <button
            className="secondary"
            onClick={handleExportPageActivities}
            disabled={exporting || loading || !details?.pages?.length}
          >
            {exporting ? "Exporting..." : "Export as Excel"}
          </button>
        </div>
      </div>

      <div className="panel session-info-panel">
        <div className="section-heading">
          <h2>User Session Details</h2>
        </div>

        <div className="session-info-grid">
          <div>
            <span>User ID</span>
            <strong>{sessionInfo.employee_id || session.employee_id}</strong>
          </div>

          <div>
            <span>User Name</span>
            <strong>
              {details?.employee_name || session.employee_name || "-"}
            </strong>
          </div>

          <div>
            <span>Application</span>
            <strong>
              {sessionInfo.application_name || session.application_name}
            </strong>
          </div>

          <div>
            <span>Login</span>
            <strong>
              {formatDateTime(
                sessionInfo.login_timestamp || session.login_timestamp
              )}
            </strong>
          </div>

          <div>
            <span>Logout</span>
            <strong>
              {formatDateTime(
                sessionInfo.logout_timestamp || session.logout_timestamp
              )}
            </strong>
          </div>

          <div>
            <span>Total Duration</span>
            <strong>
              {formatDuration(
                sessionInfo.session_duration_seconds ??
                session.session_duration_seconds
              )}
            </strong>
          </div>

          <div>
            <span>Status</span>
            <strong className={`status-${sessionInfo.session_status || session.session_status}`}>
              {sessionInfo.session_status || session.session_status}
            </strong>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="section-heading">
          <h2>Page Activities</h2>
          <span>{details?.pages?.length || 0} records</span>
        </div>

        {loading && (
          <div className="status-message">
            Loading page activities...
          </div>
        )}

        {error && (
          <div className="error-message">{error}</div>
        )}

        {!loading && !error && (
          <ActivityTable activities={details?.pages || []} />
        )}
      </div>
    </section>
  );
}

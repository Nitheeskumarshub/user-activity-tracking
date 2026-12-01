
import { useEffect, useState } from "react";
import { api, formatDuration, formatDateTime } from "../api";

function PageHeader({ eyebrow, title, description, right }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{description}</p></div>{right && <div className="page-actions">{right}</div>}</div>;
}
function LoadingError({ loading, error }) {
  return <>{loading && <p className="status-message">Loading...</p>}{error && <div className="error-message">{error}</div>}</>;
}
function Stat({ label, value, hint }) {
  return <div className="card management-stat"><div className="label">{label}</div><div className="value">{value}</div>{hint && <div className="stat-hint">{hint}</div>}</div>;
}
function useLoad(loader, deps) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setLoading(true); setError("");
    loader().then(value => { if (live) setData(value); })
      .catch(err => { if (live) setError(err?.response?.data?.detail || err.message || "Could not load data"); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, deps);
  return { data, loading, error };
}

function EmployeesPage() {
  const [search, setSearch] = useState("");

  const { data, loading, error } = useLoad(
    () => api.managementEmployees(),
    []
  );

  const items = data?.items || [];

  const filteredItems = items.filter((employee) => {
    const searchText = search.toLowerCase();

    return (
      employee.employee_id?.toLowerCase().includes(searchText) ||
      employee.employee_name?.toLowerCase().includes(searchText) ||
      (employee.applications || []).some((app) =>
        app.toLowerCase().includes(searchText)
      )
    );
  });

  return (
    <section className="content-page">
      <PageHeader
        eyebrow="MANAGEMENT"
        title="Employees"
        description="Employees whose activity is received from connected applications."
      />

      <div className="cards">
        <Stat label="Tracked Employees" value={data?.total ?? "—"} />
        <Stat
          label="Total Sessions"
          value={items.reduce((n, x) => n + x.session_count, 0)}
        />
        <Stat
          label="Total Page Visits"
          value={items.reduce((n, x) => n + x.page_visits, 0)}
        />
      </div>

      <LoadingError loading={loading} error={error} />

      <div className="panel">
        <div className="section-heading">
          <h2>Employee Directory</h2>
          <span>{filteredItems.length} employees</span>
        </div>

        <div className="management-filters filters">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Employee ID, name or application..."
            aria-label="Search employees"
          />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Employee Name</th>
                <th>Application</th>
                <th>Sessions</th>
                <th>Page Visits</th>
                <th>Working Duration</th>
                <th>Last Login</th>
              </tr>
            </thead>

            <tbody>
              {filteredItems.map((x) => (
                <tr key={`${x.application_name}-${x.employee_id}`}>
                  <td>{x.employee_id}</td>
                  <td>{x.employee_name}</td>
                  <td>{(x.applications || []).join(", ") || "—"}</td>
                  <td>{x.session_count}</td>
                  <td>{x.page_visits}</td>
                  <td>{formatDuration(x.working_seconds)}</td>
                  <td>{formatDateTime(x.last_login)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && filteredItems.length === 0 && (
            <p className="empty-state">
              {search
                ? "No employees match your search."
                : "No tracked employees have been received yet."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}


function AttendancePage({ applications }) {
  const [day, setDay] = useState(() => {
    const d = new Date();
    const local = new Date(
      d.getTime() - d.getTimezoneOffset() * 60000
    );
    return local.toISOString().slice(0, 10);
  });

  const [app, setApp] = useState("");

  const { data, loading, error } = useLoad(
    () =>
      api.managementAttendance({
        date: day,
        application_name: app || undefined,
      }),
    [day, app]
  );

  const items = data?.items || [];

  return (
    <section className="content-page">
      <PageHeader
        eyebrow="MANAGEMENT"
        title="Attendance"
        description="Daily attendance calculated from tracked employee login and logout sessions."
      />

      {/* Attendance Filters */}
      <div className="filters management-filters">
        <input
          aria-label="Attendance date"
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />

        <select
          value={app}
          onChange={(e) => setApp(e.target.value)}
        >
          <option value="">All Applications</option>
          {applications.map((a) => (
            <option
              key={a.application_name}
              value={a.application_name}
            >
              {a.application_name}
            </option>
          ))}
        </select>
      </div>

      {/* Attendance Summary */}
      <div className="cards">
        <Stat label="Present" value={data?.present ?? "—"} />
        <Stat label="Absent" value={data?.absent ?? "—"} />
        <Stat label="Incomplete" value={data?.incomplete ?? "—"} />
      </div>

      <LoadingError loading={loading} error={error} />

      {/* Daily Attendance */}
      <div className="panel">
        <div
          className="section-heading"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <h2>Daily Attendance</h2>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "14px",
              flexWrap: "wrap",
            }}
          >
            <span>{day}</span>

            <button
              type="button"
              className="secondary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                minHeight: "40px",
                whiteSpace: "nowrap",
              }}
              onClick={() =>
                api
                  .exportAttendance({
                    date: day,
                    application_name: app || undefined,
                  })
                  .catch((e) =>
                    alert(
                      e?.response?.data?.detail ||
                      "Attendance export failed"
                    )
                  )
              }
            >
              <span aria-hidden="true">↓</span>
              Export Attendance Excel
            </button>
          </div>
        </div>

        {/* Attendance Table */}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Employee Name</th>
                <th>Application</th>
                <th>First Login</th>
                <th>Last Logout</th>
                <th>Working Duration</th>
                <th>Sessions</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {items.map((x) => (
                <tr key={`${x.application_name}-${x.employee_id}`}>
                  <td>{x.employee_id}</td>
                  <td>{x.employee_name}</td>
                  <td>{x.application_name}</td>
                  <td>{formatDateTime(x.first_login)}</td>
                  <td>{formatDateTime(x.last_logout)}</td>
                  <td>{formatDuration(x.working_seconds)}</td>
                  <td>{x.session_count}</td>
                  <td>
                    <span
                      className={`attendance-status ${x.status
                        .toLowerCase()
                        .replace(" ", "-")}`}
                    >
                      {x.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && !items.length && (
            <p className="empty-state">
              No employee records found.
            </p>
          )}
        </div>
      </div>

      <p className="page-footnote">
        Attendance is inferred from recorded sessions. An employee with
        no recorded session on the selected date is shown as Absent;
        confirm your organisation's attendance rules before using this
        as an official attendance register.
      </p>
    </section>
  );
}

function AnalyticsPage({ applications }) {
  const [app, setApp] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, loading, error } = useLoad(() => api.managementAnalytics({ application_name: app || undefined, date_from: from || undefined, date_to: to || undefined }), [app, from, to]);
  const maxHours = Math.max(1, ...((data?.employee_working_hours || []).map(x => x.seconds / 3600)));
  return <section className="content-page">
    <PageHeader eyebrow="MANAGEMENT" title="Advanced Analytics" description="Understand working time, session patterns and application usage across tracked employees." />
    <div className="filters management-filters"><select value={app} onChange={e => setApp(e.target.value)}><option value="">All Applications</option>{applications.map(a => <option key={a.application_name} value={a.application_name}>{a.application_name}</option>)}</select><label className="filter-label">From <input type="date" value={from} onChange={e => setFrom(e.target.value)}/></label><label className="filter-label">To <input type="date" value={to} onChange={e => setTo(e.target.value)}/></label><button className="secondary" onClick={() => {setApp("");setFrom("");setTo("");}}>Clear</button></div>
    <LoadingError loading={loading} error={error}/>
    <div className="cards analytics-cards">
      <Stat label="Total Working Hours" value={data ? `${(data.total_working_seconds/3600).toFixed(1)}h` : "—"} hint="Sum of recorded session durations"/>
      <Stat label="Average Session" value={data ? formatDuration(data.average_session_seconds) : "—"} hint="Average duration per login session"/>
      <Stat label="Active Time" value={data ? formatDuration(data.active_seconds) : "—"} hint="Sum of recorded page active durations"/>
      <Stat label="Page Visits" value={data?.page_visits ?? "—"} hint="Recorded page-entry events"/>
    </div>
    <div className="analytics-grid">
      <div className="panel"><div className="section-heading"><h2>Employee Working Hours</h2><span>By employee</span></div>
        {(data?.employee_working_hours || []).map(x => <div className="bar-row" key={`${x.application_name}-${x.employee_id}`}><div className="bar-label"><span>{x.employee_name} ({x.employee_id}) · {x.application_name}</span><b>{(x.seconds/3600).toFixed(1)}h</b></div><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(1, x.seconds/3600/maxHours*100)}%`}}/></div></div>)}
        {data && !data.employee_working_hours.length && <p className="empty-state">No session data for this selection.</p>}
      </div>
      <div className="panel"><div className="section-heading"><h2>Application Usage</h2><span>Share of working time</span></div>
        {(data?.application_usage || []).map(x => <div className="usage-row" key={x.application_name}><div className="bar-label"><span>{x.application_name}</span><b>{x.percentage}%</b></div><div className="bar-track"><div className="bar-fill usage-fill" style={{width:`${x.percentage}%`}}/></div></div>)}
        {data && !data.application_usage.length && <p className="empty-state">No application data for this selection.</p>}
      </div>
    </div>
    <div className="panel"><div className="section-heading"><h2>Daily Working Hours Trend</h2><span>Recorded session duration by login date</span></div>
      {(data?.daily_working_hours || []).map(x => {
        const max = Math.max(1, ...(data?.daily_working_hours || []).map(y => y.seconds));
        return <div className="bar-row" key={x.date}><div className="bar-label"><span>{x.date}</span><b>{(x.seconds/3600).toFixed(2)}h</b></div><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(1, x.seconds/max*100)}%`}}/></div></div>;
      })}
      {data && !data.daily_working_hours?.length && <p className="empty-state">No daily trend data for this selection.</p>}
    </div>
    <div className="panel"><div className="section-heading"><h2>Most Visited Pages</h2><span>Top 10 recorded page visits</span></div>
      <div className="table-wrap"><table><thead><tr><th>Rank</th><th>Page Name</th><th>Application</th><th>Total Visits</th></tr></thead><tbody>
      {(data?.most_visited_pages || []).map((x,i) => <tr key={`${x.application_name}-${x.page_name}`}><td>{i+1}</td><td>{x.page_name}</td><td>{x.application_name}</td><td>{x.visits}</td></tr>)}</tbody></table>
      {data && !data.most_visited_pages.length && <p className="empty-state">No page visits for this selection.</p>}
    </div></div>
    <p className="page-footnote">Working hours and average session use recorded session durations. Active time uses the page active-duration values received from the tracking module; it is not a measurement of keyboard or mouse activity unless the tracker explicitly collects that.</p>
  </section>;
}
function ReportsPage({ applications }) {
  const [kind, setKind] = useState("sessions");
  const [employeeId, setEmployeeId] = useState("");
  const [app, setApp] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  async function exportReport() {
    setMessage("");
    try {
      if (kind === "attendance") { if (from && to && from !== to) { setMessage("Attendance Excel currently exports one selected day. Use the Attendance page to choose the date."); return; } await api.exportAttendance({ date: from || undefined, application_name: app || undefined }); setMessage("Attendance Excel report downloaded."); return; }
      await api.exportExcel({ report_type: kind, employee_id: employeeId || undefined, application_name: app || undefined, date_from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined, date_to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined });
      setMessage(`${kind === "sessions" ? "Session" : "Page activity"} report downloaded.`);
    } catch (e) { setMessage(e?.response?.data?.detail || e.message || "Report export failed."); }
  }
  return <section className="content-page">
    <PageHeader eyebrow="MANAGEMENT" title="Reports" description="Filter and export recorded employee activity data."/>
    <div className="panel"><div className="section-heading"><h2>Generate Report</h2><span>Excel export</span></div>
      <div className="report-types">
        {[["sessions","Employee Session Report","Login, logout, duration and status"],["pages","Page Activity Report","Pages visited, entry, exit and duration"],["attendance","Attendance Summary","Use the Attendance page to review daily attendance"]].map(([value,title,desc]) => <button type="button" className={`report-type ${kind===value?"selected":""}`} key={value} onClick={()=>setKind(value)}><span className="report-type-icon">▤</span><span><b>{title}</b><small>{desc}</small></span><span className="report-radio">{kind===value?"●":"○"}</span></button>)}
      </div>
      <div className="report-filter-grid"><label>Employee ID<input value={employeeId} onChange={e=>setEmployeeId(e.target.value)} placeholder="All employees"/></label><label>Application<select value={app} onChange={e=>setApp(e.target.value)}><option value="">All Applications</option>{applications.map(a=><option key={a.application_name} value={a.application_name}>{a.application_name}</option>)}</select></label><label>From Date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To Date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
      <div className="page-actions"><button onClick={exportReport}>Export as Excel</button></div>
      {message && <p className="settings-message">{message}</p>}
      <p className="page-footnote">Choose one report type to download only its corresponding worksheet. Attendance Summary exports the selected date (or today) as a separate attendance workbook.</p>
    </div>
  </section>;
}
function NotificationsPage() {
  const { data, loading, error } = useLoad(() => api.managementNotifications(), []);
  const items = data?.items || [];
  return <section className="content-page">
    <PageHeader eyebrow="MANAGEMENT" title="Notifications" description="Operational alerts derived from recorded tracking sessions."/>
    <div className="cards"><Stat label="Total Alerts" value={items.length}/><Stat label="High Priority" value={items.filter(x=>x.severity==="HIGH").length}/><Stat label="Medium Priority" value={items.filter(x=>x.severity==="MEDIUM").length}/></div>
    <LoadingError loading={loading} error={error}/>
    <div className="panel"><div className="section-heading"><h2>Recent Alerts</h2><span>Last 7 days and current long-running sessions</span></div>
      {items.map(x=><div className="notification-row" key={x.id}><div className={`notification-icon ${x.severity.toLowerCase()}`}>{x.severity==="HIGH"?"!":"◷"}</div><div className="notification-copy"><div className="notification-title">{x.title}<span className={`priority ${x.severity.toLowerCase()}`}>{x.severity}</span></div><p>{x.message}</p><small>{x.application_name} · {formatDateTime(x.created_at)}</small></div></div>)}
      {!loading && !items.length && <p className="empty-state">No current alerts. Incomplete or long-running sessions will appear here when detected.</p>}
    </div>
    <p className="page-footnote">Alerts are generated from available session status and timestamps. This version does not yet store read/unread state or deliver email/push notifications.</p>
  </section>;
}
export default function ManagementPages({ view, applications }) {
  if (view === "employees") return <EmployeesPage/>;
  if (view === "attendance") return <AttendancePage applications={applications}/>;
  if (view === "analytics") return <AnalyticsPage applications={applications}/>;
  if (view === "reports") return <ReportsPage applications={applications}/>;
  if (view === "notifications") return <NotificationsPage/>;
  return null;
}

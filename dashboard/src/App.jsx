import { useCallback, useEffect, useMemo, useState } from "react";
import { api, adminApi, setAdminToken } from "./api";
import SummaryCards from "./components/SummaryCards";
import Filters from "./components/Filters";
import SessionTable from "./components/SessionTable";
import SessionPageActivities from "./components/SessionPageActivities";
import ManagementPages from "./components/ManagementPages";
import SettingsPage from "./components/SettingsPage";

function SettingsIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"/><path d="m19.4 13.5 1.1.9-1.2 2.1-1.4-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.5h-2.4l-.3-1.5a7.8 7.8 0 0 1-1.6-.9l-1.4.5-1.2-2.1 1.1-.9a7.2 7.2 0 0 1 0-1.8l-1.1-.9 1.2-2.1 1.4.5a7.8 7.8 0 0 1 1.6-.9l.3-1.5h2.4l.2 1.5a7.8 7.8 0 0 1 1.5.9l1.4-.5 1.2 2.1-1.1.9a7.2 7.2 0 0 1 0 1.8Z"/></svg>;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("admin_token") || "");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [adminProfile, setAdminProfile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionPage, setSessionPage] = useState(1);
  const SESSION_PAGE_SIZE = 50;
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [activeView, setActiveView] = useState("overview");
  const [selectedProject, setSelectedProject] = useState("");
  const [filters, setFilters] = useState({
    employee_id: "", employee_name: "", application_name: "",
    page_name: "", session_status: "", date_from: "", date_to: "",
  });

  useEffect(() => { setAdminToken(token); }, [token]);

  useEffect(() => {
    if (!token) {
      setAdminProfile(null);
      return;
    }
    let cancelled = false;
    adminApi.me()
      .then((profile) => { if (!cancelled) setAdminProfile(profile); })
      .catch(() => { if (!cancelled) setAdminProfile(null); });
    return () => { cancelled = true; };
  }, [token]);

  const applicationFilter = activeView === "project" ? selectedProject : "";
  const sessionParams = useMemo(() => ({
    employee_id: filters.employee_id || undefined,
    employee_name: filters.employee_name || undefined,
    application_name: applicationFilter || undefined,
    session_status: filters.session_status || undefined,
    date_from: filters.date_from ? new Date(filters.date_from).toISOString() : undefined,
    date_to: filters.date_to ? new Date(filters.date_to).toISOString() : undefined,
    page: sessionPage,
    page_size: SESSION_PAGE_SIZE,
  }), [filters, applicationFilter, sessionPage]);

  useEffect(() => {
    setSessionPage(1);
  }, [filters, applicationFilter]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [s, ses, apps] = await Promise.all([
        api.summary(applicationFilter ? { application_name: applicationFilter } : {}),
        api.sessions(sessionParams),
        api.applications(),
      ]);
      setSummary(s);
      setSessions(ses.items || []);
      setSessionTotal(ses.total || 0);
      setApplications(apps.items || []);
    } catch (err) {
      setError(err?.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  }, [token, applicationFilter, sessionParams]);

  useEffect(() => {
    if (!token) return;
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load, token]);

  function openSessionDetails(session) {
    setSelectedSession(session);
    setActiveView("pageActivities");
  }

  function backToSessions() {
    setSelectedSession(null);
    setActiveView(selectedProject ? "project" : "overview");
  }

  async function handleExport() {
    try {
      await api.exportExcel({ ...sessionParams, page_name: filters.page_name || undefined });
    } catch (err) {
      alert("Export failed: " + (err?.message || "unknown error"));
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");
    try {
      const result = await adminApi.login(loginForm);
      sessionStorage.setItem("admin_token", result.access_token);
      setToken(result.access_token);
      setAdminToken(result.access_token);
      setAdminProfile({ id: result.id, username: result.username });
    } catch (err) {
      setLoginError(err?.response?.data?.detail || "Login failed");
    }
  }


  function handleLogout() {
    sessionStorage.removeItem("admin_token");
    setToken("");
    setAdminToken(null);
    setAdminProfile(null);
  }

  function showOverview() {
    setActiveView("overview");
    setSelectedProject("");
    setSelectedSession(null);
    setFilters({ employee_id: "", employee_name: "", application_name: "", page_name: "", session_status: "", date_from: "", date_to: "" });
  }

  function showProject(name) {
    setSelectedProject(name);
    setActiveView("project");
    setSelectedSession(null);
    setFilters({ employee_id: "", employee_name: "", application_name: "", page_name: "", session_status: "", date_from: "", date_to: "" });
  }

  if (!token) return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleLogin}>
        <div className="brand-lockup">
          <div className="brand-logo-frame">
            <img className="brand-logo" src="/lmw-logo.jpeg" alt="LMW logo" />
          </div>
          <div className="brand-name">AppPulse</div>
        </div>
        <div className="auth-mark">ADMINISTRATOR ACCESS</div>
        <h1>Admin Login</h1>
        <p className="auth-subtitle">Sign in to manage employee activity and application tracking.</p>
        <label htmlFor="admin-username">Username</label>
        <input id="admin-username" value={loginForm.username} onChange={e => setLoginForm({ ...loginForm, username: e.target.value })} autoComplete="username" placeholder="Enter your username" required />
        <label htmlFor="admin-password">Password</label>
        <div className="auth-password-wrap">
          <input id="admin-password" type={showPassword ? "text" : "password"} value={loginForm.password} onChange={e => setLoginForm({ ...loginForm, password: e.target.value })} autoComplete="current-password" placeholder="Enter your password" required />
          <button
            className="auth-password-toggle"
            type="button"
            onClick={() => setShowPassword(value => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.8 4.5 9.8 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.8 7.8 2.5 10 2.2 12c.6 1.5 2.1 3.5 4.8 5.1A10.6 10.6 0 0 0 12 19c1 0 2-.2 2.9-.5"/></svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.2 12s3.6-7 9.8-7 9.8 7 9.8 7-3.6 7-9.8 7-9.8-7-9.8-7Z"/><circle cx="12" cy="12" r="3"/></svg>
            )}
          </button>
        </div>
        {loginError && <p className="auth-error">{loginError}</p>}
        <button type="submit">Login</button>
      </form>
    </div>
  );

  const projectCounts = applications.map((app) => ({
    name: app.application_name,
    count: app.session_count || 0
  }));

  return (
    <div className="workspace">
      <header className="dashboard-header">
        <div className="header-brand"><h1>User Activity Tracking</h1></div>
        <div className="header-account">
          <span className="header-username">{adminProfile?.username || "Admin"}</span>
          <button className="secondary" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <div className="dashboard-layout">
        <aside className="sidebar">
          <button className={`nav-link settings-link ${activeView === "settings" ? "active" : ""}`} onClick={() => { setActiveView("settings"); setSelectedProject(""); }}>
            <SettingsIcon /><span>Settings</span>
          </button>
          <button className={`nav-link ${activeView === "overview" ? "active" : ""}`} onClick={showOverview}>
            <span className="nav-symbol">▦</span><span>Overview</span>
          </button>

          <div className="sidebar-heading">PROJECTS</div>
          <div className="project-list">
            {projectCounts.map((project) => (
              <button key={project.name} className={`nav-link project-link ${activeView === "project" && selectedProject === project.name ? "active" : ""}`} onClick={() => showProject(project.name)} title={project.name}>
                <span className="project-dot" /><span className="project-name">{project.name}</span><span className="project-count">{project.count}</span>
              </button>
            ))}
            {projectCounts.length === 0 && <p className="sidebar-empty">No tracked applications yet</p>}
          </div>
{/*
          <div className="management-divider" />
          <div className="sidebar-heading management-heading">MANAGEMENT</div>
          <div className="management-nav">
            {[
              ["employees", "♧", "Employees"],
              ["attendance", "▣", "Attendance"],
              ["analytics", "▥", "Analytics"],
              ["reports", "▤", "Reports"],
              ["notifications", "♧", "Notifications"],
            ].map(([view, symbol, label]) => (
              <button
                key={view}
                className={`nav-link management-link ${activeView === view ? "active" : ""}`}
                onClick={() => { setActiveView(view); setSelectedProject(""); setSelectedSession(null); }}
              >
                <span className="nav-symbol">{symbol}</span><span>{label}</span>
              </button>
            ))}
          </div>

          <div className="sidebar-note">Applications appear here automatically when tracking data is received.</div>
*/}
        </aside>

        <main className="dashboard-content">
          {activeView === "pageActivities" && selectedSession ? (
            <SessionPageActivities
              session={selectedSession}
              onBack={backToSessions}
            />
          ) : ["employees", "attendance", "analytics", "reports", "notifications"].includes(activeView) ? (
            <ManagementPages view={activeView} applications={applications} />
          ) : activeView === "settings" ? (
            <SettingsPage adminProfile={adminProfile} onPasswordChanged={handleLogout} />
          ) : (
            <section className="content-page">
              <div className="page-heading">
                <div>
                  <div className="eyebrow">{activeView === "project" ? "PROJECT DETAILS" : "TRACKING SUMMARY"}</div>
                  <h2>{activeView === "project" ? selectedProject : "Overview"}</h2>
                  <p>{activeView === "project" ? `Employee activity and page visits for ${selectedProject}.` : "Overall employee activity across all tracked applications."}</p>
                </div>
                <div className="page-actions">
                  <button onClick={load} disabled={loading}>Refresh</button>
                  <button className="secondary" onClick={handleExport}>Export as Excel</button>
                </div>
              </div>

              <SummaryCards summary={summary} />

              <Filters
                filters={filters}
                setFilters={setFilters}
                onApply={load}
                employeeIds={[...new Set(sessions.map((item) => item.employee_id).filter(Boolean))].sort()}
                employeeNames={[...new Set(sessions.map((item) => item.employee_name).filter(Boolean))].sort()}
              />
              {loading && <div className="status-message">Loading activity data...</div>}
              {error && <div className="error-message">{String(error)}</div>}

              <div className="panel">
                <div className="section-heading"><h2>Employee Sessions</h2><span>{sessionTotal} records</span></div>
                <SessionTable sessions={sessions} onViewSession={openSessionDetails} />
                <div className="session-pagination">
                  <span>Page {sessionPage} of {Math.max(1, Math.ceil(sessionTotal / SESSION_PAGE_SIZE))}</span>
                  <div className="page-actions">
                    <button className="secondary" disabled={sessionPage <= 1 || loading} onClick={() => setSessionPage(page => Math.max(1, page - 1))}>Previous</button>
                    <button disabled={sessionPage >= Math.ceil(sessionTotal / SESSION_PAGE_SIZE) || loading} onClick={() => setSessionPage(page => page + 1)}>Next</button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

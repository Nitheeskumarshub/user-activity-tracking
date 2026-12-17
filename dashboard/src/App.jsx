import { useCallback, useEffect, useMemo, useState } from "react";
import { api, adminApi, setAdminToken } from "./api";
import SummaryCards from "./components/SummaryCards";
import UserWorkingHoursChart from "./components/UserWorkingHoursChart";
import Filters from "./components/Filters";
import SessionTable from "./components/SessionTable";
import SessionPageActivities from "./components/SessionPageActivities";
import ManagementPages from "./components/ManagementPages";
import SettingsPage from "./components/SettingsPage";
import ReportsPage from "./components/ReportsPage";
import ActiveUsersTable from "./components/ActiveUsersTable";

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="settings-nav-icon">
      <path d="M10.2 2.9h3.6l.55 2.15c.55.18 1.07.43 1.55.75l2.08-.78 1.8 3.12-1.55 1.6c.1.56.1 1.14 0 1.7l1.55 1.6-1.8 3.12-2.08-.78c-.48.32-1 .57-1.55.75l-.55 2.15h-3.6l-.55-2.15a7.2 7.2 0 0 1-1.55-.75l-2.08.78-1.8-3.12 1.55-1.6a5 5 0 0 1 0-1.7l-1.55-1.6 1.8-3.12 2.08.78c.48-.32 1-.57 1.55-.75L10.2 2.9Z" />
      <circle cx="12" cy="10.6" r="2.55" />
    </svg>
  );
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("admin_token") || "");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("uat-theme") || "light");

  useEffect(() => {
    localStorage.setItem("uat-theme", theme);
  }, [theme]);
  const [loginError, setLoginError] = useState("");
  const [adminProfile, setAdminProfile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [workingHours, setWorkingHours] = useState([]);
  const [projectHours, setProjectHours] = useState([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");
  const [sessions, setSessions] = useState([]);
  const [activeUserSessions, setActiveUserSessions] = useState([]);
  const [activeUsersLoading, setActiveUsersLoading] = useState(false);
  const [activeUsersError, setActiveUsersError] = useState("");
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionPage, setSessionPage] = useState(1);
  const SESSION_PAGE_SIZE = 50;
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [sessionReturnView, setSessionReturnView] = useState("overview");
  const [selectedChartItem, setSelectedChartItem] = useState(null);
  const [chartDetailWorkingHours, setChartDetailWorkingHours] = useState([]);
  const [chartDetailLoading, setChartDetailLoading] = useState(false);
  const [chartDetailError, setChartDetailError] = useState("");
  const [pageWorkingHours, setPageWorkingHours] = useState([]);
  const [pageChartLoading, setPageChartLoading] = useState(false);
  const [pageChartError, setPageChartError] = useState("");
  const [activeView, setActiveView] = useState("overview");
  const [activeUsersSource, setActiveUsersSource] = useState("overview");
  const [overviewMetric, setOverviewMetric] = useState("projects");
  const [selectedSummaryCard, setSelectedSummaryCard] = useState("");
  const [overallUserHours, setOverallUserHours] = useState([]);
  const [settingsSection, setSettingsSection] = useState("admins");
  const [selectedProject, setSelectedProject] = useState("");
  const [expandedProjects, setExpandedProjects] = useState({});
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

  const applicationFilter =
    ["project", "projectReports"].includes(activeView) ||
    (activeView === "activeUsers" && activeUsersSource === "project") ||
    (["chartDetails", "pageHours"].includes(activeView) && selectedChartItem?.source === "project")
      ? selectedProject : "";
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

  // Load the complete per-user working-time aggregation for the selected project.
  // This is separate from the paginated session table so the chart includes every matching user.
  useEffect(() => {
    if (!token || activeView !== "project" || !selectedProject) {
      setWorkingHours([]);
      setChartError("");
      return;
    }
    let cancelled = false;
    setChartLoading(true);
    setChartError("");
    const dateFrom = filters.date_from ? filters.date_from.slice(0, 10) : undefined;
    const dateTo = filters.date_to ? filters.date_to.slice(0, 10) : undefined;
    api.managementAnalytics({
      application_name: selectedProject,
      date_from: dateFrom,
      date_to: dateTo,
      employee_id: filters.employee_id || undefined,
      employee_name: filters.employee_name || undefined,
      session_status: filters.session_status || undefined,
    }).then((result) => {
      if (!cancelled) setWorkingHours(result.employee_working_hours || []);
    }).catch((err) => {
      if (!cancelled) setChartError(err?.response?.data?.detail || err.message || "Unable to load working-hours chart.");
    }).finally(() => {
      if (!cancelled) setChartLoading(false);
    });
    return () => { cancelled = true; };
  }, [token, activeView, selectedProject, filters.employee_id, filters.employee_name, filters.session_status, filters.date_from, filters.date_to]);

  useEffect(() => {
    if (!token || activeView !== "overview") return;
    let cancelled = false;
    api.managementAnalytics({}).then(result => {
      if (!cancelled) {
        setProjectHours((result.application_usage || []).map(item => ({
          application_name: item.application_name, seconds: item.seconds || 0
        })));
        setOverallUserHours(result.employee_working_hours || []);
      }
    }).catch(() => { if (!cancelled) { setProjectHours([]); setOverallUserHours([]); } });
    return () => { cancelled = true; };
  }, [token, activeView]);

  // Fetch current ACTIVE sessions separately from the paginated historical session list.
  useEffect(() => {
    if (!token || activeView !== "activeUsers") {
      setActiveUserSessions([]);
      setActiveUsersError("");
      return;
    }
    let cancelled = false;
    setActiveUsersLoading(true);
    setActiveUsersError("");
    api.sessions({
      application_name: activeUsersSource === "project" ? (selectedProject || undefined) : undefined,
      session_status: "ACTIVE",
      page: 1,
      page_size: 500,
    }).then(result => {
      if (!cancelled) setActiveUserSessions(result.items || []);
    }).catch(err => {
      if (!cancelled) setActiveUsersError(
        err?.response?.data?.detail || err.message || "Unable to load active users."
      );
    }).finally(() => {
      if (!cancelled) setActiveUsersLoading(false);
    });
    return () => { cancelled = true; };
  }, [token, activeView, selectedProject, activeUsersSource]);

  function openSessionDetails(session) {
    setSessionReturnView(activeView);
    setSelectedSession(session);
    setActiveView("pageActivities");
  }

  function backToSessions() {
    setSelectedSession(null);
    setActiveView(sessionReturnView || (selectedChartItem ? "chartDetails" : (selectedProject ? "project" : "overview")));
  }

  function openChartDetails(item) {
    setSelectedChartItem({
      ...item,
      source: activeView === "project" ? "project" : "overview",
      application_name: item.application_name || selectedProject,
    });
    setSelectedSession(null);
    setActiveView("chartDetails");
  }

  function openPageHours(item) {
    setSelectedChartItem(current => ({
      ...current,
      selected_employee_id: item.employee_id,
      selected_employee_name: item.employee_name || item.employee_id,
    }));
    setActiveView("pageHours");
  }

  // Overview's Total Users chart should skip the intermediate user-working-hours
  // detail chart and open the selected employee's page-working-hours directly.
  function openOverviewPageHours(item) {
    setSelectedChartItem({
      ...item,
      source: "overview",
      application_name: item.application_name || undefined,
      selected_employee_id: item.employee_id,
      selected_employee_name: item.employee_name || item.employee_id,
    });
    setSelectedSession(null);
    setActiveView("pageHours");
  }

  // Project dashboards go directly from the selected user's bar to page hours.
  function openProjectPageHours(item) {
    setSelectedChartItem({
      ...item,
      source: "project",
      application_name: selectedProject,
      selected_employee_id: item.employee_id,
      selected_employee_name: item.employee_name || item.employee_id,
    });
    setActiveView("pageHours");
  }

  function backFromPageHours() {
    if (selectedChartItem?.source === "project") {
      setSelectedChartItem(null);
      setActiveView("project");
    } else if (selectedChartItem?.source === "overview") {
      setSelectedChartItem(null);
      setActiveView("overview");
      setOverviewMetric("users");
    } else {
      setActiveView("chartDetails");
    }
  }

  function backToChart() {
    setSelectedSession(null);
    setSelectedChartItem(null);
    setActiveView(selectedProject ? "project" : "overview");
  }

  useEffect(() => {
    if (!token || activeView !== "chartDetails" || !selectedChartItem) {
      setChartDetailWorkingHours([]);
      return;
    }
    let cancelled = false;
    setChartDetailLoading(true);
    setChartDetailError("");
    api.managementAnalytics({
      application_name: selectedChartItem.application_name || undefined,
      employee_id: selectedChartItem.employee_id || undefined,
    }).then(result => {
      if (!cancelled) setChartDetailWorkingHours(result.employee_working_hours || []);
    }).catch(err => {
      if (!cancelled) setChartDetailError(
        err?.response?.data?.detail || err.message || "Unable to load user working-hours chart."
      );
    }).finally(() => {
      if (!cancelled) setChartDetailLoading(false);
    });
    return () => { cancelled = true; };
  }, [token, activeView, selectedChartItem]);

  useEffect(() => {
    if (!token || activeView !== "pageHours" || !selectedChartItem?.selected_employee_id) {
      setPageWorkingHours([]);
      return;
    }
    let cancelled = false;
    setPageChartLoading(true);
    setPageChartError("");
    api.managementPageAnalytics({
      application_name: selectedChartItem.application_name,
      employee_id: selectedChartItem.selected_employee_id,
    }).then(result => {
      if (!cancelled) setPageWorkingHours(result.page_working_hours || []);
    }).catch(err => {
      if (!cancelled) setPageChartError(
        err?.response?.data?.detail || err.message || "Unable to load page working-hours chart."
      );
    }).finally(() => {
      if (!cancelled) setPageChartLoading(false);
    });
    return () => { cancelled = true; };
  }, [token, activeView, selectedChartItem]);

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

      // Install the newly issued token before authenticated requests run.
      // Immediately display the identity returned by the login endpoint.
      setAdminToken(result.access_token);
      setAdminProfile(result);
      setToken(result.access_token);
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
    setSelectedSummaryCard("");
    setActiveView("overview");
    setActiveUsersSource("overview");
    setOverviewMetric("projects");
    setSelectedProject("");
    setSelectedSession(null);
    setFilters({ employee_id: "", employee_name: "", application_name: "", page_name: "", session_status: "", date_from: "", date_to: "" });
  }

  function showProject(name) {
    setSelectedSummaryCard("");
    setSelectedProject(name);
    setActiveView("project");
    setSelectedSession(null);
    setFilters({ employee_id: "", employee_name: "", application_name: "", page_name: "", session_status: "", date_from: "", date_to: "" });
  }

  if (!token) return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleLogin}>
        <div className="brand-lockup">
          <div className="brand-name">User Activity Management</div>
        </div>
        <h1>Login</h1>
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
    name: app.application_name
  }));

  return (
    <div className="workspace" data-theme={theme}>
      <div className="dashboard-layout">
        <aside className="sidebar">
          <div className="sidebar-brand"><h1>User Activity Tracking</h1></div>
          <button className={`nav-link settings-link ${activeView === "settings" ? "active" : ""}`} onClick={() => { setActiveView("settings"); setSelectedProject(""); }}>
            <SettingsIcon /><span>Settings</span>
          </button>
          <button className={`nav-link ${activeView === "overview" || (activeView === "activeUsers" && activeUsersSource === "overview") ? "active" : ""}`} onClick={showOverview}>
            <svg className="overview-nav-icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="3" width="8" height="8" rx="1" />
              <rect x="13" y="3" width="8" height="8" rx="1" />
              <rect x="3" y="13" width="8" height="8" rx="1" />
              <rect x="13" y="13" width="8" height="8" rx="1" />
            </svg><span>Overview</span>
          </button>

          <div className="sidebar-heading">PROJECTS</div>
          <div className="project-list">
            {projectCounts.map((project) => {
              const isExpanded = Boolean(expandedProjects[project.name]);
              // Keep the project's Dashboard navigation highlighted throughout
              // dashboard-related views, including Active Users and drill-downs.
              const isProjectDashboardView =
                ["project", "projectReports"].includes(activeView) ||
                (activeView === "activeUsers" && activeUsersSource === "project") ||
                (["chartDetails", "pageHours"].includes(activeView) && selectedChartItem?.source === "project");
              const isSelected = selectedProject === project.name && isProjectDashboardView;
              return (
                <div className={`project-nav-group ${isSelected ? "project-selected" : ""}`} key={project.name}>
                  <button
                    type="button"
                    className={`nav-link project-link ${isSelected ? "active" : ""}`}
                    onClick={() => {
                      setExpandedProjects(current => ({ ...current, [project.name]: !current[project.name] }));
                      if (!isSelected) showProject(project.name);
                    }}
                    title={project.name}
                    aria-expanded={isExpanded}
                  >
                    <span className="project-dot" />
                    <span className="project-name">{project.name}</span>
                    <svg className={`project-chevron ${isExpanded ? "expanded" : ""}`} viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                  {isExpanded && (
                    <div className="project-subnav">
                      <button
                        type="button"
                        className={`project-subnav-link ${isSelected && activeView !== "projectReports" ? "active" : ""}`}
                        onClick={() => showProject(project.name)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></svg>
                        <span>Dashboard</span>
                      </button>
                      <button
                        type="button"
                        className={`project-subnav-link ${selectedProject === project.name && activeView === "projectReports" ? "active" : ""}`}
                        onClick={() => {
                          setSelectedProject(project.name);
                          setActiveView("projectReports");
                          setSelectedSession(null);
                          setFilters({ employee_id: "", employee_name: "", application_name: "", page_name: "", session_status: "", date_from: "", date_to: "" });
                        }}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 12h8M8 16h8" /></svg>
                        <span>Reports</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {projectCounts.length === 0 && <p className="sidebar-empty">No tracked applications yet</p>}
          </div>
{/*
          <div className="management-divider" />
          <div className="sidebar-heading management-heading">MANAGEMENT</div>
          <div className="management-nav">
            {[
              ["employees", "♧", "Users"],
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

        <div className="main-area">
          <header className="dashboard-header">
            <nav className="header-breadcrumbs" aria-label="Breadcrumb">
              <span className="breadcrumb-root">User Activity Tracking</span>
              {activeView === "settings" ? (
                <><span className="breadcrumb-separator">›</span><span>Settings</span><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">{settingsSection === "admins" ? "Admin Management" : settingsSection === "security" ? "Security" : "System Configuration"}</span></>
              ) : activeView === "overview" ||
                  (activeView === "activeUsers" && activeUsersSource === "overview") ? (
                <><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">Overview</span></>
              ) : activeView === "chartDetails" ? (
                <><span className="breadcrumb-separator">›</span><span>{selectedChartItem?.application_name || "Project"}</span><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">User Working Hours</span></>
              ) : activeView === "pageHours" ? (
                <><span className="breadcrumb-separator">›</span><span>{selectedChartItem?.application_name || "Project"}</span><span className="breadcrumb-separator">›</span><span>{selectedChartItem?.selected_employee_name || "User"}</span><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">Page Working Hours</span></>
              ) : activeView === "pageActivities" ? (
                <><span className="breadcrumb-separator">›</span><span>{selectedProject || selectedSession?.application_name || "Project"}</span><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">Session Details</span></>
              ) : ["project", "projectReports"].includes(activeView) ||
                  (activeView === "activeUsers" && activeUsersSource === "project") ? (
                <><span className="breadcrumb-separator">›</span><span>{selectedProject}</span><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">{activeView === "projectReports" ? "Reports" : "Dashboard"}</span></>
              ) : (
                <><span className="breadcrumb-separator">›</span><span className="breadcrumb-current">{activeView.charAt(0).toUpperCase() + activeView.slice(1)}</span></>
              )}
            </nav>
            <div className="header-account">
              <button type="button" className="theme-toggle"
                onClick={() => setTheme(current => current === "light" ? "dark" : "light")}
                aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                title={theme === "light" ? "Dark mode" : "Light mode"}>
                {theme === "light" ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.7 8.7 0 1 0 20.5 15.2Z"/></svg>
                )}
              </button>
              <span className="header-username">{adminProfile?.username || "Admin"}</span>
              <button className="secondary" onClick={handleLogout}>Logout</button>
            </div>
          </header>
          <main className="dashboard-content">
          {activeView === "pageActivities" && selectedSession ? (
            <SessionPageActivities
              session={selectedSession}
              onBack={backToSessions}
            />
          ) : ["employees", "attendance", "analytics", "reports", "notifications"].includes(activeView) ? (
            <ManagementPages view={activeView} applications={applications} />
          ) : activeView === "projectReports" ? (
            <ReportsPage applicationName={selectedProject} />
          ) : activeView === "settings" ? (
            <SettingsPage adminProfile={adminProfile} onPasswordChanged={handleLogout} onSectionChange={setSettingsSection} />
          ) : (
            <section className="content-page">
              <div className={`page-heading${activeView === "overview" ? " overview-page-heading" : ""}`}>
                <div className={activeView === "overview" ? "overview-heading-title" : ""}>
                  {["project", "projectReports"].includes(activeView) ? (
                    <h2>{activeView === "projectReports" ? "Reports" : "Dashboard"}</h2>
                  ) : activeView === "activeUsers" ? (
                    <h2>{activeUsersSource === "overview" ? "Overview" : "Dashboard"}</h2>
                  ) : (
                    <h2>Overview</h2>
                  )}
                </div>
                {(activeView === "overview" || activeView === "project" || activeView === "activeUsers" ||
                  (["chartDetails", "pageHours"].includes(activeView) && ["overview", "project"].includes(selectedChartItem?.source))) ? (
                  <Filters compact filters={filters} setFilters={setFilters} onApply={load} />
                ) : (
                  <div className="page-actions">
                    <button onClick={load} disabled={loading}>Refresh</button>
                    <button className="secondary" onClick={handleExport}>Export as Excel</button>
                  </div>
                )}
              </div>

              <SummaryCards
                summary={summary}
                totalProjects={applications.length}
                hideTotalProjects={activeView === "project" ||
                  (activeView === "activeUsers" && activeUsersSource === "project") ||
                  (["chartDetails", "pageHours"].includes(activeView) && selectedChartItem?.source === "project")}
                onCardClick={(label) => {
                  setSelectedSummaryCard(label);
                  setSelectedSession(null);
                  setSelectedChartItem(null);
                  if (["overview", "activeUsers"].includes(activeView) && activeUsersSource === "overview") {
                    if (label === "Total Projects") {
                      setActiveView("overview");
                      setOverviewMetric("projects");
                    } else if (label === "Total Users") {
                      setActiveView("overview");
                      setOverviewMetric("users");
                    } else if (label === "Active Users") {
                      setActiveUsersSource("overview");
                      setActiveView("activeUsers");
                    }
                  } else if (label === "Total Users") {
                    setActiveView("project");
                  } else if (label === "Active Users") {
                    setActiveUsersSource("project");
                    setActiveView("activeUsers");
                  }
                }}
                activeCard={selectedSummaryCard}
              />

              {activeView !== "overview" && activeView !== "project" && activeView !== "activeUsers" &&
                !(["chartDetails", "pageHours"].includes(activeView) && ["overview", "project"].includes(selectedChartItem?.source)) && (
                <Filters
                  filters={filters}
                  setFilters={setFilters}
                  onApply={load}
                  employeeIds={[...new Set(sessions.map((item) => item.employee_id).filter(Boolean))].sort()}
                  employeeNames={[...new Set(sessions.map((item) => item.employee_name).filter(Boolean))].sort()}
                />
              )}

              {loading && <div className="status-message">Loading activity data...</div>}
              {error && <div className="error-message">{String(error)}</div>}

              {activeView === "activeUsers" && (
                <div className="active-users-section">
                  <div className="section-heading working-hours-heading active-users-section-heading">
                    <div className="working-hours-title">
                      <h2>Active Users</h2>
                    </div>
                    <span className="active-users-count">{activeUserSessions.length} active session{activeUserSessions.length === 1 ? "" : "s"}</span>
                  </div>
                  {activeUsersLoading && <div className="status-message">Loading active users...</div>}
                  {activeUsersError && <div className="error-message">{activeUsersError}</div>}
                  {!activeUsersLoading && !activeUsersError && activeUserSessions.length > 0 && (
                    <ActiveUsersTable sessions={activeUserSessions} onViewSession={openSessionDetails} />
                  )}
                  {!activeUsersLoading && !activeUsersError && activeUserSessions.length === 0 && (
                    <div className="active-users-empty">
                      <strong>No active users at the moment</strong>
                    </div>
                  )}
                </div>
              )}

              {activeView === "overview" && overviewMetric === "projects" && (
                <UserWorkingHoursChart data={projectHours} category="project"
                  title="Project Working Hours" onBarClick={openChartDetails} />
              )}
              {activeView === "overview" && overviewMetric === "users" && (
                <UserWorkingHoursChart data={overallUserHours} category="user"
                  title="User Working Hours" onBarClick={openOverviewPageHours} />
              )}
              {activeView === "project" && (
                <>
                  {chartLoading && <div className="status-message">Preparing user working-hours chart...</div>}
                  {chartError && <div className="error-message">{chartError}</div>}
                  {!chartLoading && !chartError && (
                    <UserWorkingHoursChart data={workingHours} category="user"
                      title="User Working Hours" onBarClick={openProjectPageHours} />
                  )}
                </>
              )}
              {activeView === "chartDetails" && (
                <>
                  {chartDetailLoading && <div className="status-message">Preparing user working-hours chart...</div>}
                  {chartDetailError && <div className="error-message">{chartDetailError}</div>}
                  {!chartDetailLoading && !chartDetailError && (
                    <UserWorkingHoursChart data={chartDetailWorkingHours} category="user"
                      title="User Working Hours" onBarClick={openPageHours} onBack={backToChart} />
                  )}
                </>
              )}
              {activeView === "pageHours" && (
                <>
                  {pageChartLoading && <div className="status-message">Preparing page working-hours chart...</div>}
                  {pageChartError && <div className="error-message">{pageChartError}</div>}
                  {!pageChartLoading && !pageChartError && (
                    <UserWorkingHoursChart data={pageWorkingHours} category="page"
                      title="Page Working Hours" onBack={backFromPageHours} />
                  )}
                </>
              )}
            </section>
          )}
          </main>
        </div>
      </div>
    </div>
  );
}

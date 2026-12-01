import { useEffect, useState } from "react";
import { adminApi } from "../api";

const emptyAdmin = { username: "", full_name: "", password: "", phone_number: "", email_address: "" };
const emptyPassword = { current_password: "", new_password: "", confirm_password: "" };

function SectionCard({ icon, title, description, active, onClick }) {
  return <button type="button" className={`settings-feature-card${active ? " active" : ""}`} onClick={onClick} aria-pressed={active}>
    <span className="settings-feature-icon" aria-hidden="true">{icon}</span>
    <span className="settings-feature-title">{title}</span>
    <span className="settings-feature-description">{description}</span>
  </button>;
}

function Message({ children, error = false }) {
  return children ? <div className={error ? "error-message settings-feedback" : "settings-success settings-feedback"}>{children}</div> : null;
}

export default function SettingsPage({ adminProfile, onPasswordChanged }) {
  const [section, setSection] = useState("admins");
  const [form, setForm] = useState(emptyAdmin);
  const [admins, setAdmins] = useState([]);
  const [password, setPassword] = useState(emptyPassword);
  const [system, setSystem] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadAdmins() {
    const result = await adminApi.users();
    setAdmins(Array.isArray(result) ? result : result.items || []);
  }
  async function loadSystem() {
    setBusy(true); setError("");
    try { setSystem(await adminApi.systemStatus()); }
    catch (e) { setError(e?.response?.data?.detail || "Could not retrieve system status."); }
    finally { setBusy(false); }
  }
  useEffect(() => { loadAdmins().catch(e => setError(e?.response?.data?.detail || "Could not load administrator accounts.")); }, []);
  useEffect(() => { if (section === "system") loadSystem(); }, [section]);

  async function createAdmin(e) {
    e.preventDefault(); setMessage(""); setError(""); setBusy(true);
    try { const created = await adminApi.createUser(form); setMessage(`Administrator ${created.username} created successfully.`); setForm(emptyAdmin); await loadAdmins(); }
    catch (e) { setError(e?.response?.data?.detail || "Could not create administrator."); }
    finally { setBusy(false); }
  }
  async function toggleAdmin(user) {
    if (user.username === adminProfile?.username && user.is_active) { setError("You cannot deactivate your own account."); return; }
    const next = !user.is_active;
    if (!window.confirm(`${next ? "Activate" : "Deactivate"} ${user.username}?`)) return;
    setError(""); setMessage("");
    try { await adminApi.updateUserStatus(user.id, next); setMessage(`${user.username} ${next ? "activated" : "deactivated"}.`); await loadAdmins(); }
    catch (e) { setError(e?.response?.data?.detail || "Could not update administrator status."); }
  }
  async function editAdmin(user) {
    const full_name = window.prompt("Full name", user.full_name || ""); if (full_name === null) return;
    const phone_number = window.prompt("Phone number", user.phone_number || ""); if (phone_number === null) return;
    const email_address = window.prompt("Email address", user.email_address || ""); if (email_address === null) return;
    setError(""); setMessage("");
    try { await adminApi.updateUser(user.id, { full_name, phone_number, email_address }); setMessage(`${user.username} details updated.`); await loadAdmins(); }
    catch (e) { setError(e?.response?.data?.detail || "Could not update administrator details."); }
  }
  async function changePassword(e) {
    e.preventDefault(); setMessage(""); setError("");
    if (password.new_password !== password.confirm_password) { setError("New password and confirmation do not match."); return; }
    if (password.new_password.length < 8) { setError("New password must contain at least 8 characters."); return; }
    setBusy(true);
    try { const result = await adminApi.changePassword({ current_password: password.current_password, new_password: password.new_password }); setMessage(result.message); setPassword(emptyPassword); onPasswordChanged?.(); }
    catch (e) { setError(e?.response?.data?.detail || "Could not change password."); }
    finally { setBusy(false); }
  }

  return <section className="content-page settings-page">
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRATION</div><h2>Settings</h2><p>Manage administrator accounts, account security and system health.</p></div></div>
    <div className="settings-feature-grid">
      <SectionCard icon="♙" title="Admin Management" description="Create and manage administrators" active={section === "admins"} onClick={() => { setSection("admins"); setMessage(""); setError(""); }} />
      <SectionCard icon="♢" title="Security" description="Password and access settings" active={section === "security"} onClick={() => { setSection("security"); setMessage(""); setError(""); }} />
      <SectionCard icon="▤" title="System Configuration" description="Database and tracking status" active={section === "system"} onClick={() => { setSection("system"); setMessage(""); setError(""); }} />
    </div>
    <Message error>{error}</Message><Message>{message}</Message>

    {section === "admins" && <>
      <div className="panel settings-panel"><div className="section-heading"><div><h2>Create User</h2><p className="settings-subtitle">Add an administrator account to the dashboard.</p></div></div>
        <form className="create-user-form" onSubmit={createAdmin}>
          <div className="admin-form-grid">
            <label htmlFor="new-admin-username">User Name</label><input id="new-admin-username" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} minLength={3} maxLength={80} autoComplete="off" required />
            <label htmlFor="new-admin-name">Name</label><input id="new-admin-name" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} maxLength={120} required />
            <label htmlFor="new-admin-password">Password</label><input id="new-admin-password" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} minLength={8} maxLength={128} autoComplete="new-password" required />
            <label htmlFor="new-admin-phone">Phone Number</label><input id="new-admin-phone" type="tel" value={form.phone_number} onChange={e => setForm({ ...form, phone_number: e.target.value })} maxLength={25} required />
            <label htmlFor="new-admin-email">Email Address</label><input id="new-admin-email" type="email" value={form.email_address} onChange={e => setForm({ ...form, email_address: e.target.value })} maxLength={254} required />
          </div>
          <button className="create-admin-button" type="submit" disabled={busy}>{busy ? "Creating..." : "Create User"}</button>
        </form>
      </div>
      <div className="panel"><div className="section-heading"><h2>Administrator Directory</h2><span>{admins.length} accounts</span></div>
        <div className="table-wrap"><table><thead><tr><th>Username</th><th>Name</th><th>Email</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {admins.map(user => <tr key={user.id}><td>{user.username}{user.username === adminProfile?.username ? " (You)" : ""}</td><td>{user.full_name || "—"}</td><td>{user.email_address || "—"}</td><td>{user.phone_number || "—"}</td><td><span className={`admin-state ${user.is_active ? "active" : "inactive"}`}>{user.is_active ? "Active" : "Inactive"}</span></td><td><div className="admin-row-actions"><button type="button" className="secondary compact-button" onClick={() => editAdmin(user)}>Edit</button><button type="button" className="secondary compact-button" onClick={() => toggleAdmin(user)}>{user.is_active ? "Deactivate" : "Activate"}</button></div></td></tr>)}
        </tbody></table>{!admins.length && <p className="empty-state">No administrator accounts found.</p>}</div>
      </div>
    </>}

    {section === "security" && <div className="panel settings-panel"><h2>Change Password</h2><p className="settings-subtitle">Update the password for your signed-in administrator account.</p>
      <form className="settings-security-form" onSubmit={changePassword}>
        <label>Current Password<input type="password" value={password.current_password} onChange={e => setPassword({ ...password, current_password: e.target.value })} autoComplete="current-password" required /></label>
        <label>New Password<input type="password" value={password.new_password} onChange={e => setPassword({ ...password, new_password: e.target.value })} minLength={8} autoComplete="new-password" required /></label>
        <label>Confirm New Password<input type="password" value={password.confirm_password} onChange={e => setPassword({ ...password, confirm_password: e.target.value })} minLength={8} autoComplete="new-password" required /></label>
        <p className="settings-hint">Use at least 8 characters. Your password is securely hashed before it is stored.</p>
        <button type="submit" disabled={busy}>{busy ? "Updating..." : "Update Password"}</button>
      </form>
    </div>}

    {section === "system" && <div className="panel settings-panel"><div className="section-heading"><div><h2>System Configuration</h2><p className="settings-subtitle">Live connection checks for the tracking dashboard.</p></div><button type="button" className="secondary" onClick={loadSystem} disabled={busy}>Refresh Status</button></div>
      {busy && <p className="status-message">Checking system connections...</p>}
      <div className="system-status-grid">
        {[ ["Backend Server", system?.backend], ["PostgreSQL Database", system?.database], ["Tracking API", system?.tracking_api] ].map(([label, value]) => <div className="system-status-item" key={label}><span className="system-status-dot" data-state={value === "online" || value === "connected" || value === "available" ? "ok" : value ? "bad" : "wait"}></span><div><strong>{label}</strong><small>{value ? value.charAt(0).toUpperCase() + value.slice(1) : "Not checked"}</small></div></div>)}
      </div>
      <p className="settings-hint">Last checked: {system?.checked_at ? new Date(system.checked_at).toLocaleString() : "Not checked yet"}</p>
      <p className="settings-hint">The dashboard refreshes its overview data automatically every 20 seconds. This interval is currently fixed in the dashboard configuration.</p>
    </div>}
  </section>;
}

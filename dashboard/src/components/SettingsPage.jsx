import { useEffect, useState } from "react";
import { adminApi } from "../api";

const emptyAdmin = { username: "", full_name: "", password: "", phone_number: "", email_address: "" };
const emptyPassword = { new_password: "", confirm_password: "" };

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

export default function SettingsPage({ adminProfile, onPasswordChanged, onSectionChange }) {
  const [section, setSection] = useState("admins");
  const [form, setForm] = useState(emptyAdmin);
  const [admins, setAdmins] = useState([]);
  const [password, setPassword] = useState(emptyPassword);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
  useEffect(() => { onSectionChange?.(section); }, [section, onSectionChange]);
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
    try { const result = await adminApi.changePassword({ new_password: password.new_password }); setMessage(result.message); setPassword(emptyPassword); onPasswordChanged?.(); }
    catch (e) { setError(e?.response?.data?.detail || "Could not change password."); }
    finally { setBusy(false); }
  }

  return <section className="content-page settings-page">
    <div className="page-heading"><div><h2>Settings</h2></div></div>
    <div className="settings-feature-grid">
      <SectionCard icon="♙" title="Admin Management" description="Create and manage administrators" active={section === "admins"} onClick={() => { setSection("admins"); setMessage(""); setError(""); }} />
      <SectionCard icon="♢" title="Security" description="Password and access settings" active={section === "security"} onClick={() => { setSection("security"); setMessage(""); setError(""); }} />
      <SectionCard icon="▤" title="System Configuration" description="Database and tracking status" active={section === "system"} onClick={() => { setSection("system"); setMessage(""); setError(""); }} />
    </div>
    <Message error>{error}</Message><Message>{message}</Message>

    {section === "admins" && <>
      <div className="panel settings-panel"><div className="section-heading"><div><h2>Create User</h2></div></div>
        <form className="create-user-form" onSubmit={createAdmin}>
          <div className="admin-form-grid">
            <label htmlFor="new-admin-username">Username <span style={{ color: "#dc2626" }}>*</span></label><input id="new-admin-username" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} minLength={3} maxLength={80} autoComplete="off" required />
            <label htmlFor="new-admin-name">Name <span style={{ color: "#dc2626" }}>*</span></label><input id="new-admin-name" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} maxLength={120} required />
            <label htmlFor="new-admin-password">Password <span style={{ color: "#dc2626" }}>*</span></label>
            <div className="settings-password-wrap">
              <input id="new-admin-password" type={showCreatePassword ? "text" : "password"} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} minLength={8} maxLength={128} autoComplete="new-password" required />
              <button type="button" className="settings-password-toggle" onClick={() => setShowCreatePassword(v => !v)} aria-label={showCreatePassword ? "Hide password" : "Show password"} title={showCreatePassword ? "Hide password" : "Show password"}>
                {showCreatePassword ? <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.3 3.3-.7"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>}
              </button>
            </div>
            <label htmlFor="new-admin-phone">Phone Number</label><input id="new-admin-phone" type="tel" value={form.phone_number} onChange={e => setForm({ ...form, phone_number: e.target.value })} maxLength={25} />
            <label htmlFor="new-admin-email">Email Address</label><input id="new-admin-email" type="email" value={form.email_address} onChange={e => setForm({ ...form, email_address: e.target.value })} maxLength={254} />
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

    {section === "security" && <div className="panel settings-panel"><h2>Change Password</h2>
      <form className="settings-security-form" onSubmit={changePassword}>
        <label>New Password<div className="settings-password-wrap"><input type={showNewPassword ? "text" : "password"} value={password.new_password} onChange={e => setPassword({ ...password, new_password: e.target.value })} minLength={8} autoComplete="new-password" required /><button type="button" className="settings-password-toggle" onClick={() => setShowNewPassword(v => !v)} aria-label={showNewPassword ? "Hide new password" : "Show new password"}>{showNewPassword ? <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.3 3.3-.7"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>}</button></div></label>
        <label>Confirm New Password<div className="settings-password-wrap"><input type={showConfirmPassword ? "text" : "password"} value={password.confirm_password} onChange={e => setPassword({ ...password, confirm_password: e.target.value })} minLength={8} autoComplete="new-password" required /><button type="button" className="settings-password-toggle" onClick={() => setShowConfirmPassword(v => !v)} aria-label={showConfirmPassword ? "Hide confirmation" : "Show confirmation"}>{showConfirmPassword ? <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.3 3.3-.7"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>}</button></div></label>
        
        <button type="submit" disabled={busy}>{busy ? "Updating..." : "Update Password"}</button>
      </form>
    </div>}

    {section === "system" && <div className="panel settings-panel"><div className="section-heading"><div><h2>System Configuration</h2></div><button type="button" className="secondary" onClick={loadSystem} disabled={busy}>Refresh Status</button></div>
      {busy && <p className="status-message">Checking system connections...</p>}
      <div className="system-status-grid">
        {[ ["Backend Server", system?.backend], ["PostgreSQL Database", system?.database], ["Tracking API", system?.tracking_api] ].map(([label, value]) => <div className="system-status-item" key={label}><span className="system-status-dot" data-state={value === "online" || value === "connected" || value === "available" ? "ok" : value ? "bad" : "wait"}></span><div><strong>{label}</strong><small>{value ? value.charAt(0).toUpperCase() + value.slice(1) : "Not checked"}</small></div></div>)}
      </div>
      
      
    </div>}
  </section>;
}

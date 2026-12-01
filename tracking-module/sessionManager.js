import { generateId } from "./trackingUtils";

const KEY = "activity_tracking_session_v1";

let state = {
  sessionId: null, employeeId: null, employeeName: null,
  applicationName: null, loginTimestamp: null, loginEventSent: false,
};

function persist() {
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* noop */ }
}

function restore() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}

export function initSession({ employee, applicationName }) {
  if (!employee || !employee.employeeId) return null;
  const saved = restore();
  if (
    saved &&
    saved.employeeId === employee.employeeId &&
    saved.applicationName === applicationName &&
    saved.sessionId
  ) {
    state = saved;
    return state;
  }
  state = {
    sessionId: generateId(),
    employeeId: employee.employeeId,
    employeeName: employee.employeeName || "",
    applicationName: applicationName || "Company App",
    loginTimestamp: new Date().toISOString(),
    loginEventSent: false,
  };
  persist();
  return state;
}

export function getSession() { return state; }
export function isLoginSent() { return !!state.loginEventSent; }
export function markLoginSent() { state.loginEventSent = true; persist(); }
export function clearSession() {
  state = {
    sessionId: null, employeeId: null, employeeName: null,
    applicationName: null, loginTimestamp: null, loginEventSent: false,
  };
  try { sessionStorage.removeItem(KEY); } catch (e) { /* noop */ }
}

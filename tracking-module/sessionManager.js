import { generateId } from "./trackingUtils";

// A tracking session represents one authenticated browser login context,
// not an employee record. sessionStorage keeps this ID isolated from other
// browsers and tabs while allowing the SPA to use it during navigation.
const KEY = "activity_tracking_session_v2";

let state = {
  sessionId: null,
  employeeId: null,
  employeeName: null,
  applicationName: null,
  loginTimestamp: null,
  loginEventSent: false,
};

function persist() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    // Tracking must not prevent the host application from working.
  }
}

export function initSession({ employee, applicationName }) {
  if (!employee || !employee.employeeId) return null;

  // Always issue a fresh ID when the tracker is initialized for an
  // authenticated login. Never key/reuse a session by employee_id:
  // one employee can have multiple independent concurrent logins.
  state = {
    sessionId: generateId(),
    employeeId: String(employee.employeeId),
    employeeName: employee.employeeName || "",
    applicationName: applicationName || "Company App",
    loginTimestamp: new Date().toISOString(),
    loginEventSent: false,
  };

  persist();
  return state;
}

export function getSession() {
  return state;
}

export function isLoginSent() {
  return !!state.loginEventSent;
}

export function markLoginSent() {
  state.loginEventSent = true;
  persist();
}

export function clearSession() {
  state = {
    sessionId: null,
    employeeId: null,
    employeeName: null,
    applicationName: null,
    loginTimestamp: null,
    loginEventSent: false,
  };

  try {
    sessionStorage.removeItem(KEY);
  } catch (e) {
    // Ignore unavailable sessionStorage.
  }
}

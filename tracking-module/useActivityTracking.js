import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getTrackingConfig } from "./trackingConfig";
import { getSession, isLoginSent, markLoginSent, clearSession } from "./sessionManager";
import {
  trackLogin, trackLogout, trackPageVisit, trackPageExit, trackHeartbeat, sendBeacon,
} from "./trackingService";
import { nowIso, generateId, resolvePageName, logDebug } from "./trackingUtils";

const tracker = {
  employeeRef: { current: null },
  currentVisit: null,
  heartbeatTimer: null,
  heartbeatInFlight: false,
  listenersAttached: false,
  loginPromise: null,
  loginSessionId: null,
  latestUrl: null,
  transitionPromise: Promise.resolve(),
};

function activeSecondsForVisit(visit, exitMs) {
  let ms = visit.activeMs || 0;
  if (visit.lastVisibleAt) ms += exitMs - visit.lastVisibleAt;
  return Math.max(0, Math.round(ms / 1000));
}

function buildExitPayload(visit, session, exitMs) {
  return {
    page_visit_id: visit.pageVisitId,
    session_id: session.sessionId,
    employee_id: session.employeeId,
    employee_name: session.employeeName,
    application_name: session.applicationName,
    page_name: visit.pageName,
    page_url: visit.pageUrl,
    exit_timestamp: new Date(exitMs).toISOString(),
    page_duration_seconds: Math.max(0, Math.round((exitMs - visit.entryMs) / 1000)),
    active_duration_seconds: activeSecondsForVisit(visit, exitMs),
  };
}

async function ensureLoginRecorded(employee, session) {
  if (!session?.sessionId) return;
  if (isLoginSent()) return;
  if (tracker.loginPromise && tracker.loginSessionId === session.sessionId) {
    return tracker.loginPromise;
  }

  tracker.loginSessionId = session.sessionId;
  tracker.loginPromise = trackLogin({
    employee_id: employee.employeeId,
    employee_name: employee.employeeName,
    session_id: session.sessionId,
    application_name: session.applicationName,
    login_timestamp: session.loginTimestamp,
    event_type: "LOGIN",
  })
    .then((result) => {
      markLoginSent();
      logDebug("login recorded", session.sessionId, result);
      return result;
    })
    .catch((error) => {
      tracker.loginPromise = null;
      tracker.loginSessionId = null;
      logDebug("login request failed; it will be retried", error?.message);
      throw error;
    });

  return tracker.loginPromise;
}

async function closeCurrentVisit({ useBeacon = false } = {}) {
  const visit = tracker.currentVisit;
  const session = getSession();
  if (!visit || !session?.sessionId) return;

  // Clear the current visit before awaiting so a second transition cannot close it twice.
  tracker.currentVisit = null;
  const payload = buildExitPayload(visit, session, Date.now());

  if (useBeacon) {
    sendBeacon("/page-exit", payload);
  } else {
    try {
      await trackPageExit(payload);
    } catch (error) {
      logDebug("page-exit request failed", error?.message);
    }
  }
  logDebug("page-exit", payload);
}

function onVisibilityChange() {
  const visit = tracker.currentVisit;
  if (!visit) return;
  if (document.visibilityState === "hidden") {
    if (visit.lastVisibleAt) {
      visit.activeMs += Date.now() - visit.lastVisibleAt;
      visit.lastVisibleAt = null;
    }
  } else {
    visit.lastVisibleAt = Date.now();
  }
}

function onPageHide() {
  closeCurrentVisit({ useBeacon: true });
  const session = getSession();
  const emp = tracker.employeeRef.current;
  if (session?.sessionId && emp) {
    sendBeacon("/heartbeat", {
      employee_id: emp.employeeId,
      employee_name: emp.employeeName,
      session_id: session.sessionId,
      current_page: null,
      heartbeat_timestamp: nowIso(),
    });
  }
}

function startHeartbeat() {
  if (!getTrackingConfig().enableHeartbeat || tracker.heartbeatTimer) return;
  tracker.heartbeatTimer = setInterval(() => {
    const emp = tracker.employeeRef.current;
    const session = getSession();
    if (!emp?.employeeId || !session?.sessionId || tracker.heartbeatInFlight) return;

    tracker.heartbeatInFlight = true;
    trackHeartbeat({
      employee_id: emp.employeeId,
      employee_name: emp.employeeName,
      session_id: session.sessionId,
      current_page: tracker.currentVisit?.pageName || null,
      heartbeat_timestamp: nowIso(),
    })
      .catch(() => {})
      .finally(() => { tracker.heartbeatInFlight = false; });
  }, getTrackingConfig().heartbeatIntervalMs);
}

function stopHeartbeat() {
  if (tracker.heartbeatTimer) {
    clearInterval(tracker.heartbeatTimer);
    tracker.heartbeatTimer = null;
  }
}

export function useActivityTracking(employee) {
  const location = useLocation();
  tracker.employeeRef.current = employee || tracker.employeeRef.current;

  useEffect(() => {
    const emp = tracker.employeeRef.current;
    if (!emp?.employeeId) return;
    const session = getSession();
    if (!session?.sessionId) return;

    ensureLoginRecorded(emp, session).catch(() => {});
    startHeartbeat();

    if (!tracker.listenersAttached) {
      tracker.listenersAttached = true;
      if (getTrackingConfig().enableVisibilityTracking) {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }
      window.addEventListener("pagehide", onPageHide);
      logDebug("listeners attached");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.employeeId]);

  useEffect(() => {
    const emp = tracker.employeeRef.current;
    if (!emp?.employeeId || !getTrackingConfig().enablePageTracking) return;
    const session = getSession();
    if (!session?.sessionId) return;

    const url = location.pathname + (location.search || "");
    tracker.latestUrl = url;
    if (tracker.currentVisit?.pageUrl === url) return;

    // Serialize page transitions. The initial page entry waits for the login
    // request, preventing the backend's "Session not found" response on Home.
    tracker.transitionPromise = tracker.transitionPromise
      .catch(() => {})
      .then(async () => {
        await ensureLoginRecorded(emp, session);
        if (tracker.latestUrl !== url) return;

        // React StrictMode can replay effects in development. Because page
        // transitions are serialized, a second queued effect for the same URL
        // must not close and recreate the visit that the first effect recorded.
        if (tracker.currentVisit?.pageUrl === url) return;

        await closeCurrentVisit();
        if (tracker.latestUrl !== url) return;

        const entryMs = Date.now();
        const visit = {
          pageVisitId: generateId(),
          pageName: resolvePageName(location.pathname, location.search || ""),
          pageUrl: url,
          entryMs,
          entryTimestamp: new Date(entryMs).toISOString(),
          activeMs: 0,
          lastVisibleAt: document.visibilityState === "visible" ? entryMs : null,
        };

        tracker.currentVisit = visit;
        await trackPageVisit({
          page_visit_id: visit.pageVisitId,
          session_id: session.sessionId,
          employee_id: emp.employeeId,
          employee_name: emp.employeeName,
          application_name: session.applicationName,
          page_name: visit.pageName,
          page_url: visit.pageUrl,
          entry_timestamp: visit.entryTimestamp,
        });
        logDebug("page-entry recorded", visit.pageName, visit.pageUrl);
      })
      .catch((error) => {
        logDebug("page tracking request failed", error?.message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, employee?.employeeId]);
}

export async function performLogout() {
  const session = getSession();
  if (!session?.sessionId) return;

  try {
    await tracker.transitionPromise.catch(() => {});
    await closeCurrentVisit();
    await trackLogout({
      session_id: session.sessionId,
      employee_id: session.employeeId,
      employee_name: session.employeeName,
      logout_timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logDebug("logout tracking request failed", error?.message);
  } finally {
    clearSession();
  }

  stopHeartbeat();
  tracker.listenersAttached = false;
  tracker.loginPromise = null;
  tracker.loginSessionId = null;
  tracker.latestUrl = null;
  try {
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", onPageHide);
  } catch (e) { /* noop */ }
}

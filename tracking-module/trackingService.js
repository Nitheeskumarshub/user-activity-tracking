import axios from "axios";
import { getTrackingConfig } from "./trackingConfig";

const client = axios.create({ timeout: 15000 });

client.interceptors.request.use((cfg) => {
  const { apiKey } = getTrackingConfig();
  if (apiKey) cfg.headers["X-Tracking-Key"] = apiKey;
  return cfg;
});

function urlOf(path) {
  const base = getTrackingConfig().apiUrl.replace(/\/$/, "");
  return `${base}${path}`;
}

async function post(path, body) {
  try {
    const res = await client.post(urlOf(path), body);
    return res.data;
  } catch (err) {
    if (getTrackingConfig().debug) {
      // eslint-disable-next-line no-console
      console.warn("[activity-tracker] request failed", path, err?.message);
    }
    throw err;
  }
}

export const trackLogin = (payload) => post("/login", payload);
export const trackLogout = (payload) => post("/logout", payload);
export const trackPageVisit = (payload) => post("/page-entry", payload);
export const trackPageExit = (payload) => post("/page-exit", payload);
export const trackHeartbeat = (payload) => post("/heartbeat", payload);

export function sendBeacon(path, payload) {
  const { apiKey } = getTrackingConfig();
  const base = urlOf(path);
  const finalUrl = apiKey
    ? `${base}${base.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(apiKey)}`
    : base;

  try {
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const ok = navigator.sendBeacon(finalUrl, blob);
      if (ok) return true;
    }
  } catch (e) { /* fall through */ }

  try {
    fetch(finalUrl, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    }).catch(() => {});
  } catch (e) { /* ignore */ }
  return false;
}

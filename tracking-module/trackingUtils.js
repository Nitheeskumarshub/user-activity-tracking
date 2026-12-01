import { getTrackingConfig } from "./trackingConfig";

export function nowIso() {
  return new Date().toISOString();
}

export function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 12);
}

export function resolvePageName(pathname, search = "") {
  const cfg = getTrackingConfig();
  if (typeof cfg.pageNameResolver === "function") {
    try {
      const r = cfg.pageNameResolver(pathname, search);
      if (r) return r;
    } catch (e) { /* ignore */ }
  }
  if (!pathname || pathname === "/") return "Home";
  return pathname
    .replace(/^\//, "")
    .split("/")
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" / ");
}

export function logDebug(...args) {
  if (getTrackingConfig().debug) {
    // eslint-disable-next-line no-console
    console.info("[activity-tracker]", ...args);
  }
}

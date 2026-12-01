const defaults = {
  apiUrl: "http://localhost:8000/api/tracking",
  apiKey: "",
  heartbeatIntervalMs: 30000,
  sessionTimeoutMs: 120000,
  enablePageTracking: true,
  enableHeartbeat: true,
  enableVisibilityTracking: true,
  applicationName: "Company App",
  debug: false,
  pageNameResolver: null,
};

export const trackingConfig = { ...defaults };

export function configureTracking(overrides = {}) {
  Object.assign(trackingConfig, overrides);
  return trackingConfig;
}

export function getTrackingConfig() {
  return trackingConfig;
}

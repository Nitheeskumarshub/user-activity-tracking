import { useEffect } from "react";
import { configureTracking, getTrackingConfig } from "./trackingConfig";
import { initSession } from "./sessionManager";
import { useActivityTracking } from "./useActivityTracking";

export function ActivityTracker({ employee, applicationName, apiUrl, config = {} }) {
  configureTracking({
    ...(apiUrl ? { apiUrl } : {}),
    ...(applicationName ? { applicationName } : {}),
    ...config,
  });

  useEffect(() => {
    if (employee?.employeeId) {
      initSession({ employee, applicationName: getTrackingConfig().applicationName });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.employeeId, applicationName]);

  useActivityTracking(employee);
  return null;
}

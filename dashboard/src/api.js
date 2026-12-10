
import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const API_KEY = import.meta.env.VITE_TRACKING_KEY || "";

const client = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: {
    ...(API_KEY ? { "X-Tracking-Key": API_KEY } : {}),
  },
});

// Always attach the currently signed-in administrator's token.
// Do not reuse a token captured when this module was first loaded.
client.interceptors.request.use((config) => {
  const activeToken = typeof window !== "undefined"
    ? window.sessionStorage.getItem("admin_token")
    : "";

  config.headers = config.headers || {};
  if (activeToken) {
    config.headers.Authorization = `Bearer ${activeToken}`;
  } else {
    delete config.headers.Authorization;
  }
  return config;
});

export function setAdminToken(token) {
  if (typeof window !== "undefined") {
    if (token) window.sessionStorage.setItem("admin_token", token);
    else window.sessionStorage.removeItem("admin_token");
  }
  if (token) client.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete client.defaults.headers.common.Authorization;
}

export const adminApi = {
  login: (credentials) => client.post("/api/admin/login", credentials).then((r) => r.data),
  users: () => client.get("/api/admin/users").then((r) => r.data),
  me: () => client.get("/api/admin/me").then((r) => r.data),
  updateProfilePicture: (profile_image) => client.put("/api/admin/me/profile-picture", { profile_image }).then((r) => r.data),
  createUser: (payload) => client.post("/api/admin/users", payload).then((r) => r.data),
  updateUser: (id, payload) => client.put(`/api/admin/users/${id}`, payload).then((r) => r.data),
  updateUserStatus: (id, is_active) => client.patch(`/api/admin/users/${id}/status`, { is_active }).then((r) => r.data),
  changePassword: (payload) => client.put("/api/admin/me/password", payload).then((r) => r.data),
  systemStatus: () => client.get("/api/admin/system-status").then((r) => r.data),
};

export const api = {
  summary: (params) => client.get("/api/dashboard/summary", { params }).then((r) => r.data),
  applications: () => client.get("/api/dashboard/applications").then((r) => r.data),
  managementEmployees: () => client.get("/api/management/employees").then((r) => r.data),
  managementAttendance: (params) => client.get("/api/management/attendance", { params }).then((r) => r.data),
  async exportAttendance(params) {
    const r = await client.get("/api/management/attendance/export", { params, responseType: "blob" });
    const u = URL.createObjectURL(new Blob([r.data]));
    const a = document.createElement("a");
    a.href = u;
    a.download = `attendance_${params.date || "report"}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(u);
  },
  managementAnalytics: (params) => client.get("/api/management/analytics", { params }).then((r) => r.data),
  managementPageAnalytics: (params) => client.get("/api/management/analytics/pages", { params }).then((r) => r.data),
  managementNotifications: () => client.get("/api/management/notifications").then((r) => r.data),
  sessions: (params) => client.get("/api/sessions", { params }).then((r) => r.data),
  activities: (params) => client.get("/api/activities", { params }).then((r) => r.data),
  sessionDetail: (id) => client.get(`/api/sessions/${id}`).then((r) => r.data),
  employeeReport: (id) => client.get(`/api/reports/employee/${id}`).then((r) => r.data),
  async exportSessionPageActivities(sessionId) {
    const response = await client.get(
      `/api/reports/session/${encodeURIComponent(sessionId)}/page-activities/export`,
      { responseType: "blob" }
    );
    const blob = new Blob([response.data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `page_activities_${sessionId}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },
  async exportExcel(params) {
    const res = await client.get("/api/reports/export", { params, responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "employee_activity_report.xlsx");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "-";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}h ${m}m ${s}s`;
}

export function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleString();
}

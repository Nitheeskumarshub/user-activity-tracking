import { formatDuration } from "../api";

export default function SummaryCards({ summary }) {
  const s = summary || {};
  const cards = [
    { label: "Total Employees", value: s.total_employees ?? "-" },
    { label: "Active Employees", value: s.active_employees ?? "-" },
    { label: "Total Sessions", value: s.total_sessions ?? "-" },
    { label: "Total Working Duration", value: formatDuration(s.total_working_duration_seconds) },
    { label: "Total Page Visits", value: s.total_page_visits ?? "-" },
    { label: "Sessions (24h)", value: s.sessions_last_24h ?? "-" },
  ];
  return (
    <div className="cards">
      {cards.map((c) => (
        <div className="card" key={c.label}>
          <div className="label">{c.label}</div>
          <div className="value">{c.value}</div>
        </div>
      ))}
    </div>
  );
}

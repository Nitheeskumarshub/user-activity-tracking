import { formatDuration } from "../api";

export default function SummaryCards({ summary, totalProjects = 0, hideTotalProjects = false }) {
  const s = summary || {};
  const cards = [
    ...(!hideTotalProjects ? [{ label: "Total Projects", value: totalProjects }] : []),
    { label: "Total Users", value: s.total_employees ?? "-" },
    { label: "Active Users", value: s.active_employees ?? "-" },
    { label: "Total Working Duration", value: formatDuration(s.total_working_duration_seconds) },
    { label: "Total Page Visits", value: s.total_page_visits ?? "-" },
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

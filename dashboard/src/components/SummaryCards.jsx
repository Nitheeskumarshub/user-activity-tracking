import { formatDuration } from "../api";

export default function SummaryCards({
  summary,
  totalProjects = 0,
  hideTotalProjects = false,
  onCardClick,
  activeCard = "",
}) {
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
      {cards.map((c) => {
        const interactive = ["Total Projects", "Total Users", "Active Users"].includes(c.label) && Boolean(onCardClick);
        return (
          <button
            type="button"
            className={`card summary-card${interactive ? " summary-card-interactive" : ""}${activeCard === c.label ? " summary-card-selected" : ""}`}
            key={c.label}
            onClick={interactive ? () => onCardClick(c.label) : undefined}
            disabled={!interactive}
            aria-label={interactive ? `${c.label}: ${c.value}. Open details` : c.label}
            title={interactive ? `Open ${c.label.toLowerCase()} details` : undefined}
          >
            <span className="label">{c.label}</span>
            <span className="value">{c.value}</span>
          </button>
        );
      })}
    </div>
  );
}

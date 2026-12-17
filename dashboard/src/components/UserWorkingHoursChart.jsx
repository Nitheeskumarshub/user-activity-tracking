import { useEffect, useMemo, useRef, useState } from "react";

function formatHours(seconds) {
  const hours = Math.max(0, Number(seconds || 0) / 3600);
  return `${hours.toFixed(hours > 0 && hours < 0.1 ? 3 : 2)} h`;
}

function formatAxisHours(hours, fineScale = false) {
  if (hours === 0) return "0";
  if (fineScale) return `${hours.toFixed(3)} h`;
  if (hours % 1 === 0) return `${hours} hr${hours === 1 ? "" : "s"}`;
  const wholeHours = Math.floor(hours);
  if (wholeHours === 0) return "30 mins";
  return `${wholeHours} hr${wholeHours === 1 ? "" : "s"} 30 mins`;
}

function getAxisScale(maxValue) {
  // Short sessions/page visits need a finer scale so their bars remain visible.
  if (maxValue > 0 && maxValue < 0.5) {
    const axisMax = Math.max(0.01, Math.ceil(maxValue * 1.25 * 1000) / 1000);
    const step = axisMax / 4;
    return { axisMax, ticks: Array.from({ length: 5 }, (_, i) => i * step), fineScale: true };
  }
  const axisMax = Math.max(0.5, Math.ceil(Math.max(0, maxValue) * 2) / 2);
  const tickCount = Math.round(axisMax / 0.5);
  return { axisMax, ticks: Array.from({ length: tickCount + 1 }, (_, i) => i * 0.5), fineScale: false };
}

function wrapLabel(value, maxChars = 18) {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["Unknown"];
}

export default function UserWorkingHoursChart({
  data = [],
  title = "Project Working Hours",
  category = "project",
  onBarClick,
  onBack,
}) {
  const chartViewportRef = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    const element = chartViewportRef.current;
    if (!element) return undefined;

    const updateWidth = () => {
      const measuredWidth = Math.floor(element.getBoundingClientRect().width);
      if (measuredWidth > 0) setViewportWidth(measuredWidth);
    };

    updateWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => [...data]
    .map((item) => ({
      ...item,
      hours: Math.max(0, Number(item.seconds || 0) / 3600),
      label: category === "user"
        ? (item.employee_name || item.employee_id || "User")
        : category === "page"
          ? (item.page_name || "Page")
          : (item.application_name || "Project"),
    }))
    .sort((a, b) => b.hours - a.hours), [data, category]);

  // Size the plot so exactly seven categories fit in the visible viewport.
  // Additional categories extend the SVG and are reached with horizontal scrolling.
  const left = 104;
  const right = 34;
  const minimumSlotWidth = 120;
  const visiblePlotWidth = Math.max(
    minimumSlotWidth * 7,
    (viewportWidth || 0) - left - right
  );
  const slotWidth = visiblePlotWidth / 7;
  const width = Math.max(960, left + right + rows.length * slotWidth);
  const top = 34;
  const bottom = 125;
  const maxHours = Math.max(0, ...rows.map((item) => item.hours));
  const scale = getAxisScale(maxHours);
  const plotHeight = Math.max(230, scale.ticks.length * 27);
  const height = top + plotHeight + bottom;
  const plotWidth = width - left - right;
  const slot = rows.length ? plotWidth / rows.length : plotWidth;
  const barWidth = Math.min(58, slot * 0.52);

  return (
    <section className="panel working-hours-panel">
      <div className="section-heading working-hours-heading">
        <div className="working-hours-title">
          {onBack && (
            <button
              type="button"
              className="chart-back-button"
              onClick={onBack}
              aria-label="Go back"
              title="Go back"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          <h2>{title}</h2>
        </div>
        <span className="chart-legend"><i /> Working hours</span>
      </div>
      {!rows.length ? (
        <div className="chart-empty">No working-time data is available for the selected filters.</div>
      ) : (
        <>
          <div className="working-hours-chart-wrap" ref={chartViewportRef}>
            <svg className="working-hours-chart" style={{ width: `${width}px` }} viewBox={`0 0 ${width} ${height}`} role="img"
              aria-label={category === "user" ? "Working hours by user" : category === "page" ? "Working hours by page" : "Working hours by project"}>
              {scale.ticks.map((tick, index) => {
                const y = top + plotHeight - (tick / scale.axisMax) * plotHeight;
                return <g key={index}>
                  <line x1={left} y1={y} x2={width - right} y2={y} className="chart-grid-line" />
                  <text x={left - 14} y={y + 5} textAnchor="end" className="chart-axis-label">{formatAxisHours(tick, scale.fineScale)}</text>
                </g>;
              })}
              <text x="22" y={top + plotHeight / 2} transform={`rotate(-90 22 ${top + plotHeight / 2})`}
                className="chart-axis-title" textAnchor="middle">Time (hours)</text>
              {rows.map((item, index) => {
                const barHeight = item.hours / scale.axisMax * plotHeight;
                const x = left + slot * index + (slot - barWidth) / 2;
                const y = top + plotHeight - barHeight;
                const labelLines = wrapLabel(item.label, rows.length > 6 ? 13 : 18).slice(0, 3);
                const activate = () => onBarClick?.(item);
                return <g key={`${item.employee_id || ""}-${item.application_name || ""}-${index}`}>
                  <rect x={x} y={y} width={barWidth} height={Math.max(item.hours > 0 ? 3 : 0, barHeight)}
                    rx="5" className={`working-hours-bar ${onBarClick ? "working-hours-bar-clickable" : ""}`}
                    role={onBarClick ? "button" : undefined} tabIndex={onBarClick ? 0 : undefined}
                    aria-label={category === "user" ? `View page working hours for ${item.label}, ${formatHours(item.seconds)}` : `${item.label}, ${formatHours(item.seconds)}`}
                    onClick={activate}
                    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activate(); } }}>
                    <title>{category === "user" ? `${item.label}: ${formatHours(item.seconds)} — select to view page working hours` : `${item.label}: ${formatHours(item.seconds)}`}</title>
                  </rect>
                  <text x={x + barWidth / 2} y={Math.max(top + 16, y - 11)} textAnchor="middle" className="chart-value-label">
                    {formatHours(item.seconds)}
                  </text>
                  <text x={x + barWidth / 2} y={top + plotHeight + 26} textAnchor="middle" className="chart-user-label">
                    {labelLines.map((line, lineIndex) => <tspan key={lineIndex} x={x + barWidth / 2} dy={lineIndex === 0 ? 0 : 17}>{line}</tspan>)}
                  </text>
                </g>;
              })}
              {/* Both axes are explicitly drawn so the Y-axis is visible. */}
              <line x1={left} y1={top} x2={left} y2={top + plotHeight} className="chart-axis-line" />
              <line x1={left} y1={top + plotHeight} x2={width - right} y2={top + plotHeight} className="chart-axis-line" />
            </svg>
          </div>
        </>
      )}
    </section>
  );
}

"use client";

import React, { useMemo, useState } from "react";

// ─── Shared Chart Types ───────────────────────────────────────────────────────

export interface GrowthTimelinePoint {
  key: string;
  label: string;
  creatives: number;
  clients: number;
  jobs: number;
  applications: number;
  blog_posts: number;
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export interface BarChartItem {
  label: string;
  shortLabel?: string;
  value: number;
  color: string;
  sublabel?: string;
}

export interface GroupedBarItem {
  label: string;
  values: Array<{ series: string; value: number; color: string }>;
}

export interface HorizontalComparisonItem {
  label: string;
  primaryValue: number;
  secondaryValue: number;
  primaryLabel: string;
  secondaryLabel: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeNiceTicks(maxValue: number, tickCount = 4): {
  ticks: number[];
  niceMax: number;
} {
  if (maxValue <= 0) {
    return { ticks: [0, 1, 2, 3, 4], niceMax: 4 };
  }
  const rawStep = maxValue / tickCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  let stepMultiplier = 1;
  if (residual > 5) stepMultiplier = 10;
  else if (residual > 2) stepMultiplier = 5;
  else if (residual > 1) stepMultiplier = 2;

  const step = Math.max(1, Math.ceil(stepMultiplier * magnitude));
  const niceMax = step * tickCount;
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    ticks.push(i * step);
  }
  return { ticks, niceMax };
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

// ─── 1. GrowthAreaChart ───────────────────────────────────────────────────────

type SeriesKey = "creatives" | "clients" | "jobs" | "applications" | "blog_posts";

const GROWTH_SERIES: Array<{
  key: SeriesKey;
  label: string;
  color: string;
}> = [
  { key: "creatives", label: "Creatives", color: "#7952F5" },
  { key: "clients", label: "Clients", color: "#10B981" },
  { key: "jobs", label: "Jobs", color: "#F59E0B" },
  { key: "applications", label: "Applications", color: "#9B55FF" },
  { key: "blog_posts", label: "The Blog", color: "#EC4899" },
];

export function GrowthAreaChart({
  daily30,
  monthly6,
}: {
  daily30: GrowthTimelinePoint[];
  monthly6: GrowthTimelinePoint[];
}) {
  const [range, setRange] = useState<"7D" | "30D" | "6M">("30D");
  const [enabled, setEnabled] = useState<Record<SeriesKey, boolean>>({
    creatives: true,
    clients: true,
    jobs: true,
    applications: true,
    blog_posts: true,
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const data = useMemo(() => {
    if (range === "7D") return daily30.slice(-7);
    if (range === "30D") return daily30;
    return monthly6;
  }, [range, daily30, monthly6]);

  const seriesTotals = useMemo(() => {
    const totals: Record<SeriesKey, number> = {
      creatives: 0,
      clients: 0,
      jobs: 0,
      applications: 0,
      blog_posts: 0,
    };
    for (const pt of data) {
      totals.creatives += pt.creatives || 0;
      totals.clients += pt.clients || 0;
      totals.jobs += pt.jobs || 0;
      totals.applications += pt.applications || 0;
      totals.blog_posts += pt.blog_posts || 0;
    }
    return totals;
  }, [data]);

  const activeSeries = GROWTH_SERIES.filter((s) => enabled[s.key]);

  const toggleSeries = (key: SeriesKey) => {
    setEnabled((prev) => {
      const enabledCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && enabledCount === 1) return prev; // Keep at least 1 active
      return { ...prev, [key]: !prev[key] };
    });
  };

  // Layout geometry
  const W = 720;
  const H = 260;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = useMemo(() => {
    let m = 0;
    for (const pt of data) {
      for (const s of activeSeries) {
        const v = pt[s.key] || 0;
        if (v > m) m = v;
      }
    }
    return m;
  }, [data, activeSeries]);

  const { ticks, niceMax } = computeNiceTicks(maxVal, 4);

  const getX = (idx: number) => {
    if (data.length <= 1) return padL + plotW / 2;
    return padL + (idx / (data.length - 1)) * plotW;
  };
  const getY = (val: number) => padT + plotH - (val / niceMax) * plotH;

  const xLabelStride = useMemo(() => {
    if (data.length <= 8) return 1;
    if (data.length <= 15) return 2;
    return 5;
  }, [data.length]);

  const activePoint =
    hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : null;
  const totalInRange = activeSeries.reduce(
    (sum, s) => sum + seriesTotals[s.key],
    0
  );

  return (
    <div className="space-y-4">
      {/* Controls Row: Timeframe Switcher & Interactive Series Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {GROWTH_SERIES.map((s) => {
            const isOn = enabled[s.key];
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  isOn
                    ? "bg-white/90 text-[#171526] border-[#EAE1FF] shadow-sm"
                    : "bg-[#F4F0FF]/50 text-[#77738D] border-transparent opacity-60 hover:opacity-90"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: isOn ? s.color : "#C8C1DC" }}
                />
                <span>{s.label}</span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#F4F0FF]"
                  style={{ color: isOn ? s.color : "#77738D" }}
                >
                  {seriesTotals[s.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] self-start lg:self-auto">
          {(["7D", "30D", "6M"] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => {
                setRange(tf);
                setHoverIdx(null);
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                range === tf
                  ? "bg-[#7952F5] text-white shadow-sm"
                  : "text-[#77738D] hover:text-[#171526]"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive SVG Area Chart */}
      {data.length === 0 ? (
        <div className="h-[220px] rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex items-center justify-center text-xs text-[#77738D]">
          No time-series activity recorded yet.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto max-h-[300px] overflow-visible select-none"
            role="img"
            aria-label="Platform growth and marketplace activity over time"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              {GROWTH_SERIES.map((s) => (
                <linearGradient
                  key={s.key}
                  id={`ze-grad-${s.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>

            {/* Horizontal Gridlines & Y Ticks */}
            {ticks.map((t) => {
              const y = getY(t);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    stroke="#EAE1FF"
                    strokeDasharray={t === 0 ? undefined : "4 4"}
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#77738D] text-[10px] font-semibold"
                  >
                    {t}
                  </text>
                </g>
              );
            })}

            {/* Area Fills & Lines */}
            {activeSeries.map((s) => {
              const pts = data.map((pt, i) => ({
                x: getX(i),
                y: getY(pt[s.key] || 0),
              }));
              const linePath = buildSmoothPath(pts);
              const firstX = pts[0].x;
              const lastX = pts[pts.length - 1].x;
              const baseY = padT + plotH;
              const areaPath = `${linePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;

              return (
                <g key={s.key}>
                  <path d={areaPath} fill={`url(#ze-grad-${s.key})`} />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}

            {/* Active Hover Vertical Guide & Points */}
            {hoverIdx !== null && data[hoverIdx] && (
              <g pointerEvents="none">
                <line
                  x1={getX(hoverIdx)}
                  x2={getX(hoverIdx)}
                  y1={padT}
                  y2={padT + plotH}
                  stroke="#7952F5"
                  strokeOpacity={0.35}
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                />
                {activeSeries.map((s) => (
                  <circle
                    key={s.key}
                    cx={getX(hoverIdx)}
                    cy={getY(data[hoverIdx][s.key] || 0)}
                    r={4.5}
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth={2.5}
                  />
                ))}
              </g>
            )}

            {/* X-Axis Labels */}
            {data.map((pt, i) => {
              const showLabel =
                i === 0 ||
                i === data.length - 1 ||
                i % xLabelStride === 0;
              if (!showLabel) return null;
              return (
                <text
                  key={pt.key}
                  x={getX(i)}
                  y={H - 10}
                  textAnchor={
                    i === 0
                      ? "start"
                      : i === data.length - 1
                      ? "end"
                      : "middle"
                  }
                  className="fill-[#77738D] text-[10px] font-semibold"
                >
                  {range === "6M" ? pt.label.split(" ")[0] : pt.label}
                </text>
              );
            })}

            {/* Invisible Hover Hit Targets */}
            {data.map((pt, i) => {
              const step = data.length > 1 ? plotW / (data.length - 1) : plotW;
              const x = getX(i) - step / 2;
              return (
                <rect
                  key={`hit-${pt.key}`}
                  x={Math.max(padL, x)}
                  y={padT}
                  width={Math.max(12, step)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => setHoverIdx(i)}
                />
              );
            })}
          </svg>

          {/* Interactive Readout Bar / Floating Tooltip */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] text-xs">
            {activePoint ? (
              <>
                <span className="font-extrabold text-[#171526]">
                  {activePoint.label}
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {activeSeries.map((s) => (
                    <span
                      key={s.key}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#171526]"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="text-[#77738D]">{s.label}:</span>
                      <span className="font-extrabold">
                        {activePoint[s.key] || 0}
                      </span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <>
                <span className="text-[#77738D] font-medium">
                  Hover or tap any point on the graph to inspect exact daily or
                  monthly totals.
                </span>
                <span className="font-extrabold text-[#7952F5]">
                  {totalInRange} total events ({range})
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 2. DonutBreakdownChart ───────────────────────────────────────────────────

export function DonutBreakdownChart({
  slices,
  centerLabel,
  centerValue,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue?: string | number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const total = useMemo(
    () => slices.reduce((sum, s) => sum + Math.max(0, s.value), 0),
    [slices]
  );

  const size = 176;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let cumulative = 0;
    return slices.map((s, idx) => {
      const safeVal = Math.max(0, s.value);
      const fraction = total > 0 ? safeVal / total : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...s,
        idx,
        pct: total > 0 ? Math.round(fraction * 100) : 0,
        dashLength,
        dashOffset,
      };
    });
  }, [slices, total, circumference]);

  const activeSlice =
    activeIdx !== null && segments[activeIdx] ? segments[activeIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={centerLabel}
          onMouseLeave={() => setActiveIdx(null)}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EAE1FF"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value <= 0) return null;
              const isHighlighted = activeIdx === seg.idx;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHighlighted ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${seg.dashLength} ${circumference}`}
                  strokeDashoffset={seg.dashOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-200 cursor-pointer"
                  opacity={
                    activeIdx === null || isHighlighted ? 1 : 0.45
                  }
                  onMouseEnter={() => setActiveIdx(seg.idx)}
                  onClick={() =>
                    setActiveIdx((prev) => (prev === seg.idx ? null : seg.idx))
                  }
                />
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-2xl font-extrabold text-[#171526] leading-tight">
            {activeSlice
              ? activeSlice.value
              : centerValue !== undefined
              ? centerValue
              : total}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#77738D] mt-0.5 line-clamp-2">
            {activeSlice ? `${activeSlice.label} (${activeSlice.pct}%)` : centerLabel}
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          const isHighlighted = activeIdx === seg.idx;
          return (
            <button
              key={seg.label}
              type="button"
              onMouseEnter={() => setActiveIdx(seg.idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() =>
                setActiveIdx((prev) => (prev === seg.idx ? null : seg.idx))
              }
              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs transition-all text-left ${
                isHighlighted
                  ? "bg-white border-[#7952F5]/40 shadow-sm"
                  : "bg-[#FCFAFF]/70 border-[#EAE1FF]/70 hover:bg-white"
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-semibold text-[#171526] truncate">
                  {seg.label}
                </span>
              </span>
              <span className="shrink-0 font-extrabold text-[#171526]">
                {seg.value}{" "}
                <span className="font-semibold text-[#77738D]">
                  ({seg.pct}%)
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── 3. VerticalBarChart ──────────────────────────────────────────────────────

export function VerticalBarChart({
  items,
  height = 240,
  emptyMessage = "No data available yet.",
}: {
  items: BarChartItem[];
  height?: number;
  emptyMessage?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(0, item.value), 0),
    [items]
  );
  const maxVal = useMemo(
    () => items.reduce((m, item) => Math.max(m, item.value), 0),
    [items]
  );

  if (items.length === 0) {
    return (
      <div className="h-[200px] rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex items-center justify-center text-xs text-[#77738D]">
        {emptyMessage}
      </div>
    );
  }

  const W = 540;
  const H = height;
  const padL = 34;
  const padR = 14;
  const padT = 24;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const { ticks, niceMax } = computeNiceTicks(maxVal, 4);

  const slotW = plotW / items.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.56));
  const activeItem =
    activeIdx !== null && items[activeIdx] ? items[activeIdx] : null;

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto max-h-[280px] select-none"
        role="img"
        aria-label="Vertical bar chart breakdown"
        onMouseLeave={() => setActiveIdx(null)}
      >
        {ticks.map((t) => {
          const y = padT + plotH - (t / niceMax) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="#EAE1FF"
                strokeDasharray={t === 0 ? undefined : "4 4"}
              />
              <text
                x={padL - 7}
                y={y + 4}
                textAnchor="end"
                className="fill-[#77738D] text-[10px] font-semibold"
              >
                {t}
              </text>
            </g>
          );
        })}

        {items.map((item, idx) => {
          const safeVal = Math.max(0, item.value);
          const barH = safeVal > 0 ? Math.max(4, (safeVal / niceMax) * plotH) : 2;
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const y = padT + plotH - barH;
          const isHighlighted = activeIdx === idx;
          const r = Math.min(8, barW / 3, barH / 2);

          return (
            <g
              key={item.label}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() =>
                setActiveIdx((prev) => (prev === idx ? null : idx))
              }
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={r}
                ry={r}
                fill={safeVal > 0 ? item.color : "#EAE1FF"}
                opacity={activeIdx === null || isHighlighted ? 1 : 0.45}
                className="transition-all duration-200"
              />
              <text
                x={x + barW / 2}
                y={y - 6}
                textAnchor="middle"
                className="fill-[#171526] text-[10px] font-extrabold"
              >
                {safeVal}
              </text>
              <text
                x={x + barW / 2}
                y={H - 18}
                textAnchor="middle"
                className="fill-[#77738D] text-[9.5px] font-semibold"
              >
                {item.shortLabel || item.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="px-3.5 py-2.5 rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex items-center justify-between gap-3 text-xs">
        {activeItem ? (
          <>
            <span className="inline-flex items-center gap-2 font-extrabold text-[#171526]">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: activeItem.color }}
              />
              {activeItem.label}
            </span>
            <span className="font-bold text-[#7952F5]">
              {activeItem.value} (
              {total > 0 ? Math.round((activeItem.value / total) * 100) : 0}%)
              {activeItem.sublabel ? ` • ${activeItem.sublabel}` : ""}
            </span>
          </>
        ) : (
          <>
            <span className="text-[#77738D]">
              Hover a bar to inspect stage share
            </span>
            <span className="font-extrabold text-[#171526]">
              {total} total
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ─── 4. GroupedBarChart ───────────────────────────────────────────────────────

export function GroupedBarChart({
  groups,
  seriesLegend,
}: {
  groups: GroupedBarItem[];
  seriesLegend: Array<{ name: string; color: string }>;
}) {
  const [activeGroupIdx, setActiveGroupIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    let m = 0;
    for (const g of groups) {
      for (const v of g.values) {
        if (v.value > m) m = v.value;
      }
    }
    return m;
  }, [groups]);

  const W = 520;
  const H = 225;
  const padL = 34;
  const padR = 14;
  const padT = 24;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const { ticks, niceMax } = computeNiceTicks(maxVal, 4);

  const groupSlotW = groups.length > 0 ? plotW / groups.length : plotW;
  const barCount = Math.max(1, seriesLegend.length);
  const barGap = 8;
  const barW = Math.min(34, Math.max(14, (groupSlotW * 0.62 - barGap * (barCount - 1)) / barCount));
  const totalGroupBarsW = barW * barCount + barGap * (barCount - 1);

  const activeGroup =
    activeGroupIdx !== null && groups[activeGroupIdx]
      ? groups[activeGroupIdx]
      : null;

  return (
    <div className="space-y-3">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {seriesLegend.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2 font-bold text-[#171526]">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: s.color }}
            />
            {s.name}
          </span>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto max-h-[250px] select-none"
        role="img"
        aria-label="Grouped vetting pipelines comparison chart"
        onMouseLeave={() => setActiveGroupIdx(null)}
      >
        {ticks.map((t) => {
          const y = padT + plotH - (t / niceMax) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="#EAE1FF"
                strokeDasharray={t === 0 ? undefined : "4 4"}
              />
              <text
                x={padL - 7}
                y={y + 4}
                textAnchor="end"
                className="fill-[#77738D] text-[10px] font-semibold"
              >
                {t}
              </text>
            </g>
          );
        })}

        {groups.map((group, gIdx) => {
          const startX = padL + gIdx * groupSlotW + (groupSlotW - totalGroupBarsW) / 2;
          const isHighlighted = activeGroupIdx === gIdx;

          return (
            <g
              key={group.label}
              className="cursor-pointer"
              onMouseEnter={() => setActiveGroupIdx(gIdx)}
              onClick={() =>
                setActiveGroupIdx((prev) => (prev === gIdx ? null : gIdx))
              }
            >
              {isHighlighted && (
                <rect
                  x={padL + gIdx * groupSlotW + 8}
                  y={padT - 6}
                  width={groupSlotW - 16}
                  height={plotH + 8}
                  rx={12}
                  fill="#F4F0FF"
                  opacity={0.7}
                />
              )}
              {group.values.map((v, vIdx) => {
                const safeVal = Math.max(0, v.value);
                const barH = safeVal > 0 ? Math.max(4, (safeVal / niceMax) * plotH) : 2;
                const x = startX + vIdx * (barW + barGap);
                const y = padT + plotH - barH;
                const r = Math.min(7, barW / 3, barH / 2);

                return (
                  <g key={v.series}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={r}
                      ry={r}
                      fill={safeVal > 0 ? v.color : "#EAE1FF"}
                      className="transition-all duration-200"
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      className="fill-[#171526] text-[10px] font-extrabold"
                    >
                      {safeVal}
                    </text>
                  </g>
                );
              })}
              <text
                x={padL + gIdx * groupSlotW + groupSlotW / 2}
                y={H - 12}
                textAnchor="middle"
                className="fill-[#171526] text-[10.5px] font-bold"
              >
                {group.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="px-3.5 py-2.5 rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex flex-wrap items-center justify-between gap-2 text-xs">
        {activeGroup ? (
          <>
            <span className="font-extrabold text-[#171526]">
              {activeGroup.label}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {activeGroup.values.map((v) => (
                <span key={v.series} className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: v.color }}
                  />
                  <span className="text-[#77738D]">{v.series}:</span>
                  <span className="font-extrabold text-[#171526]">{v.value}</span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <span className="text-[#77738D]">
            Side-by-side comparison of Creative & Client vetting decisions
          </span>
        )}
      </div>
    </div>
  );
}

// ─── 5. HorizontalComparisonChart ─────────────────────────────────────────────

export function HorizontalComparisonChart({
  items,
  primaryColor = "#7952F5",
  secondaryColor = "#10B981",
  emptyMessage = "No comparison records available yet.",
}: {
  items: HorizontalComparisonItem[];
  primaryColor?: string;
  secondaryColor?: string;
  emptyMessage?: string;
}) {
  const maxVal = useMemo(() => {
    let m = 0;
    for (const item of items) {
      m = Math.max(m, item.primaryValue || 0, item.secondaryValue || 0);
    }
    return Math.max(1, m);
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="h-[180px] rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex items-center justify-center text-xs text-[#77738D] text-center px-4">
        {emptyMessage}
      </div>
    );
  }

  const pLabel = items[0].primaryLabel;
  const sLabel = items[0].secondaryLabel;

  return (
    <div className="space-y-3.5">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#171526]">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: primaryColor }}
          />
          {pLabel}
        </span>
        <span className="inline-flex items-center gap-1.5 font-bold text-[#171526]">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: secondaryColor }}
          />
          {sLabel}
        </span>
      </div>

      {/* Rows */}
      <div className="space-y-3">
        {items.map((item) => {
          const pPct = Math.round(((item.primaryValue || 0) / maxVal) * 100);
          const sPct = Math.round(((item.secondaryValue || 0) / maxVal) * 100);

          return (
            <div
              key={item.label}
              className="p-2.5 rounded-2xl bg-[#FCFAFF]/80 border border-[#EAE1FF]/70 hover:bg-white hover:border-[#7952F5]/30 transition-all space-y-1.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-bold text-[#171526] truncate">
                  {item.label}
                </span>
                <span className="shrink-0 font-semibold text-[#77738D]">
                  <span style={{ color: primaryColor }} className="font-extrabold">
                    {item.primaryValue}
                  </span>{" "}
                  /{" "}
                  <span style={{ color: secondaryColor }} className="font-extrabold">
                    {item.secondaryValue}
                  </span>
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-2 rounded-full bg-[#F4F0FF] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.primaryValue > 0 ? Math.max(3, pPct) : 0}%`,
                      backgroundColor: primaryColor,
                    }}
                  />
                </div>
                <div className="h-2 rounded-full bg-[#F4F0FF] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.secondaryValue > 0 ? Math.max(3, sPct) : 0}%`,
                      backgroundColor: secondaryColor,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

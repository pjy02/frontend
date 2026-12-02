import { cn } from "@workspace/ui/lib/utils";
import { useId, useMemo } from "react";

export type SparklineTone = "brand" | "success" | "warning" | "danger";

export interface SparklineProps {
  points: number[];
  width?: number;
  height?: number;
  tone?: SparklineTone;
  className?: string;
  label?: string;
}

const STROKE_COLORS: Record<SparklineTone, string> = {
  brand: "var(--admin-brand, #5e6ad2)",
  success: "var(--admin-status-success-fg, #16a34a)",
  warning: "var(--admin-status-warning-fg, #d97706)",
  danger: "var(--admin-status-danger-fg, #dc2626)",
};

/**
 * Lightweight gradient SVG sparkline for KPI cards and trend popovers.
 */
export function Sparkline({
  points,
  width = 88,
  height = 28,
  tone = "brand",
  className,
  label,
}: SparklineProps) {
  const gradId = useId();
  const color = STROKE_COLORS[tone];

  const { linePath, areaPath, lastX, lastY } = useMemo(() => {
    const safePoints = points.length >= 2 ? points : [0, 0];
    const min = Math.min(...safePoints);
    const max = Math.max(...safePoints);
    const span = max - min || 1;
    const padX = 2;
    const padY = 3;
    const innerW = Math.max(1, width - padX * 2);
    const innerH = Math.max(1, height - padY * 2);

    const coords = safePoints.map((val, idx) => {
      const x = padX + (idx / (safePoints.length - 1)) * innerW;
      const y = padY + (1 - (val - min) / span) * innerH;
      return { x, y };
    });

    const line = coords
      .map(
        (pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
      )
      .join(" ");
    const first = coords[0] ?? { x: padX, y: height - padY };
    const last = coords.at(-1) ?? { x: width - padX, y: height - padY };
    const area = `${line} L${last.x.toFixed(1)},${(height - 1).toFixed(1)} L${first.x.toFixed(1)},${(height - 1).toFixed(1)} Z`;

    return {
      linePath: line,
      areaPath: area,
      lastX: last.x,
      lastY: last.y,
    };
  }, [points, width, height]);

  return (
    <svg
      aria-label={label}
      className={cn("shrink-0 overflow-visible", className)}
      height={height}
      role={label ? "img" : undefined}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" x2="0%" y1="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.6}
      />
      <circle cx={lastX} cy={lastY} fill={color} r={2} />
    </svg>
  );
}

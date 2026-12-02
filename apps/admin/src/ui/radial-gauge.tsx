import { cn } from "@workspace/ui/lib/utils";
import { useId } from "react";

export type RadialGaugeTone = "brand" | "success" | "warning" | "danger";

export interface RadialGaugeProps {
  value: number;
  label: string;
  sublabel?: string;
  size?: number;
  strokeWidth?: number;
  tone?: RadialGaugeTone;
  className?: string;
}

const TONE_COLOR_MAP: Record<RadialGaugeTone, string> = {
  brand: "var(--admin-brand, #5e6ad2)",
  success: "var(--admin-status-success-fg, #16a34a)",
  warning: "var(--admin-status-warning-fg, #d97706)",
  danger: "var(--admin-status-danger-fg, #dc2626)",
};

function resolveTone(
  value: number,
  explicit?: RadialGaugeTone
): RadialGaugeTone {
  if (explicit) return explicit;
  if (value >= 85) return "danger";
  if (value >= 65) return "warning";
  return "brand";
}

/**
 * Compact SVG radial ring gauge for node resource telemetry (CPU / Memory / Disk).
 */
export function RadialGauge({
  value,
  label,
  sublabel,
  size = 68,
  strokeWidth = 5,
  tone,
  className,
}: RadialGaugeProps) {
  const gradId = useId();
  const clamped = Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : 0;
  const resolvedTone = resolveTone(clamped, tone);
  const strokeColor = TONE_COLOR_MAP[resolvedTone];
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className={cn("flex flex-col items-center gap-1.5", className)}>
      <div
        aria-label={`${label}: ${clamped.toFixed(0)}%`}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(clamped)}
        className="relative flex items-center justify-center"
        role="progressbar"
        style={{ width: size, height: size }}
      >
        <svg
          aria-hidden="true"
          className="-rotate-90 overflow-visible"
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          width={size}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" x2="100%" y1="0%" y2="100%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.95} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.68} />
            </linearGradient>
          </defs>
          <circle
            className="text-muted/60"
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={radius}
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={radius}
            stroke={`url(#${gradId})`}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            strokeWidth={strokeWidth}
            style={{
              transition:
                "stroke-dashoffset 480ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono font-semibold text-[13px] text-foreground tabular-nums leading-none">
            {clamped >= 10 || clamped === 0
              ? `${Math.round(clamped)}%`
              : `${clamped.toFixed(1)}%`}
          </span>
        </div>
      </div>
      <div className="text-center">
        <div className="font-medium text-[11px] text-foreground leading-tight">
          {label}
        </div>
        {sublabel ? (
          <div className="font-mono text-[10px] text-muted-foreground tabular-nums leading-tight">
            {sublabel}
          </div>
        ) : null}
      </div>
    </div>
  );
}

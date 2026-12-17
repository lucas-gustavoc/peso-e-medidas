import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { computeYDomain } from '../domain/analytics';
import {
  formatDateTime,
  formatDayMonth,
  formatMetricValue,
  formatMonthYear,
  formatNumber,
} from '../domain/formatters';
import type { CanonicalUnit, ChartPoint } from '../domain/models';
import { t } from '../i18n/ptBR';

const DAY_MS = 24 * 60 * 60 * 1000;

interface MetricChartProps {
  points: ChartPoint[];
  unit: CanonicalUnit;
  showTrend: boolean;
  height?: number;
}

/** Gráfico de linha de uma métrica com eixo de tempo real e tendência opcional. */
export function MetricChart({ points, unit, showTrend, height = 260 }: MetricChartProps) {
  const values = points.flatMap((p) => (showTrend ? [p.value, p.trend] : [p.value]));
  const yDomain = computeYDomain(values);

  const first = points[0]?.timestamp ?? Date.now();
  const last = points[points.length - 1]?.timestamp ?? Date.now();
  const xDomain: [number, number] = points.length > 1 && last > first ? [first, last] : [first - DAY_MS, first + DAY_MS];
  const spanDays = (xDomain[1] - xDomain[0]) / DAY_MS;
  const formatTick = (v: number) => (spanDays > 200 ? formatMonthYear(v) : formatDayMonth(v));
  const showDots = points.length <= 60;

  return (
    <div className="h-full w-full" style={{ height }} role="img" aria-label="Gráfico de evolução">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="timestamp"
            type="number"
            scale="time"
            domain={xDomain}
            tickFormatter={formatTick}
            tick={{ fontSize: 12, fill: 'var(--chart-axis)' }}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            domain={yDomain}
            tickFormatter={(v: number) => formatNumber(v, 0, 1)}
            tick={{ fontSize: 12, fill: 'var(--chart-axis)' }}
            tickLine={false}
            axisLine={false}
            width={44}
            tickCount={5}
            allowDecimals
          />
          <Tooltip
            cursor={{ stroke: 'var(--chart-axis)', strokeOpacity: 0.3 }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const point = payload[0].payload as ChartPoint;
              return (
                <div className="max-w-56 rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateTime(point.recordedAt)}</p>
                  <p className="num font-semibold">{formatMetricValue(point.value, unit)}</p>
                  {showTrend && (
                    <p className="num text-xs text-slate-500 dark:text-slate-400">
                      {t.common.trend}: {formatMetricValue(point.trend, unit)}
                    </p>
                  )}
                  {point.note && <p className="mt-1 text-xs text-slate-600 italic dark:text-slate-300">“{point.note}”</p>}
                </div>
              );
            }}
          />
          {showTrend && (
            <Line
              type="monotone"
              dataKey="trend"
              stroke="var(--chart-trend)"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          )}
          <Line
            type="linear"
            dataKey="value"
            stroke="var(--chart-line)"
            strokeWidth={2.5}
            dot={showDots ? { r: 3, fill: 'var(--chart-dot-fill)', stroke: 'var(--chart-line)', strokeWidth: 2 } : false}
            activeDot={{ r: 5, fill: 'var(--chart-line)', stroke: 'var(--chart-dot-fill)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

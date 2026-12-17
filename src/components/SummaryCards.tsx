import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { formatDateShort, formatDelta, formatMetricValue, formatSignedPercent } from '../domain/formatters';
import type { CanonicalUnit, MetricSummary } from '../domain/models';
import { t } from '../i18n/ptBR';
import { Card } from './ui';

/** Ícone direcional neutro (sem cores de julgamento). */
export function DeltaIcon({ delta, className = 'size-4' }: { delta: number | null; className?: string }) {
  if (delta === null || delta === 0) return <Minus className={className} aria-hidden="true" />;
  return delta > 0 ? (
    <TrendingUp className={className} aria-hidden="true" />
  ) : (
    <TrendingDown className={className} aria-hidden="true" />
  );
}

interface SummaryCardsProps {
  summary: MetricSummary;
  unit: CanonicalUnit;
}

/** Resumo numérico 100% neutro do período selecionado. */
export function SummaryCards({ summary, unit }: SummaryCardsProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.summary.latest}</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{formatMetricValue(summary.latest.value, unit)}</p>
          <p className="num mt-0.5 text-xs text-slate-500 dark:text-slate-400">{formatDateShort(summary.latest.recordedAt)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.summary.delta}</p>
          <p className="num mt-1 flex items-center gap-1.5 text-2xl font-semibold tracking-tight">
            <DeltaIcon delta={summary.delta} className="size-5 shrink-0 text-slate-400" />
            <span className="truncate">{formatDelta(summary.delta, unit)}</span>
          </p>
          <p className="num mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {summary.count > 1
              ? `${summary.deltaPct !== null && summary.delta !== 0 ? `${formatSignedPercent(summary.deltaPct)} · ` : ''}desde ${formatDateShort(summary.first.recordedAt)}`
              : 'Apenas 1 registro no período'}
          </p>
        </Card>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <SmallStat label={t.summary.min} value={formatMetricValue(summary.min, unit)} />
        <SmallStat label={t.summary.max} value={formatMetricValue(summary.max, unit)} />
        <SmallStat label={t.summary.average} value={formatMetricValue(summary.average, unit)} />
      </div>
    </div>
  );
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="px-3 py-3">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="num mt-0.5 truncate text-base font-semibold">{value}</p>
    </Card>
  );
}

import { useState, type CSSProperties } from 'react';

import {
  fixedCostTimeline,
  summarizeFixedCostBreakdown,
  type FixedCost,
  type FixedCostBreakdown,
  type FixedCostMilestone,
} from '../domain/fixedCosts';
import type { Translator } from '../domain/i18n';
import { formatCurrency } from '../domain/locale';
import { monthDate } from '../domain/months';
import { formatIncomePercentage } from '../domain/priceText';
import type { AffordiSettings } from '../domain/storage';
import { BILL_COLORS, billColor } from './billColor';
import { HiddenAmount } from './HiddenAmount';
import { Money, type OverviewPeriod } from './MonthlyCosts';

const MONTHS_PER_YEAR = 12;
const DONUT_RADIUS = 46;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
const SLICE_GAP = 2.5;

interface ChartSlice {
  key: string;
  name: string;
  monthly: number;
  share: number;
  style: CSSProperties;
}

function buildSlices(breakdown: FixedCostBreakdown, copy: Translator): ChartSlice[] {
  const slices: ChartSlice[] = [];
  let othersMonthly = 0;

  for (const [index, item] of breakdown.items.entries()) {
    if (index < BILL_COLORS) {
      slices.push({
        key: item.cost.id,
        name: item.cost.name,
        monthly: item.monthly,
        share: item.share,
        style: billColor(index),
      });
    } else {
      othersMonthly += item.monthly;
    }
  }

  if (othersMonthly > 0 && breakdown.total > 0) {
    slices.push({
      key: 'others',
      name: copy.t('bills.other'),
      monthly: othersMonthly,
      share: othersMonthly / breakdown.total,
      style: billColor(BILL_COLORS),
    });
  }

  return slices;
}

interface DonutRingProps {
  activeSlice: ChartSlice | null;
  copy: Translator;
  hidden: boolean;
  multiplier: number;
  period: OverviewPeriod;
  settings: AffordiSettings;
  slices: readonly ChartSlice[];
  total: number;
}

function donutSegments(slices: readonly ChartSlice[]) {
  const hasMultiple = slices.length > 1;
  const segments: { length: number; segmentOffset: number; slice: ChartSlice }[] = [];
  let offset = 0;
  for (const slice of slices) {
    const rawLength = slice.share * DONUT_CIRCUMFERENCE;
    const length = hasMultiple ? Math.max(2, rawLength - SLICE_GAP) : DONUT_CIRCUMFERENCE;
    segments.push({ slice, length, segmentOffset: offset });
    offset += rawLength;
  }
  return segments;
}

function DonutRing({
  activeSlice,
  copy,
  hidden,
  multiplier,
  period,
  settings,
  slices,
  total,
}: DonutRingProps) {
  const segments = donutSegments(slices);

  return (
    <div className="fixed-costs-donut-wrap">
      <svg aria-hidden="true" className="fixed-costs-donut" viewBox="0 0 120 120">
        <circle className="fixed-costs-donut-track" cx="60" cy="60" r={DONUT_RADIUS} />
        {segments.map(({ slice, length, segmentOffset }) => (
          <circle
            className="fixed-costs-donut-slice"
            cx="60"
            cy="60"
            data-active={activeSlice?.key === slice.key || undefined}
            data-dimmed={activeSlice !== null && activeSlice.key !== slice.key ? true : undefined}
            key={slice.key}
            r={DONUT_RADIUS}
            strokeDasharray={`${length} ${DONUT_CIRCUMFERENCE}`}
            strokeDashoffset={-segmentOffset}
            style={slice.style}
          />
        ))}
      </svg>
      <div className="fixed-costs-donut-center">
        {activeSlice !== null ? (
          <>
            <span className="fixed-costs-donut-value">
              {copy.t('fixedCosts.share', {
                percentage: formatIncomePercentage(activeSlice.share * 100, copy.locale),
              })}
            </span>
            <span className="fixed-costs-donut-label">{activeSlice.name}</span>
          </>
        ) : (
          <>
            <span className="fixed-costs-donut-value">
              {hidden ? (
                <HiddenAmount copy={copy} />
              ) : (
                formatCurrency(total * multiplier, settings.currency, copy.locale)
              )}
            </span>
            <span className="fixed-costs-donut-label">
              {copy.t(
                period === 'yearly'
                  ? 'fixedCosts.frequency.yearly'
                  : 'fixedCosts.frequency.monthly',
              )}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function milestoneChangeText(milestone: FixedCostMilestone, copy: Translator): string | null {
  const parts: string[] = [];
  if (milestone.ending.length > 0) {
    parts.push(copy.t('fixedCosts.milestoneEnds', { names: copy.list(milestone.ending) }));
  }
  if (milestone.starting.length > 0) {
    parts.push(copy.t('fixedCosts.milestoneStarts', { names: copy.list(milestone.starting) }));
  }
  return parts.length === 0 ? null : parts.join(' · ');
}

interface TimelineSectionProps {
  breakdown: FixedCostBreakdown;
  copy: Translator;
  hidden: boolean;
  multiplier: number;
  settings: AffordiSettings;
  timeline: readonly FixedCostMilestone[];
}

function TimelineSection({
  breakdown,
  copy,
  hidden,
  multiplier,
  settings,
  timeline,
}: TimelineSectionProps) {
  const scale = Math.max(...timeline.map((milestone) => milestone.total), 1);
  const ongoingPercent =
    breakdown.total > 0 ? Math.round((breakdown.ongoingTotal / breakdown.total) * 100) : 0;
  const endingPercent = breakdown.total > 0 ? Math.max(0, 100 - ongoingPercent) : 0;

  return (
    <div className="fixed-costs-timeline">
      <div className="fixed-costs-timeline-head">
        <h3>{copy.t('fixedCosts.timelineTitle')}</h3>
        {breakdown.endingTotal > 0 && (
          <p className="fixed-costs-split">
            <span>
              {copy.t('fixedCosts.ongoing')} (
              {copy.t('fixedCosts.share', { percentage: String(ongoingPercent) })})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {copy.t('fixedCosts.ending')} (
              {copy.t('fixedCosts.share', { percentage: String(endingPercent) })})
            </span>
          </p>
        )}
      </div>
      <ol className="fixed-costs-milestones">
        {timeline.map((milestone) => {
          const note = milestoneChangeText(milestone, copy);
          return (
            <li className="fixed-costs-milestone" key={milestone.month}>
              <div className="fixed-costs-milestone-row">
                <span className="fixed-costs-milestone-month">
                  {milestone.isNow
                    ? copy.t('fixedCosts.now')
                    : copy.month(monthDate(milestone.month), true)}
                </span>
                <span className="fixed-costs-milestone-amount">
                  <Money
                    copy={copy}
                    hidden={hidden}
                    settings={settings}
                    value={milestone.total * multiplier}
                  />
                </span>
              </div>
              {note !== null && <p className="fixed-costs-milestone-note">{note}</p>}
              <span aria-hidden="true" className="fixed-cost-bar-track">
                <span
                  className="fixed-cost-bar-fill fixed-cost-bar-fill-timeline"
                  style={{ inlineSize: `${(milestone.total / scale) * 100}%` }}
                />
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface FixedCostsChartProps {
  copy: Translator;
  fixedCosts: readonly FixedCost[];
  hidden: boolean;
  now: Date;
  period: OverviewPeriod;
  settings: AffordiSettings;
}

/**
 * Visualizes active fixed costs as an interactive donut ring with ranked proportional bars, plus
 * a step-down timeline whenever loans or scheduled costs change future monthly commitments.
 */
export function FixedCostsChart({
  copy,
  fixedCosts,
  hidden,
  now,
  period,
  settings,
}: FixedCostsChartProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const breakdown = summarizeFixedCostBreakdown(fixedCosts, now);
  const timeline = fixedCostTimeline(fixedCosts, now);
  if (breakdown.items.length === 0) return null;

  const multiplier = period === 'yearly' ? MONTHS_PER_YEAR : 1;
  const slices = buildSlices(breakdown, copy);
  const activeKey = hoveredKey ?? selectedKey;
  const activeSlice = slices.find((slice) => slice.key === activeKey) ?? null;

  return (
    <div className="fixed-costs-chart-card">
      <div className="fixed-costs-breakdown">
        <DonutRing
          activeSlice={activeSlice}
          copy={copy}
          hidden={hidden}
          multiplier={multiplier}
          period={period}
          settings={settings}
          slices={slices}
          total={breakdown.total}
        />
        <ul aria-label={copy.t('fixedCosts.chartTitle')} className="fixed-costs-bars">
          {slices.map((slice) => {
            const isSelected = selectedKey === slice.key;
            const shareText = copy.t('fixedCosts.share', {
              percentage: formatIncomePercentage(slice.share * 100, copy.locale),
            });
            return (
              <li key={slice.key}>
                <button
                  aria-pressed={isSelected}
                  className="fixed-cost-bar-button"
                  data-active={activeSlice?.key === slice.key || undefined}
                  onBlur={() => setHoveredKey(null)}
                  onClick={() =>
                    setSelectedKey((current) => (current === slice.key ? null : slice.key))
                  }
                  onFocus={() => setHoveredKey(slice.key)}
                  onMouseEnter={() => setHoveredKey(slice.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  type="button"
                >
                  <span className="fixed-cost-bar-head">
                    <span className="fixed-cost-bar-name">
                      <span aria-hidden="true" className="bills-swatch" style={slice.style} />
                      <span>{slice.name}</span>
                    </span>
                    <span className="fixed-cost-bar-meta">
                      <span className="fixed-cost-bar-amount">
                        <Money
                          copy={copy}
                          hidden={hidden}
                          settings={settings}
                          value={slice.monthly * multiplier}
                        />
                      </span>
                      <span className="fixed-cost-bar-share">{shareText}</span>
                    </span>
                  </span>
                  <span aria-hidden="true" className="fixed-cost-bar-track">
                    <span
                      className="fixed-cost-bar-fill"
                      style={{ ...slice.style, inlineSize: `${slice.share * 100}%` }}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {timeline.length > 0 && (
        <TimelineSection
          breakdown={breakdown}
          copy={copy}
          hidden={hidden}
          multiplier={multiplier}
          settings={settings}
          timeline={timeline}
        />
      )}
    </div>
  );
}

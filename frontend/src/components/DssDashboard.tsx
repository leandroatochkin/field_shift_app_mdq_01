/**
 * @file DssDashboard.tsx
 * @brief Tabbed Decision Support System (DSS) dashboard with scenario saving, roadmap export, and uncertainty bands.
 */

import React, { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildAgronomistRoadmapMarkdown,
  buildRoadmapFilename,
} from '../domain/agronomistReport';
import { CROPS } from '../domain/crops';
import {
  type ClimateScenarioPerturbation,
  type FarmerPriorities,
  type FieldLot,
  type StrategyEvaluation,
  type UncertaintyBand,
} from '../domain/types';

/**
 * @brief Props for DssDashboard.
 */
export interface DssDashboardProps {
  evaluations: StrategyEvaluation[];
  fieldLots: FieldLot[];
  isLoading?: boolean;
  defaultStrategyId?: string;
  regionName?: string;
  climatePerturbation?: ClimateScenarioPerturbation;
  priorities?: FarmerPriorities;
  onSaveSimulation?: (customTitle: string, chosenStrategyId: string) => Promise<void>;
}

/** @brief Primary inspection tabs inside the DSS dashboard. */
type DashboardTabKey = 'projections' | 'schedule' | 'audit';

/** @brief Biophysical and economic dimensions selectable in the fan chart. */
type FanChartMetricKey = 'margin' | 'water' | 'soil';

/** @brief 12 calendar month abbreviations for the living cover strip. */
const CALENDAR_MONTH_LABELS: string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * @brief Visual configuration and unit metadata for each projected dimension.
 */
interface MetricVisualConfig {
  label: string;
  title: string;
  subtitle: string;
  unitPrefix: string;
  unitSuffix: string;
  primaryStrokeHex: string;
  bandFillHex: string;
}

/** @brief Dictionary of chart styles and titles per DSS metric. */
const METRIC_VISUAL_CONFIGS: Record<FanChartMetricKey, MetricVisualConfig> = {
  margin: {
    label: 'Gross Margin (USD)',
    title: 'Multi-Field Economic Projection with Risk Band (P10 – P90)',
    subtitle:
      'Total farm gross margin spread between dry downside years (P10) and wet upside years (P90).',
    unitPrefix: 'USD ',
    unitSuffix: '',
    primaryStrokeHex: '#047857',
    bandFillHex: '#10b981',
  },
  water: {
    label: 'Water Balance (mm)',
    title: 'Residual Profile Soil Moisture Trajectory (P10 – P90)',
    subtitle:
      'Area-weighted remaining root-zone water after meeting crop evapotranspiration demand.',
    unitPrefix: '',
    unitSuffix: ' mm',
    primaryStrokeHex: '#0369a1',
    bandFillHex: '#0ea5e9',
  },
  soil: {
    label: 'Soil Health (pts)',
    title: 'Structural Carbon & Nitrogen Trajectory (P10 – P90)',
    subtitle:
      'Cumulative soil health delta driven by protective crop residue and biological nitrogen fixation.',
    unitPrefix: '',
    unitSuffix: ' pts',
    primaryStrokeHex: '#b45309',
    bandFillHex: '#f59e0b',
  },
};

/**
 * @brief Extracts the uncertainty band corresponding to the active metric in a given year.
 * @param trajectoryPoint Yearly trajectory entry for a strategy.
 * @param metricKey Active metric key ('margin', 'water', or 'soil').
 * @returns P10, P50, and P90 uncertainty band for that dimension.
 */
function extractBandForMetric(
  trajectoryPoint: StrategyEvaluation['yearlyTrajectory'][number],
  metricKey: FanChartMetricKey
): UncertaintyBand {
  if (metricKey === 'water') {
    return trajectoryPoint.waterBalance;
  }
  if (metricKey === 'soil') {
    return trajectoryPoint.soilOrganicDelta;
  }
  return trajectoryPoint.grossMarginTotalUsd;
}

/**
 * @brief Determines badge styling and status label for a month based on bare soil fraction.
 * @param bareSoilFraction Ratio of uncovered farm area (0.0 to 1.0).
 * @returns CSS classes and concise status label.
 */
function resolveMonthlyCoverBadge(bareSoilFraction: number): {
  containerClass: string;
  statusText: string;
} {
  if (bareSoilFraction >= 0.7) {
    return {
      containerClass: 'border-rose-300 bg-rose-100/80 text-rose-900',
      statusText: 'Bare',
    };
  }
  if (bareSoilFraction >= 0.35) {
    return {
      containerClass: 'border-amber-300 bg-amber-100/80 text-amber-900',
      statusText: 'Partial',
    };
  }
  return {
    containerClass: 'border-emerald-300 bg-emerald-100/80 text-emerald-900',
    statusText: 'Covered',
  };
}

/**
 * @brief Renders an animated skeleton placeholder while initial NASA POWER data is loading.
 * @returns JSX skeleton layout preventing visual layout shifts.
 */
const DashboardSkeletonLoader: React.FC = () => {
  const placeholderSlots = [1, 2, 3];

  return (
    <section aria-busy="true" aria-label="Loading climate analysis" className="space-y-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {placeholderSlots.map((slotNumber) => (
          <div
            key={slotNumber}
            className="animate-pulse rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
          >
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="mt-2 h-4 w-3/4 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-full rounded bg-slate-100" />
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2">
              <div className="h-6 rounded bg-slate-100" />
              <div className="h-6 rounded bg-slate-100" />
              <div className="h-6 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex h-80 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
        <p className="mt-3 text-sm font-semibold text-slate-800">
          Querying NASA POWER historical climate series...
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Fetching 15 years of precipitation, heat stress, and root-zone soil moisture to simulate
          candidate rotations.
        </p>
      </div>
    </section>
  );
};

/**
 * @brief Renders the tabbed DSS dashboard with scenario persistence, roadmap export, and risk projections.
 * @param props Strategy evaluations, parcel portfolio, loading indicator, and persistence callbacks.
 * @returns JSX element of the decision dashboard.
 */
export const DssDashboard: React.FC<DssDashboardProps> = ({
  evaluations,
  fieldLots,
  isLoading = false,
  defaultStrategyId,
  regionName = 'Custom Farm Portfolio',
  climatePerturbation = { precipitationDeltaPercent: 0, temperatureDeltaCelsius: 0 },
  priorities = { waterStability: 0.4, soilHealth: 0.35, economicMargin: 0.25 },
  onSaveSimulation,
}) => {
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>(
    defaultStrategyId ?? evaluations[1]?.strategyId ?? evaluations[0]?.strategyId ?? ''
  );
  const [activeTab, setActiveTab] = useState<DashboardTabKey>('projections');
  const [selectedMetric, setSelectedMetric] = useState<FanChartMetricKey>('margin');
  const [scenarioTitleInput, setScenarioTitleInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showSavedConfirmation, setShowSavedConfirmation] = useState<boolean>(false);
  const [showExportConfirmation, setShowExportConfirmation] = useState<boolean>(false);

  if (evaluations.length === 0) {
    return isLoading ? <DashboardSkeletonLoader /> : null;
  }

  const activeEvaluation =
    evaluations.find((candidateEval) => candidateEval.strategyId === selectedStrategyId) ??
    evaluations[0];

  if (!activeEvaluation) {
    return null;
  }

  const handleSaveCurrentScenario = async (): Promise<void> => {
    if (!onSaveSimulation || isSaving) return;

    setIsSaving(true);
    try {
      await onSaveSimulation(scenarioTitleInput.trim(), activeEvaluation.strategyId);
      setScenarioTitleInput('');
      setShowSavedConfirmation(true);
      setTimeout(() => {
        setShowSavedConfirmation(false);
      }, 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportAgronomistRoadmap = (): void => {
    const markdownContent = buildAgronomistRoadmapMarkdown({
      regionName,
      fieldLots,
      activeEvaluation,
      climatePerturbation,
      priorities,
    });

    const markdownBlob = new Blob([markdownContent], {
      type: 'text/markdown;charset=utf-8',
    });
    const downloadObjectUrl = URL.createObjectURL(markdownBlob);
    const hiddenDownloadLink = document.createElement('a');
    hiddenDownloadLink.href = downloadObjectUrl;
    hiddenDownloadLink.download = buildRoadmapFilename(activeEvaluation.strategyName);
    document.body.appendChild(hiddenDownloadLink);
    hiddenDownloadLink.click();
    document.body.removeChild(hiddenDownloadLink);
    URL.revokeObjectURL(downloadObjectUrl);

    setShowExportConfirmation(true);
    setTimeout(() => {
      setShowExportConfirmation(false);
    }, 2500);
  };

  const activeMetricConfig = METRIC_VISUAL_CONFIGS[selectedMetric];

  const fanChartSeries = activeEvaluation.yearlyTrajectory.map((yearPoint) => {
    const activeBand = extractBandForMetric(yearPoint, selectedMetric);

    return {
      campaignLabel: `Year ${yearPoint.yearOffset}`,
      p10Value: activeBand.p10,
      p50Value: activeBand.p50,
      p90Value: activeBand.p90,
      uncertaintySpread: [activeBand.p10, activeBand.p90],
    };
  });

  const formatMetricNumber = (numericValue: number): string =>
    `${activeMetricConfig.unitPrefix}${numericValue.toLocaleString()}${activeMetricConfig.unitSuffix}`;

  const finalYearTrajectoryPoint =
    activeEvaluation.yearlyTrajectory[activeEvaluation.yearlyTrajectory.length - 1];
  const finalYearActiveBand = finalYearTrajectoryPoint
    ? extractBandForMetric(finalYearTrajectoryPoint, selectedMetric)
    : { p10: 0, p50: 0, p90: 0 };

  const highBareSoilMonthsCount = activeEvaluation.monthlyBareSoilRisk.filter(
    (bareFraction) => bareFraction >= 0.7
  ).length;

  const chemistryAlertsCount = activeEvaluation.soilChemistryAlerts.length;

  const tabDefinitions: Array<{
    key: DashboardTabKey;
    label: string;
    badgeCount?: number;
  }> = [
    {
      key: 'projections',
      label: 'Projections & Risk (P10–P90)',
    },
    {
      key: 'schedule',
      label: 'Schedule & Soil Cover',
      badgeCount: highBareSoilMonthsCount >= 5 ? highBareSoilMonthsCount : undefined,
    },
    {
      key: 'audit',
      label: 'Audit & Trade-Offs',
      badgeCount: chemistryAlertsCount > 0 ? chemistryAlertsCount : undefined,
    },
  ];

  return (
    <section aria-busy={isLoading} className="space-y-4">
      {/* Live update banner when querying new NASA POWER coordinates */}
      {isLoading && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900"
        >
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600" />
          <span>
            Updating simulation with NASA POWER satellite climate data for new coordinates...
          </span>
        </div>
      )}

      <div
        className={
          isLoading ? 'space-y-4 opacity-65 transition-opacity' : 'space-y-4 transition-opacity'
        }
      >
        {/* Action Bar: Save scenario to history and export agronomist roadmap */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
          {onSaveSimulation ? (
            <>
              <input
                type="text"
                aria-label="Scenario title to save"
                placeholder={`Scenario name (e.g., ${activeEvaluation.strategyName})...`}
                value={scenarioTitleInput}
                onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                  setScenarioTitleInput(changeEvent.target.value)
                }
                className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={isSaving || isLoading}
                onClick={handleSaveCurrentScenario}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition ${
                  showSavedConfirmation
                    ? 'bg-emerald-700'
                    : 'bg-slate-900 hover:bg-slate-800 disabled:opacity-50'
                }`}
              >
                {isSaving
                  ? 'Saving...'
                  : showSavedConfirmation
                    ? '✓ Saved'
                    : 'Save Simulation'}
              </button>
            </>
          ) : (
            <span className="text-xs font-medium text-slate-600">Active plan actions</span>
          )}

          <button
            type="button"
            disabled={isLoading}
            onClick={handleExportAgronomistRoadmap}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-xs transition ${
              showExportConfirmation
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-50'
            }`}
          >
            {showExportConfirmation ? '✓ Roadmap Downloaded' : 'Export Roadmap (.md)'}
          </button>
        </div>

        {/* Persistent Top Alerts: Spatial scale & local soil chemistry */}
        {activeEvaluation.spatialUncertaintyWarning && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Spatial Uncertainty Notice:</strong>{' '}
            {activeEvaluation.spatialUncertaintyWarning}
          </div>
        )}

        {activeEvaluation.soilChemistryAlerts.length > 0 && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
            <strong className="block font-semibold">
              Soil Chemistry Diagnostics (Local Ground-Truthing):
            </strong>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {activeEvaluation.soilChemistryAlerts.map((alertMessage, alertIndex) => (
                <li key={alertIndex}>{alertMessage}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Persistent Strategy Comparison Cards */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {evaluations.map((strategyEval) => {
            const isActive = strategyEval.strategyId === activeEvaluation.strategyId;
            const finalYearSnapshot =
              strategyEval.yearlyTrajectory[strategyEval.yearlyTrajectory.length - 1];

            return (
              <button
                key={strategyEval.strategyId}
                type="button"
                onClick={() => setSelectedStrategyId(strategyEval.strategyId)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                  isActive
                    ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      Score: {strategyEval.weightedScore}/100
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white">
                        Active
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-slate-800">
                    {strategyEval.strategyName}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {strategyEval.description}
                  </p>
                </div>

                {finalYearSnapshot && (
                  <div className="mt-3 grid grid-cols-3 gap-1 border-t border-slate-200/80 pt-2 font-mono text-[10px] text-slate-600">
                    <div>
                      <span className="block text-slate-400">Water P50</span>
                      <strong className="text-sky-700">
                        {finalYearSnapshot.waterBalance.p50} mm
                      </strong>
                    </div>
                    <div>
                      <span className="block text-slate-400">Soil P50</span>
                      <strong className="text-amber-700">
                        {finalYearSnapshot.soilOrganicDelta.p50 >= 0 ? '+' : ''}
                        {finalYearSnapshot.soilOrganicDelta.p50} pts
                      </strong>
                    </div>
                    <div>
                      <span className="block text-slate-400">P10 Floor</span>
                      <strong className="text-emerald-700">
                        ${Math.round(finalYearSnapshot.grossMarginTotalUsd.p10 / 1000)}k
                      </strong>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Navigation Bar */}
        <div
          role="tablist"
          aria-label="Strategy analysis sections"
          className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-200/70 p-1.5"
        >
          {tabDefinitions.map((tabItem) => {
            const isTabSelected = activeTab === tabItem.key;

            return (
              <button
                key={tabItem.key}
                type="button"
                role="tab"
                aria-selected={isTabSelected}
                onClick={() => setActiveTab(tabItem.key)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  isTabSelected
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:bg-white/50 hover:text-slate-900'
                }`}
              >
                <span>{tabItem.label}</span>
                {typeof tabItem.badgeCount === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      isTabSelected ? 'bg-rose-100 text-rose-800' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {tabItem.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Multi-Metric Projections & P10/P50/P90 Fan Chart */}
        {activeTab === 'projections' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">{activeMetricConfig.title}</h3>
                <p className="text-xs text-slate-500">{activeMetricConfig.subtitle}</p>
              </div>

              <div className="flex rounded-lg bg-slate-100 p-1">
                {(Object.keys(METRIC_VISUAL_CONFIGS) as FanChartMetricKey[]).map((metricKey) => {
                  const isMetricSelected = metricKey === selectedMetric;
                  return (
                    <button
                      key={metricKey}
                      type="button"
                      onClick={() => setSelectedMetric(metricKey)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        isMetricSelected
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {METRIC_VISUAL_CONFIGS[metricKey].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Year 4 Percentile Summary Strip */}
            <div className="mb-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
              <div className="rounded border border-amber-200/80 bg-white px-2 py-1.5">
                <span className="block text-[10px] font-medium uppercase text-amber-700">
                  Year 4 Downside (P10)
                </span>
                <strong className="font-mono text-xs text-slate-900">
                  {formatMetricNumber(finalYearActiveBand.p10)}
                </strong>
              </div>
              <div className="rounded border border-emerald-200/80 bg-white px-2 py-1.5">
                <span className="block text-[10px] font-medium uppercase text-emerald-700">
                  Year 4 Median (P50)
                </span>
                <strong className="font-mono text-xs text-slate-900">
                  {formatMetricNumber(finalYearActiveBand.p50)}
                </strong>
              </div>
              <div className="rounded border border-sky-200/80 bg-white px-2 py-1.5">
                <span className="block text-[10px] font-medium uppercase text-sky-700">
                  Year 4 Upside (P90)
                </span>
                <strong className="font-mono text-xs text-slate-900">
                  {formatMetricNumber(finalYearActiveBand.p90)}
                </strong>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={fanChartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="campaignLabel" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(metricValue) =>
                      Array.isArray(metricValue)
                        ? `${formatMetricNumber(Number(metricValue[0]))} – ${formatMetricNumber(Number(metricValue[1]))}`
                        : metricValue == null
                          ? ''
                          : formatMetricNumber(Number(metricValue))
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="uncertaintySpread"
                    fill={activeMetricConfig.bandFillHex}
                    fillOpacity={0.2}
                    stroke="none"
                    name="Climate Uncertainty Band (P10–P90)"
                  />
                  <Line
                    type="monotone"
                    dataKey="p50Value"
                    stroke={activeMetricConfig.primaryStrokeHex}
                    strokeWidth={3}
                    name="Expected Median (P50)"
                  />
                  <Line
                    type="monotone"
                    dataKey="p10Value"
                    stroke="#d97706"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    name="Adverse Scenario (P10)"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Tab 2: Crop Sequence Table & Bare Soil Calendar */}
        {activeTab === 'schedule' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                Recommended Sequence by Parcel (4 Seasons)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Parcel</th>
                      <th className="py-2">Year 1</th>
                      <th className="py-2">Year 2</th>
                      <th className="py-2">Year 3</th>
                      <th className="py-2">Year 4</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fieldLots.map((currentLot) => {
                      const cropSequence = activeEvaluation.lotAssignments[currentLot.id] ?? [];

                      return (
                        <tr key={currentLot.id} className="border-b border-slate-100">
                          <td className="py-2 font-medium text-slate-800">{currentLot.name}</td>
                          {cropSequence.map((cropId, campaignIndex) => (
                            <td key={campaignIndex} className="py-2 text-slate-600">
                              {CROPS[cropId]?.name ?? cropId}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Seasonal Living Cover & Bare Soil Windows (Jan – Dec)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Highlights critical months where parcels remain exposed to erosion and
                    evaporation (low NDVI pattern).
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    highBareSoilMonthsCount >= 5
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {highBareSoilMonthsCount} critical bare months
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-12">
                {activeEvaluation.monthlyBareSoilRisk.map((bareSoilFraction, monthIndex) => {
                  const coverPercentage = Math.round((1 - bareSoilFraction) * 100);
                  const badgeStyle = resolveMonthlyCoverBadge(bareSoilFraction);

                  return (
                    <div
                      key={CALENDAR_MONTH_LABELS[monthIndex]}
                      className={`flex flex-col items-center rounded-lg border px-1.5 py-2 text-center ${badgeStyle.containerClass}`}
                    >
                      <span className="text-[11px] font-bold">
                        {CALENDAR_MONTH_LABELS[monthIndex]}
                      </span>
                      <span className="mt-0.5 font-mono text-xs font-semibold">
                        {coverPercentage}%
                      </span>
                      <span className="text-[9px] uppercase tracking-tight opacity-85">
                        {badgeStyle.statusText}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Trade-Offs & Satellite Information Gaps */}
        {activeTab === 'audit' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Strengths & Resilience
              </h4>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                {activeEvaluation.pros.map((proItem, proIndex) => (
                  <li key={proIndex}>{proItem}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                Drawbacks & Risks
              </h4>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                {activeEvaluation.cons.map((conItem, conIndex) => (
                  <li key={conIndex}>{conItem}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                Satellite Information Gaps
              </h4>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                {activeEvaluation.informationGaps.map((gapItem, gapIndex) => (
                  <li key={gapIndex}>{gapItem}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Persistent Farmer-Centered Design Disclaimer */}
        <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
          <strong>Decision-Support Tool Notice:</strong> These projections synthesize NASA Earth
          observation datasets and regional agronomic coefficients to explore scenarios.{' '}
          <strong>They do not replace</strong> in-field soil sampling, direct scouting, or the
          judgment of the farmer and local agronomist.
        </div>
      </div>
    </section>
  );
};
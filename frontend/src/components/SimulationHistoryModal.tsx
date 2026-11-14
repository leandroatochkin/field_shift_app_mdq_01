/**
 * @file SimulationHistoryModal.tsx
 * @brief Interactive modal to inspect, load, delete, and compare saved simulations side-by-side.
 */

import React, { useEffect, useState } from 'react';
import { CROPS } from '../domain/crops';
import { type FieldLot, type StrategyEvaluation } from '../domain/types';
import { type SavedSimulationRecord } from '../infrastructure/simulationHistoryRepository';

/**
 * @brief Props for SimulationHistoryModal.
 */
export interface SimulationHistoryModalProps {
  isOpen: boolean;
  records: SavedSimulationRecord[];
  onClose: () => void;
  onLoadRecord: (record: SavedSimulationRecord) => void;
  onDeleteRecord: (simulationId: string) => void;
}

/**
 * @brief Consolidated terminal metrics extracted from the selected strategy in a saved record.
 */
interface ExtractedRecordMetrics {
  chosenEvaluation: StrategyEvaluation | undefined;
  weightedScore: number;
  marginP10Usd: number;
  marginP50Usd: number;
  waterP50Mm: number;
  soilP50Pts: number;
  criticalBareMonthsCount: number;
  totalAreaHa: number;
}

/**
 * @brief Formats an ISO timestamp into a readable local date and time string.
 * @param isoTimestamp ISO-8601 date string.
 * @returns Formatted date/time label.
 */
function formatSimulationDate(isoTimestamp: string): string {
  try {
    const parsedDate = new Date(isoTimestamp);
    return parsedDate.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoTimestamp;
  }
}

/**
 * @brief Extracts Year 4 summary indicators for the chosen strategy inside a saved simulation.
 * @param record Saved simulation snapshot.
 * @returns Scores, Year 4 percentiles, bare months count, and total farm area.
 */
function extractRecordSummaryMetrics(record: SavedSimulationRecord): ExtractedRecordMetrics {
  const chosenEvaluation =
    record.evaluations.find(
      (candidateEval) => candidateEval.strategyId === record.chosenStrategyId
    ) ?? record.evaluations[0];

  const finalYearSnapshot =
    chosenEvaluation?.yearlyTrajectory[chosenEvaluation.yearlyTrajectory.length - 1];

  const criticalBareMonthsCount = chosenEvaluation
    ? chosenEvaluation.monthlyBareSoilRisk.filter((bareFraction) => bareFraction >= 0.7).length
    : 0;

  const totalAreaHa = Number(
    record.fieldLots
      .reduce((hectareSum, currentLot) => hectareSum + currentLot.areaHa, 0)
      .toFixed(1)
  );

  return {
    chosenEvaluation,
    weightedScore: chosenEvaluation?.weightedScore ?? 0,
    marginP10Usd: finalYearSnapshot?.grossMarginTotalUsd.p10 ?? 0,
    marginP50Usd: finalYearSnapshot?.grossMarginTotalUsd.p50 ?? 0,
    waterP50Mm: finalYearSnapshot?.waterBalance.p50 ?? 0,
    soilP50Pts: finalYearSnapshot?.soilOrganicDelta.p50 ?? 0,
    criticalBareMonthsCount,
    totalAreaHa,
  };
}

/**
 * @brief Renders a signed numeric delta badge with semantic color coding.
 * @param deltaValue Numeric difference (Scenario B minus Scenario A).
 * @param unitPrefix Optional unit prefix (e.g., "USD ").
 * @param unitSuffix Optional unit suffix (e.g., " mm").
 * @param lowerIsBetter Whether a reduction represents an agronomic improvement.
 * @returns Styled JSX badge element.
 */
function renderFormattedDeltaBadge(
  deltaValue: number,
  unitPrefix = '',
  unitSuffix = '',
  lowerIsBetter = false
): React.ReactElement {
  if (deltaValue === 0) {
    return <span className="font-mono text-xs text-slate-400">No change (0)</span>;
  }

  const isPositiveChange = deltaValue > 0;
  const isFavorable = lowerIsBetter ? !isPositiveChange : isPositiveChange;
  const signSymbol = isPositiveChange ? '+' : '-';
  const formattedMagnitude = Math.abs(deltaValue).toLocaleString();

  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${
        isFavorable ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
      }`}
    >
      {signSymbol}
      {unitPrefix}
      {formattedMagnitude}
      {unitSuffix}
    </span>
  );
}

/**
 * @brief Summarizes how many parcels include local soil lab calibration data.
 * @param fieldLots Parcels belonging to the saved simulation.
 * @returns Concise calibration status label.
 */
function summarizeLabCalibration(fieldLots: FieldLot[]): string {
  const calibratedLots = fieldLots.filter(
    (lotItem) =>
      typeof lotItem.soilLabData?.phosphorusPpm === 'number' ||
      typeof lotItem.soilLabData?.phLevel === 'number'
  );

  if (calibratedLots.length === 0) {
    return 'No soil lab data';
  }
  return `${calibratedLots.length}/${fieldLots.length} parcels calibrated`;
}

/**
 * @brief Subview rendering a side-by-side comparison table between two selected simulations.
 */
interface ScenarioDiffComparisonViewProps {
  baselineRecord: SavedSimulationRecord;
  candidateRecord: SavedSimulationRecord;
  onSwapRecords: () => void;
  onExitComparison: () => void;
  onLoadRecord: (record: SavedSimulationRecord) => void;
}

const ScenarioDiffComparisonView: React.FC<ScenarioDiffComparisonViewProps> = ({
  baselineRecord,
  candidateRecord,
  onSwapRecords,
  onExitComparison,
  onLoadRecord,
}) => {
  const metricsA = extractRecordSummaryMetrics(baselineRecord);
  const metricsB = extractRecordSummaryMetrics(candidateRecord);

  const unifiedLotNames: string[] = [];
  [...baselineRecord.fieldLots, ...candidateRecord.fieldLots].forEach((lotItem) => {
    if (!unifiedLotNames.includes(lotItem.name)) {
      unifiedLotNames.push(lotItem.name);
    }
  });

  return (
    <div className="space-y-4">
      {/* Top comparison navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <button
          type="button"
          onClick={onExitComparison}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          &larr; Back to List
        </button>

        <span className="text-xs font-semibold text-slate-700">
          Side-by-Side Impact Comparison (Scenario B vs. Scenario A)
        </span>

        <button
          type="button"
          onClick={onSwapRecords}
          className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100"
        >
          Swap A &harr; B
        </button>
      </div>

      {/* Scenario headers */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-300 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between">
            <span className="rounded bg-slate-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
              SCENARIO A (REFERENCE)
            </span>
            <button
              type="button"
              onClick={() => onLoadRecord(baselineRecord)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              Load A
            </button>
          </div>
          <h3 className="mt-1.5 text-sm font-bold text-slate-900">{baselineRecord.title}</h3>
          <p className="font-mono text-[11px] text-slate-500">
            {baselineRecord.regionName} · {metricsA.totalAreaHa} ha
          </p>
        </div>

        <div className="rounded-xl border border-emerald-400 bg-emerald-50/50 p-3">
          <div className="flex items-center justify-between">
            <span className="rounded bg-emerald-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
              SCENARIO B (COMPARED)
            </span>
            <button
              type="button"
              onClick={() => onLoadRecord(candidateRecord)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              Load B
            </button>
          </div>
          <h3 className="mt-1.5 text-sm font-bold text-slate-900">{candidateRecord.title}</h3>
          <p className="font-mono text-[11px] text-slate-500">
            {candidateRecord.regionName} · {metricsB.totalAreaHa} ha
          </p>
        </div>
      </div>

      {/* Consolidated metrics delta table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2">Evaluated Dimension</th>
              <th className="px-3 py-2">Scenario A</th>
              <th className="px-3 py-2">Scenario B</th>
              <th className="px-3 py-2">Net Delta (B &minus; A)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">Selected Strategy</td>
              <td className="px-3 py-2 text-slate-800">
                {metricsA.chosenEvaluation?.strategyName ?? '—'}
              </td>
              <td className="px-3 py-2 font-semibold text-emerald-800">
                {metricsB.chosenEvaluation?.strategyName ?? '—'}
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(metricsB.weightedScore - metricsA.weightedScore, '', ' pts')}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">Climate Forcing</td>
              <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                {baselineRecord.climatePerturbation.precipitationDeltaPercent >= 0 ? '+' : ''}
                {baselineRecord.climatePerturbation.precipitationDeltaPercent}% rain / +
                {baselineRecord.climatePerturbation.temperatureDeltaCelsius}°C
              </td>
              <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                {candidateRecord.climatePerturbation.precipitationDeltaPercent >= 0 ? '+' : ''}
                {candidateRecord.climatePerturbation.precipitationDeltaPercent}% rain / +
                {candidateRecord.climatePerturbation.temperatureDeltaCelsius}°C
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(
                  candidateRecord.climatePerturbation.precipitationDeltaPercent -
                    baselineRecord.climatePerturbation.precipitationDeltaPercent,
                  '',
                  '% rain'
                )}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">Local Ground-Truthing</td>
              <td className="px-3 py-2 text-slate-600">
                {summarizeLabCalibration(baselineRecord.fieldLots)}
              </td>
              <td className="px-3 py-2 text-slate-600">
                {summarizeLabCalibration(candidateRecord.fieldLots)}
              </td>
              <td className="px-3 py-2 text-[11px] text-slate-500">Phosphorus / pH</td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">
                Year 4 Gross Margin · Downside (P10)
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                USD {metricsA.marginP10Usd.toLocaleString()}
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                USD {metricsB.marginP10Usd.toLocaleString()}
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(metricsB.marginP10Usd - metricsA.marginP10Usd, 'USD ')}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">
                Year 4 Gross Margin · Median (P50)
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                USD {metricsA.marginP50Usd.toLocaleString()}
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                USD {metricsB.marginP50Usd.toLocaleString()}
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(metricsB.marginP50Usd - metricsA.marginP50Usd, 'USD ')}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">
                Year 4 Residual Soil Moisture (P50)
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">{metricsA.waterP50Mm} mm</td>
              <td className="px-3 py-2 font-mono text-slate-800">{metricsB.waterP50Mm} mm</td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(metricsB.waterP50Mm - metricsA.waterP50Mm, '', ' mm')}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">
                Year 4 Structural Soil Health (P50)
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                {metricsA.soilP50Pts >= 0 ? '+' : ''}
                {metricsA.soilP50Pts} pts
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                {metricsB.soilP50Pts >= 0 ? '+' : ''}
                {metricsB.soilP50Pts} pts
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(metricsB.soilP50Pts - metricsA.soilP50Pts, '', ' pts')}
              </td>
            </tr>

            <tr>
              <td className="px-3 py-2 font-medium text-slate-700">
                Critical Bare Soil Exposure
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                {metricsA.criticalBareMonthsCount} mos/yr
              </td>
              <td className="px-3 py-2 font-mono text-slate-800">
                {metricsB.criticalBareMonthsCount} mos/yr
              </td>
              <td className="px-3 py-2">
                {renderFormattedDeltaBadge(
                  metricsB.criticalBareMonthsCount - metricsA.criticalBareMonthsCount,
                  '',
                  ' mos',
                  true
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Parcel-by-parcel sequence and chemistry diff */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
          Parcel-Level Changes (4-Season Sequence & Local Parameters)
        </h4>
        <div className="space-y-2.5">
          {unifiedLotNames.map((lotName) => {
            const lotInA = baselineRecord.fieldLots.find((candidate) => candidate.name === lotName);
            const lotInB = candidateRecord.fieldLots.find((candidate) => candidate.name === lotName);

            const sequenceA = lotInA
              ? (metricsA.chosenEvaluation?.lotAssignments[lotInA.id] ?? [])
              : [];
            const sequenceB = lotInB
              ? (metricsB.chosenEvaluation?.lotAssignments[lotInB.id] ?? [])
              : [];

            const formatSequenceNames = (cropIds: string[]): string =>
              cropIds.length > 0
                ? cropIds.map((cropId) => CROPS[cropId]?.name ?? cropId).join(' → ')
                : 'Parcel not present';

            const textSequenceA = formatSequenceNames(sequenceA);
            const textSequenceB = formatSequenceNames(sequenceB);
            const hasSequenceChanged = textSequenceA !== textSequenceB;

            return (
              <div
                key={lotName}
                className={`rounded-lg border p-2.5 text-xs ${
                  hasSequenceChanged
                    ? 'border-amber-300 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-slate-800">{lotName}</strong>
                  {hasSequenceChanged && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      Sequence Modified
                    </span>
                  )}
                </div>

                <div className="mt-1.5 grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-500">A: </span>
                    <span className="text-slate-700">{textSequenceA}</span>
                    {lotInA?.soilLabData?.phosphorusPpm !== undefined && (
                      <span className="ml-1.5 font-mono text-[10px] text-sky-700">
                        (P: {lotInA.soilLabData.phosphorusPpm} ppm)
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="font-semibold text-emerald-700">B: </span>
                    <span className="text-slate-800">{textSequenceB}</span>
                    {lotInB?.soilLabData?.phosphorusPpm !== undefined && (
                      <span className="ml-1.5 font-mono text-[10px] text-sky-700">
                        (P: {lotInB.soilLabData.phosphorusPpm} ppm)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * @brief Renders the saved simulation history list with selection controls for side-by-side comparison.
 * @param props Modal visibility state, saved records list, and load/delete callbacks.
 * @returns JSX element of the modal or null when closed.
 */
export const SimulationHistoryModal: React.FC<SimulationHistoryModalProps> = ({
  isOpen,
  records,
  onClose,
  onLoadRecord,
  onDeleteRecord,
}) => {
  const [rawSelectedCompareIds, setRawSelectedCompareIds] = useState<string[]>([]);
  const [isCompareViewActive, setIsCompareViewActive] = useState<boolean>(false);

  const selectedCompareIds = rawSelectedCompareIds.filter((selectedId) =>
    records.some((recordItem) => recordItem.id === selectedId)
  );

  const canRenderComparison = isCompareViewActive && selectedCompareIds.length === 2;

  useEffect(() => {
    if (!isOpen) return;

    const handleEscapeKey = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key !== 'Escape') return;
      if (canRenderComparison) {
        setIsCompareViewActive(false);
        return;
      }
      onClose();
    };

    window.addEventListener('keydown', handleEscapeKey);
    return () => window.removeEventListener('keydown', handleEscapeKey);
  }, [isOpen, canRenderComparison, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleToggleCompareSelection = (simulationId: string): void => {
    setRawSelectedCompareIds((previousIds) => {
      const stillValidIds = previousIds.filter((existingId) =>
        records.some((recordItem) => recordItem.id === existingId)
      );

      if (stillValidIds.includes(simulationId)) {
        setIsCompareViewActive(false);
        return stillValidIds.filter((existingId) => existingId !== simulationId);
      }

      if (stillValidIds.length >= 2) {
        return [stillValidIds[1], simulationId];
      }

      return [...stillValidIds, simulationId];
    });
  };

  const handleSwapComparedRecords = (): void => {
    if (selectedCompareIds.length !== 2) return;
    setRawSelectedCompareIds([selectedCompareIds[1], selectedCompareIds[0]]);
  };

  const baselineCompareRecord = records.find(
    (recordItem) => recordItem.id === selectedCompareIds[0]
  );
  const candidateCompareRecord = records.find(
    (recordItem) => recordItem.id === selectedCompareIds[1]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div>
            <h2 id="history-modal-title" className="text-base font-bold text-slate-900">
              Simulation History & Scenario Comparator ({records.length})
            </h2>
            <p className="text-xs text-slate-500">
              Restore a previous scenario or select two runs to compare their outcomes side-by-side.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Close (Esc)
          </button>
        </div>

        {/* Comparison Selection Bar */}
        {!canRenderComparison && records.length >= 2 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/80 px-5 py-2.5 text-xs">
            <span className="text-sky-950">
              {selectedCompareIds.length === 0 &&
                'Click "+ Compare" on 2 saved simulations to analyze their differences.'}
              {selectedCompareIds.length === 1 &&
                '1 simulation selected (Scenario A). Choose 1 more to compare.'}
              {selectedCompareIds.length === 2 &&
                '2 simulations ready for side-by-side comparison.'}
            </span>

            <div className="flex items-center gap-2">
              {selectedCompareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRawSelectedCompareIds([]);
                    setIsCompareViewActive(false);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  Clear selection
                </button>
              )}
              <button
                type="button"
                disabled={selectedCompareIds.length !== 2}
                onClick={() => setIsCompareViewActive(true)}
                className="rounded-lg bg-sky-600 px-3 py-1 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Compare Selected ({selectedCompareIds.length}/2)
              </button>
            </div>
          </div>
        )}

        {/* Main Body: Side-by-Side Diff View or Saved List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {canRenderComparison && baselineCompareRecord && candidateCompareRecord ? (
            <ScenarioDiffComparisonView
              baselineRecord={baselineCompareRecord}
              candidateRecord={candidateCompareRecord}
              onSwapRecords={handleSwapComparedRecords}
              onExitComparison={() => setIsCompareViewActive(false)}
              onLoadRecord={onLoadRecord}
            />
          ) : records.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">No saved simulations yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Configure your parcels, adjust priorities or climate sliders, and click{' '}
                <strong>&ldquo;Save Simulation&rdquo;</strong> in the results dashboard.
              </p>
            </div>
          ) : (
            records.map((recordItem) => {
              const summaryMetrics = extractRecordSummaryMetrics(recordItem);
              const selectionIndex = selectedCompareIds.indexOf(recordItem.id);
              const isSelectedForCompare = selectionIndex !== -1;

              const hasClimatePerturbation =
                recordItem.climatePerturbation.precipitationDeltaPercent !== 0 ||
                recordItem.climatePerturbation.temperatureDeltaCelsius !== 0;

              const hasLocalLabData = recordItem.fieldLots.some(
                (lotItem) =>
                  typeof lotItem.soilLabData?.phosphorusPpm === 'number' ||
                  typeof lotItem.soilLabData?.phLevel === 'number'
              );

              return (
                <div
                  key={recordItem.id}
                  className={`rounded-xl border p-4 shadow-xs transition ${
                    isSelectedForCompare
                      ? 'border-sky-500 bg-sky-50/40 ring-1 ring-sky-400'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{recordItem.title}</h3>
                        {isSelectedForCompare && (
                          <span className="rounded bg-sky-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            Scenario {selectionIndex === 0 ? 'A' : 'B'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {formatSimulationDate(recordItem.createdAtIso)} · {recordItem.regionName} (
                        {recordItem.fieldLots.length} lots · {summaryMetrics.totalAreaHa} ha)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasClimatePerturbation && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                          What-If:{' '}
                          {recordItem.climatePerturbation.precipitationDeltaPercent >= 0 ? '+' : ''}
                          {recordItem.climatePerturbation.precipitationDeltaPercent}% rain / +
                          {recordItem.climatePerturbation.temperatureDeltaCelsius}°C
                        </span>
                      )}
                      {hasLocalLabData && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                          With Local Lab (P / pH)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Chosen Strategy & Projected Metrics Summary */}
                  {summaryMetrics.chosenEvaluation && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-500">Selected strategy: </span>
                        <strong className="text-emerald-800">
                          {summaryMetrics.chosenEvaluation.strategyName}
                        </strong>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({summaryMetrics.weightedScore}/100)
                        </span>
                      </div>

                      <div className="flex gap-3 font-mono text-[11px] text-slate-700">
                        <span>
                          P10: <strong>USD {summaryMetrics.marginP10Usd.toLocaleString()}</strong>
                        </span>
                        <span>
                          P50: <strong>USD {summaryMetrics.marginP50Usd.toLocaleString()}</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Row Actions */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {records.length >= 2 ? (
                      <button
                        type="button"
                        onClick={() => handleToggleCompareSelection(recordItem.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          isSelectedForCompare
                            ? 'bg-sky-600 text-white'
                            : 'border border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                        }`}
                      >
                        {isSelectedForCompare
                          ? `✓ Selected (${selectionIndex === 0 ? 'A' : 'B'})`
                          : '+ Compare'}
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(recordItem.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => onLoadRecord(recordItem)}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                      >
                        Load into Dashboard
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
/**
 * @file PrioritySliders.tsx
 * @brief Hybrid slider + numeric input controls for weighting farmer decision objectives.
 */

import React from 'react';
import { type FarmerPriorities } from '../domain/types';

/**
 * @brief Props for PrioritySliders.
 */
export interface PrioritySlidersProps {
  priorities: FarmerPriorities;
  onPrioritiesChange: (updatedPriorities: FarmerPriorities) => void;
}

/** @brief Dimension metadata for rendering normalized priority controls. */
interface PriorityDimensionConfig {
  key: keyof FarmerPriorities;
  label: string;
  hint: string;
  accentClass: string;
}

const PRIORITY_DIMENSIONS: PriorityDimensionConfig[] = [
  {
    key: 'waterStability',
    label: 'Water Stability & Downside Protection',
    hint: 'Prioritizes moisture conservation and P10 drought resilience.',
    accentClass: 'accent-sky-600',
  },
  {
    key: 'soilHealth',
    label: 'Soil Health & Cover Continuity',
    hint: 'Rewards organic residue cover, nitrogen fixation, and low bare-soil exposure.',
    accentClass: 'accent-amber-600',
  },
  {
    key: 'economicMargin',
    label: 'Short-Term Gross Margin (USD/ha)',
    hint: 'Maximizes median expected net cash return over the 4-year horizon.',
    accentClass: 'accent-emerald-600',
  },
];

/**
 * @brief Normalizes all three priority weights so their sum always equals 1.00.
 * @param priorities Candidate priority object after a single dimension edit.
 * @param changedKey Dimension key edited by the user.
 * @param newRawValue New clamped value between 0 and 1 for the edited dimension.
 * @returns Normalized FarmerPriorities object summing to 1.00.
 */
function normalizePriorityWeights(
  priorities: FarmerPriorities,
  changedKey: keyof FarmerPriorities,
  newRawValue: number
): FarmerPriorities {
  const clampedPrimary = Math.min(1, Math.max(0, newRawValue));
  const remainingBudget = Math.max(0, 1 - clampedPrimary);

  const otherKeys = (Object.keys(priorities) as Array<keyof FarmerPriorities>).filter(
    (candidateKey) => candidateKey !== changedKey
  );

  const currentOtherSum = otherKeys.reduce(
    (sumAccumulator, currentKey) => sumAccumulator + priorities[currentKey],
    0
  );

  const updatedWeights: FarmerPriorities = {
    ...priorities,
    [changedKey]: Number(clampedPrimary.toFixed(2)),
  };

  if (currentOtherSum <= 0.0001) {
    const equalSplit = Number((remainingBudget / otherKeys.length).toFixed(2));
    otherKeys.forEach((otherKey) => {
      updatedWeights[otherKey] = equalSplit;
    });
  } else {
    otherKeys.forEach((otherKey) => {
      const proportionalShare = (priorities[otherKey] / currentOtherSum) * remainingBudget;
      updatedWeights[otherKey] = Number(proportionalShare.toFixed(2));
    });
  }

  // Correct rounding drift on the last secondary dimension so sum === 1.00
  const lastSecondaryKey = otherKeys[otherKeys.length - 1];
  const sumBeforeLast =
    updatedWeights[changedKey] +
    otherKeys
      .slice(0, -1)
      .reduce((acc, keyItem) => acc + updatedWeights[keyItem], 0);
  updatedWeights[lastSecondaryKey] = Number(Math.max(0, 1 - sumBeforeLast).toFixed(2));

  return updatedWeights;
}

/**
 * @brief Renders normalized sliders and exact decimal inputs for farmer decision priorities.
 * @param props Current priority weights and change handler.
 * @returns JSX element with priority controls.
 */
export const PrioritySliders: React.FC<PrioritySlidersProps> = ({
  priorities,
  onPrioritiesChange,
}) => {
  const handleDimensionUpdate = (
    dimensionKey: keyof FarmerPriorities,
    rawNumericValue: number
  ): void => {
    if (Number.isNaN(rawNumericValue)) return;
    const normalized = normalizePriorityWeights(priorities, dimensionKey, rawNumericValue);
    onPrioritiesChange(normalized);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-slate-800">Farmer Decision Priorities</h2>
        <p className="text-xs text-slate-500">
          Weights automatically normalize to 1.00 (100%) to rank candidate strategies.
        </p>
      </div>

      <div className="space-y-3.5">
        {PRIORITY_DIMENSIONS.map((dimensionConfig) => {
          const currentWeight = priorities[dimensionConfig.key];
          const percentageDisplay = Math.round(currentWeight * 100);

          return (
            <div key={dimensionConfig.key}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">{dimensionConfig.label}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    aria-label={`${dimensionConfig.label} weight`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={currentWeight}
                    onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                      handleDimensionUpdate(
                        dimensionConfig.key,
                        Number(changeEvent.target.value)
                      )
                    }
                    className="w-16 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-800"
                  />
                  <span className="w-9 text-right font-mono text-[11px] text-slate-500">
                    {percentageDisplay}%
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={currentWeight}
                onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                  handleDimensionUpdate(dimensionConfig.key, Number(changeEvent.target.value))
                }
                className={`mt-1 h-2 w-full cursor-pointer ${dimensionConfig.accentClass}`}
              />
              <p className="mt-0.5 text-[10px] text-slate-400">{dimensionConfig.hint}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
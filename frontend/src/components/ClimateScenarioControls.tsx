/**
 * @file ClimateScenarioControls.tsx
 * @brief Interactive "What-If" climate scenario sliders and NASA SMAP/GWETROOT moisture sync control.
 */

import React from 'react';
import { type ClimateScenarioPerturbation } from '../domain/types';

/**
 * @brief Props for ClimateScenarioControls.
 */
export interface ClimateScenarioControlsProps {
  perturbation: ClimateScenarioPerturbation;
  nasaRootZoneMoistureMm: number;
  onPerturbationChange: (updatedPerturbation: ClimateScenarioPerturbation) => void;
  onApplyNasaMoistureToLots: () => void;
}

/**
 * @brief Renders rainfall/warming perturbation sliders and a one-click NASA root-zone moisture sync button.
 * @param props Current perturbation offsets, NASA moisture estimate, and update callbacks.
 * @returns JSX element with climate stress controls.
 */
export const ClimateScenarioControls: React.FC<ClimateScenarioControlsProps> = ({
  perturbation,
  nasaRootZoneMoistureMm,
  onPerturbationChange,
  onApplyNasaMoistureToLots,
}) => {
  const isNeutralScenario =
    perturbation.precipitationDeltaPercent === 0 &&
    perturbation.temperatureDeltaCelsius === 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            What-If Climate Scenario Simulator
          </h2>
          <p className="text-xs text-slate-500">
            Stress-test rotations against drier or hotter future growing seasons.
          </p>
        </div>

        {!isNeutralScenario && (
          <button
            type="button"
            onClick={() =>
              onPerturbationChange({
                precipitationDeltaPercent: 0,
                temperatureDeltaCelsius: 0,
              })
            }
            className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
          >
            Reset Historical
          </button>
        )}
      </div>

      <div className="space-y-3">
        {/* Precipitation Delta Slider */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Seasonal Rainfall Anomaly</span>
            <span
              className={`font-mono font-semibold ${
                perturbation.precipitationDeltaPercent < 0
                  ? 'text-amber-700'
                  : perturbation.precipitationDeltaPercent > 0
                    ? 'text-sky-700'
                    : 'text-slate-600'
              }`}
            >
              {perturbation.precipitationDeltaPercent >= 0 ? '+' : ''}
              {perturbation.precipitationDeltaPercent}%
            </span>
          </div>
          <input
            type="range"
            min={-35}
            max={35}
            step={5}
            value={perturbation.precipitationDeltaPercent}
            onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
              onPerturbationChange({
                ...perturbation,
                precipitationDeltaPercent: Number(changeEvent.target.value),
              })
            }
            className="mt-1 h-2 w-full cursor-pointer accent-sky-600"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
            <span>-35% (Severe Drought)</span>
            <span>0% (NASA Baseline)</span>
            <span>+35% (Wet Shift)</span>
          </div>
        </div>

        {/* Temperature Warming Slider */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Mean Temperature Warming</span>
            <span
              className={`font-mono font-semibold ${
                perturbation.temperatureDeltaCelsius > 0 ? 'text-rose-700' : 'text-slate-600'
              }`}
            >
              +{perturbation.temperatureDeltaCelsius.toFixed(1)} °C
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={3.5}
            step={0.5}
            value={perturbation.temperatureDeltaCelsius}
            onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
              onPerturbationChange({
                ...perturbation,
                temperatureDeltaCelsius: Number(changeEvent.target.value),
              })
            }
            className="mt-1 h-2 w-full cursor-pointer accent-rose-600"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
            <span>+0.0 °C</span>
            <span>+1.5 °C</span>
            <span>+3.5 °C (Extreme Heat)</span>
          </div>
        </div>

        {/* NASA Root-Zone Moisture Sync */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
          <div className="text-[11px] text-slate-600">
            NASA GWETROOT Estimate:{' '}
            <strong className="font-mono text-sky-800">{nasaRootZoneMoistureMm} mm</strong>
          </div>
          <button
            type="button"
            onClick={onApplyNasaMoistureToLots}
            className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-300 hover:bg-sky-100"
          >
            Sync Moisture to All Lots
          </button>
        </div>
      </div>
    </section>
  );
};
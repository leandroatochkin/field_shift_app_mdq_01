/**
 * @file ClimateScenarioControls.tsx
 * @brief Deslizadores interactivos de escenario climático ("What-If") y sincronización radicular NASA.
 */

import React from 'react';
import { type ClimateScenarioPerturbation } from '../domain/types';

/**
 * @brief Propiedades del componente ClimateScenarioControls.
 */
export interface ClimateScenarioControlsProps {
  perturbation: ClimateScenarioPerturbation;
  nasaRootZoneMoistureMm: number;
  onPerturbationChange: (updatedPerturbation: ClimateScenarioPerturbation) => void;
  onApplyNasaMoistureToLots: () => void;
}

/**
 * @brief Renderiza controles de estrés climático futuro y sincronización de humedad radicular GWETROOT.
 * @param props Estado de perturbación actual, humedad NASA estimada y callbacks.
 * @returns Elemento JSX con sliders de lluvia/temperatura y botón de sincronización satelital.
 */
export const ClimateScenarioControls: React.FC<ClimateScenarioControlsProps> = ({
  perturbation,
  nasaRootZoneMoistureMm,
  onPerturbationChange,
  onApplyNasaMoistureToLots,
}) => {
  const isDefaultScenario =
    perturbation.precipitationDeltaPercent === 0 && perturbation.temperatureDeltaCelsius === 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-800">
            Escenarios Climáticos (&ldquo;What-If&rdquo;)
          </h2>
          <p className="text-xs text-slate-500">
            Perturbá la serie NASA POWER para testear resiliencia frente a sequía y calentamiento.
          </p>
        </div>

        {!isDefaultScenario && (
          <button
            type="button"
            onClick={() =>
              onPerturbationChange({ precipitationDeltaPercent: 0, temperatureDeltaCelsius: 0 })
            }
            className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            Restaurar Base
          </button>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700">
            <span>Variación de Precipitaciones (GPM / POWER)</span>
            <span className="font-mono font-semibold text-sky-700">
              {perturbation.precipitationDeltaPercent > 0 ? '+' : ''}
              {perturbation.precipitationDeltaPercent}%
            </span>
          </div>
          <input
            type="range"
            min={-30}
            max={20}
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
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700">
            <span>Incremento Térmico Estival (Estrés &gt; 34°C)</span>
            <span className="font-mono font-semibold text-amber-700">
              +{perturbation.temperatureDeltaCelsius.toFixed(1)} °C
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={0.5}
            value={perturbation.temperatureDeltaCelsius}
            onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
              onPerturbationChange({
                ...perturbation,
                temperatureDeltaCelsius: Number(changeEvent.target.value),
              })
            }
            className="mt-1 h-2 w-full cursor-pointer accent-amber-600"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs">
        <span className="text-slate-600">
          Humedad radicular NASA (GWETROOT):{' '}
          <strong className="font-mono text-sky-800">{nasaRootZoneMoistureMm} mm</strong>
        </span>
        <button
          type="button"
          onClick={onApplyNasaMoistureToLots}
          className="rounded-md bg-sky-50 px-2.5 py-1 font-medium text-sky-800 ring-1 ring-sky-300 hover:bg-sky-100"
        >
          Sincronizar en lotes
        </button>
      </div>
    </section>
  );
};
/**
 * @file PrioritySliders.tsx
 * @brief Controles híbridos (deslizador + entrada numérica con 1 decimal) para ponderar objetivos.
 */

import React, { useState } from 'react';
import { type FarmerPriorities } from '../domain/types';

/**
 * @brief Propiedades del componente PrioritySliders.
 */
export interface PrioritySlidersProps {
  priorities: FarmerPriorities;
  onPrioritiesChange: (updatedPriorities: FarmerPriorities) => void;
}

/** @brief Lista ordenada de claves de prioridad para iteración consistente. */
const PRIORITY_KEYS: Array<keyof FarmerPriorities> = [
  'waterStability',
  'soilHealth',
  'economicMargin',
];

/**
 * @brief Redondea un porcentaje a exactamente un dígito decimal.
 * @param rawPercentage Valor porcentual sin redondear (0 a 100).
 * @returns Porcentaje redondeado a una décima.
 */
function roundToOneDecimal(rawPercentage: number): number {
  return Math.round(rawPercentage * 10) / 10;
}

/**
 * @brief Convierte un ratio normalizado (0 a 1) a texto porcentual limpio con hasta 1 decimal.
 * @param ratioValue Proporción entre 0 y 1.
 * @returns Cadena formateada (ej. "40" o "33.5").
 */
function formatRatioAsPercentageText(ratioValue: number): string {
  return Number((ratioValue * 100).toFixed(1)).toString();
}

/**
 * @brief Recalcula proporcionalmente las prioridades restantes para conservar la suma en 100.0%.
 * @param currentPriorities Estado vigente de ponderaciones (ratios 0 a 1).
 * @param modifiedKey Criterio que el usuario acaba de modificar.
 * @param targetPercentage Nuevo porcentaje deseado para el criterio modificado (0 a 100).
 * @returns Nuevo objeto FarmerPriorities normalizado con precisión de 1 decimal porcentual.
 * @remarks Asigna el residuo exacto al último criterio para evitar desviaciones por redondeo.
 */
function redistributePriorityWeights(
  currentPriorities: FarmerPriorities,
  modifiedKey: keyof FarmerPriorities,
  targetPercentage: number
): FarmerPriorities {
  const clampedTargetPercent = roundToOneDecimal(Math.min(100, Math.max(0, targetPercentage)));
  const remainingPercentBudget = roundToOneDecimal(100 - clampedTargetPercent);

  const siblingKeys = PRIORITY_KEYS.filter((candidateKey) => candidateKey !== modifiedKey);
  const siblingsCurrentRatioSum = siblingKeys.reduce(
    (ratioAccumulator, siblingKey) => ratioAccumulator + currentPriorities[siblingKey],
    0
  );

  const redistributedPercentages: Record<keyof FarmerPriorities, number> = {
    waterStability: 0,
    soilHealth: 0,
    economicMargin: 0,
  };

  redistributedPercentages[modifiedKey] = clampedTargetPercent;

  let allocatedSiblingsPercent = 0;

  siblingKeys.forEach((siblingKey, siblingIndex) => {
    const isLastSibling = siblingIndex === siblingKeys.length - 1;

    if (isLastSibling) {
      redistributedPercentages[siblingKey] = roundToOneDecimal(
        Math.max(0, remainingPercentBudget - allocatedSiblingsPercent)
      );
      return;
    }

    const proportionalShare =
      siblingsCurrentRatioSum > 0
        ? currentPriorities[siblingKey] / siblingsCurrentRatioSum
        : 1 / siblingKeys.length;

    const computedSiblingPercent = roundToOneDecimal(remainingPercentBudget * proportionalShare);
    redistributedPercentages[siblingKey] = computedSiblingPercent;
    allocatedSiblingsPercent = roundToOneDecimal(
      allocatedSiblingsPercent + computedSiblingPercent
    );
  });

  return {
    waterStability: Number((redistributedPercentages.waterStability / 100).toFixed(3)),
    soilHealth: Number((redistributedPercentages.soilHealth / 100).toFixed(3)),
    economicMargin: Number((redistributedPercentages.economicMargin / 100).toFixed(3)),
  };
}

/**
 * @brief Renderiza deslizadores y campos manuales sincronizados con soporte de hasta 1 decimal.
 * @param props Estado actual de prioridades y manejador de cambios.
 * @returns Elemento JSX con los controles de ponderación del agricultor.
 */
export const PrioritySliders: React.FC<PrioritySlidersProps> = ({
  priorities,
  onPrioritiesChange,
}) => {
  const [focusedKey, setFocusedKey] = useState<keyof FarmerPriorities | null>(null);
  const [focusedDraft, setFocusedDraft] = useState('');

  const handleSliderChange = (
    changedKey: keyof FarmerPriorities,
    sliderPercentage: number
  ): void => {
    const normalizedPriorities = redistributePriorityWeights(
      priorities,
      changedKey,
      sliderPercentage
    );
    onPrioritiesChange(normalizedPriorities);
  };

  const handleManualInputChange = (
    changedKey: keyof FarmerPriorities,
    rawInputText: string
  ): void => {
    const normalizedSeparatorText = rawInputText.replace(',', '.');
    const validDecimalPattern = /^\d{0,3}(\.\d?)?$/;

    if (!validDecimalPattern.test(normalizedSeparatorText)) {
      return;
    }

    setFocusedDraft(rawInputText);

    if (normalizedSeparatorText === '' || normalizedSeparatorText.endsWith('.')) {
      return;
    }

    const parsedNumericValue = Number(normalizedSeparatorText);
    if (!Number.isNaN(parsedNumericValue) && parsedNumericValue <= 100) {
      const normalizedPriorities = redistributePriorityWeights(
        priorities,
        changedKey,
        parsedNumericValue
      );
      onPrioritiesChange(normalizedPriorities);
    }
  };

  const commitManualInput = (committedKey: keyof FarmerPriorities): void => {
    const rawDraft = focusedDraft.replace(',', '.');
    const parsedValue = Number(rawDraft);
    const safeTargetPercentage =
      rawDraft === '' || Number.isNaN(parsedValue)
        ? priorities[committedKey] * 100
        : Math.min(100, Math.max(0, parsedValue));

    const normalizedPriorities = redistributePriorityWeights(
      priorities,
      committedKey,
      safeTargetPercentage
    );

    setFocusedKey(null);
    onPrioritiesChange(normalizedPriorities);
  };

  const sliderDefinitions: Array<{
    key: keyof FarmerPriorities;
    label: string;
    helperText: string;
  }> = [
    {
      key: 'waterStability',
      label: 'Estabilidad Hídrica (SMAP / GPM)',
      helperText: 'Prioriza conservación de humedad y tolerancia a sequías.',
    },
    {
      key: 'soilHealth',
      label: 'Salud de Suelo y Cobertura',
      helperText: 'Maximiza fijación de nitrógeno y protección contra erosión.',
    },
    {
      key: 'economicMargin',
      label: 'Margen Bruto Esperado',
      helperText: 'Pondera retorno económico directo por hectárea.',
    },
  ];

  const totalPercentageCheck = roundToOneDecimal(
    (priorities.waterStability + priorities.soilHealth + priorities.economicMargin) * 100
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-800">Prioridades del Productor</h2>
        <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700">
          Total: {totalPercentageCheck}%
        </span>
      </div>
      <p className="mb-4 text-xs text-slate-500">
        Deslizá o ingresá un valor manual (hasta 1 decimal); los demás pesos se ajustan solos.
      </p>

      <div className="space-y-4">
        {sliderDefinitions.map((sliderItem) => {
          const currentPercentage = roundToOneDecimal(priorities[sliderItem.key] * 100);

          return (
            <div key={sliderItem.key}>
              <div className="flex items-center justify-between gap-2 text-sm font-medium text-slate-700">
                <span>{sliderItem.label}</span>

                <div className="flex items-center rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-1 focus-within:ring-emerald-600">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Porcentaje para ${sliderItem.label}`}
                    value={
                      focusedKey === sliderItem.key
                        ? focusedDraft
                        : formatRatioAsPercentageText(priorities[sliderItem.key])
                    }
                    onFocus={() => {
                      setFocusedKey(sliderItem.key);
                      setFocusedDraft(formatRatioAsPercentageText(priorities[sliderItem.key]));
                    }}
                    onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                      handleManualInputChange(sliderItem.key, changeEvent.target.value)
                    }
                    onBlur={() => commitManualInput(sliderItem.key)}
                    onKeyDown={(keyEvent: React.KeyboardEvent<HTMLInputElement>) => {
                      if (keyEvent.key === 'Enter') {
                        keyEvent.currentTarget.blur();
                      }
                    }}
                    className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-emerald-700 focus:outline-none"
                  />
                  <span className="ml-0.5 font-mono text-xs text-slate-500">%</span>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                step={0.1}
                value={currentPercentage}
                onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                  handleSliderChange(sliderItem.key, Number(changeEvent.target.value))
                }
                className="mt-1.5 h-2 w-full cursor-pointer accent-emerald-600"
              />
              <p className="text-xs text-slate-400">{sliderItem.helperText}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
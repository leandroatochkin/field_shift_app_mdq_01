/**
 * @file simulator.ts
 * @brief Motor puro de simulación agro-hidrológica multicampo con perturbación climática, química edáfica e incertidumbre.
 */

import { CROPS, SOIL_RETENTION_FACTOR } from './crops';
import { type RotationStrategy } from './strategies';
import {
  type ClimateScenarioPerturbation,
  type ClimateYear,
  type CropSpec,
  type FarmerPriorities,
  type FieldLot,
  type StrategyEvaluation,
  type UncertaintyBand,
} from './types';

/** @brief Área nativa aproximada de un píxel del satélite NASA SMAP (9 km x 9 km). */
const SMAP_PIXEL_AREA_HECTARES = 8100;

/** @brief Umbral mínimo de hectáreas del establecimiento antes de emitir alerta de resolución espacial. */
const SPATIAL_CONFIDENCE_THRESHOLD_HECTARES = 150;

/** @brief Escenario climático neutro por defecto (sin perturbación sobre la serie histórica). */
const DEFAULT_CLIMATE_PERTURBATION: ClimateScenarioPerturbation = {
  precipitationDeltaPercent: 0,
  temperatureDeltaCelsius: 0,
};

/**
 * @brief Calcula los percentiles P10, P50 y P90 a partir de una muestra de simulaciones climáticas.
 * @param sampleValues Arreglo numérico con los resultados obtenidos en cada año histórico.
 * @returns Banda de incertidumbre con escenarios adverso (P10), mediano (P50) y favorable (P90).
 */
function computeUncertaintyPercentiles(sampleValues: number[]): UncertaintyBand {
  if (sampleValues.length === 0) {
    return { p10: 0, p50: 0, p90: 0 };
  }

  const sortedSamples = [...sampleValues].sort(
    (firstValue, secondValue) => firstValue - secondValue
  );

  const pickQuantile = (quantileRatio: number): number => {
    const targetIndex = Math.min(
      sortedSamples.length - 1,
      Math.floor(sortedSamples.length * quantileRatio)
    );
    return sortedSamples[targetIndex];
  };

  return {
    p10: Math.round(pickQuantile(0.1)),
    p50: Math.round(pickQuantile(0.5)),
    p90: Math.round(pickQuantile(0.9)),
  };
}

/**
 * @brief Aplica los deslizadores de escenario climático ("What-If") sobre un año histórico real.
 * @param historicalRecord Registro climático base de NASA POWER.
 * @param perturbation Variación porcentual de lluvia e incremento térmico en °C.
 * @returns Registro climático perturbado listo para simular sensibilidad al cambio climático.
 */
function applyClimatePerturbation(
  historicalRecord: ClimateYear,
  perturbation: ClimateScenarioPerturbation
): ClimateYear {
  const precipitationMultiplier = 1 + perturbation.precipitationDeltaPercent / 100;
  const perturbedPrecipMm = Math.max(
    50,
    Math.round(historicalRecord.growingSeasonPrecipMm * precipitationMultiplier)
  );

  // Cada +1°C desplaza la cola superior térmica sumando ~4.5 días adicionales > 34°C
  const extraHeatStressDays = Math.round(perturbation.temperatureDeltaCelsius * 4.5);
  const perturbedHeatDays = Math.max(0, historicalRecord.heatStressDays + extraHeatStressDays);

  // El calentamiento reduce levemente la frecuencia de heladas tardías/tempranas
  const reducedFrostDays = Math.round(perturbation.temperatureDeltaCelsius * 2);
  const perturbedFrostDays = Math.max(0, historicalRecord.frostRiskDays - reducedFrostDays);

  return {
    ...historicalRecord,
    growingSeasonPrecipMm: perturbedPrecipMm,
    heatStressDays: perturbedHeatDays,
    frostRiskDays: perturbedFrostDays,
  };
}

/**
 * @brief Calcula la proporción mensual (Ene–Dic) de superficie del establecimiento sin cobertura viva.
 * @param fieldLots Lotes que integran el establecimiento.
 * @param lotAssignments Secuencia de cultivos asignada a cada lote.
 * @param totalAreaHa Superficie total del establecimiento en hectáreas.
 * @returns Arreglo de 12 números (0 a 1) indicando exposición de suelo desnudo por mes.
 */
function computeMonthlyBareSoilProfile(
  fieldLots: FieldLot[],
  lotAssignments: Record<string, string[]>,
  totalAreaHa: number
): number[] {
  const calendarMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  return calendarMonths.map((monthNumber) => {
    let bareAreaAccumulatorHa = 0;

    fieldLots.forEach((currentLot) => {
      const assignedSequence = lotAssignments[currentLot.id] ?? [];
      if (assignedSequence.length === 0) {
        bareAreaAccumulatorHa += currentLot.areaHa;
        return;
      }

      const uncoveredYearsCount = assignedSequence.filter((cropId) => {
        const cropSpec = CROPS[cropId];
        return !cropSpec || !cropSpec.activeMonths.includes(monthNumber);
      }).length;

      const bareFractionInLot = uncoveredYearsCount / assignedSequence.length;
      bareAreaAccumulatorHa += currentLot.areaHa * bareFractionInLot;
    });

    return Number((bareAreaAccumulatorHa / (totalAreaHa || 1)).toFixed(2));
  });
}

/**
 * @brief Calcula el factor de ajuste por química edáfica local (Fósforo y pH) cuando está disponible.
 * @param fieldLot Lote evaluado con sus posibles datos de laboratorio.
 * @param currentCrop Especificación del cultivo activo en la campaña.
 * @returns Multiplicador agronómico (1.0 si no hay restricciones o si no se cargaron datos).
 */
function computeSoilChemistryMultiplier(
  fieldLot: FieldLot,
  currentCrop: CropSpec
): number {
  const labData = fieldLot.soilLabData;
  if (!labData) {
    return 1.0;
  }

  let chemistryMultiplier = 1.0;

  // Restricción por Fósforo disponible bajo (< 15 ppm Bray-1)
  if (typeof labData.phosphorusPpm === 'number' && labData.phosphorusPpm < 15) {
    const isHighPhosphorusDemand =
      currentCrop.family === 'legume' ||
      currentCrop.family === 'cover' ||
      currentCrop.id === 'wheat';
    chemistryMultiplier *= isHighPhosphorusDemand ? 0.85 : 0.92;
  }

  // Restricción por pH fuera de rango neutro (6.0 - 7.5)
  if (typeof labData.phLevel === 'number') {
    if (
      labData.phLevel < 5.6 &&
      (currentCrop.family === 'legume' || currentCrop.family === 'cover')
    ) {
      chemistryMultiplier *= 0.84;
    } else if (labData.phLevel > 7.8 && currentCrop.id === 'corn') {
      chemistryMultiplier *= 0.85;
    }
  }

  return chemistryMultiplier;
}

/**
 * @brief Resultado de auditar los datos químicos locales (Fósforo y pH) de toda la cartera de lotes.
 */
interface PortfolioChemistryAudit {
  chemistryAlerts: string[];
  missingLabMessage: string;
  hasLowPhosphorusLot: boolean;
  hasAcidicLot: boolean;
}

/**
 * @brief Inspecciona los análisis de laboratorio cargados en cada lote y genera alertas agronómicas.
 * @param fieldLots Lotes que integran el establecimiento multicampo.
 * @returns Alertas de deficiencia/toxicidad química y estado de cobertura de muestreo.
 */
function auditPortfolioSoilChemistry(fieldLots: FieldLot[]): PortfolioChemistryAudit {
  const chemistryAlerts: string[] = [];
  const lotsMissingLabData: string[] = [];
  let hasLowPhosphorusLot = false;
  let hasAcidicLot = false;

  fieldLots.forEach((currentLot) => {
    const phosphorusPpm = currentLot.soilLabData?.phosphorusPpm;
    const phLevel = currentLot.soilLabData?.phLevel;

    const isMissingPhosphorus = typeof phosphorusPpm !== 'number';
    const isMissingPh = typeof phLevel !== 'number';

    if (isMissingPhosphorus || isMissingPh) {
      const missingFieldsLabel =
        isMissingPhosphorus && isMissingPh
          ? 'Fósforo y pH'
          : isMissingPhosphorus
            ? 'Fósforo'
            : 'pH';
      lotsMissingLabData.push(`${currentLot.name} (${missingFieldsLabel})`);
    }

    if (typeof phosphorusPpm === 'number' && phosphorusPpm < 15) {
      hasLowPhosphorusLot = true;
      chemistryAlerts.push(
        `Déficit crítico de Fósforo en ${currentLot.name} (${phosphorusPpm} ppm < 15 ppm umbral): penaliza nodulación de leguminosas/vicia (-15%) y rinde de trigo (-15%).`
      );
    }

    if (typeof phLevel === 'number') {
      if (phLevel < 5.6) {
        hasAcidicLot = true;
        chemistryAlerts.push(
          `Acidez edáfica en ${currentLot.name} (pH ${phLevel} < 5.6): inhibe fijación biológica de nitrógeno en soja y vicia (-16%).`
        );
      } else if (phLevel > 7.8) {
        chemistryAlerts.push(
          `Alcalinidad edáfica en ${currentLot.name} (pH ${phLevel} > 7.8): reduce disponibilidad de micronutrientes en maíz (-15%).`
        );
      }
    }
  });

  const missingLabMessage =
    lotsMissingLabData.length === 0
      ? 'Calibración química completa: todos los lotes tienen Fósforo y pH cargados localmente.'
      : `Sin dato satelital de Fósforo/pH en: ${lotsMissingLabData.join(', ')} (el modelo asume rango neutro por defecto).`;

  return {
    chemistryAlerts,
    missingLabMessage,
    hasLowPhosphorusLot,
    hasAcidicLot,
  };
}

/**
 * @brief Resultado biofísico y económico de simular un lote individual durante una campaña.
 */
interface SingleLotYearOutcome {
  waterBalanceMm: number;
  soilHealthDelta: number;
  marginTotalUsd: number;
}

/**
 * @brief Simula el balance hídrico, térmico, químico, nutricional y económico de un lote en una campaña.
 * @param fieldLot Lote agrícola evaluado.
 * @param currentCropId Identificador del cultivo sembrado en la campaña actual.
 * @param previousCropId Identificador del cultivo antecesor inmediato (null si no existe).
 * @param climateRecord Registro meteorológico anual (histórico o perturbado).
 * @param carryOverMoistureMm Humedad inicial disponible en el perfil del suelo (mm).
 * @returns Métricas resultantes del lote para esa campaña.
 * @remarks Incorpora penalización por monocultivo (Crookston et al., 1991), estrés térmico >34°C (FAO-56) y restricciones por Fósforo/pH.
 */
function simulateSingleLotYear(
  fieldLot: FieldLot,
  currentCropId: string,
  previousCropId: string | null,
  climateRecord: ClimateYear,
  carryOverMoistureMm: number
): SingleLotYearOutcome {
  const currentCrop = CROPS[currentCropId];
  const previousCrop = previousCropId ? CROPS[previousCropId] : null;
  const soilRetentionFactor = SOIL_RETENTION_FACTOR[fieldLot.soilType];

  const effectivePrecipitationMm = climateRecord.growingSeasonPrecipMm * soilRetentionFactor;
  const totalAvailableWaterMm = effectivePrecipitationMm + carryOverMoistureMm;
  const waterSatisfactionRatio = Math.min(
    1.1,
    Math.max(0.25, totalAvailableWaterMm / currentCrop.waterDemandMm)
  );

  const residualMoistureMm = Math.max(
    20,
    (totalAvailableWaterMm - currentCrop.waterDemandMm * Math.min(1, waterSatisfactionRatio)) *
      (0.5 + currentCrop.stubbleCoverScore * 0.3)
  );

  const monoculturePenalty =
    previousCrop !== null && previousCrop.family === currentCrop.family ? 0.85 : 1.0;

  const biologicalNitrogenBonus =
    previousCrop !== null &&
    previousCrop.nitrogenBalanceKg > 20 &&
    currentCrop.nitrogenBalanceKg < 0
      ? 1.12
      : 1.0;

  const heatStressPenalty =
    climateRecord.heatStressDays > 12
      ? 1 - (1 - currentCrop.heatToleranceScore) * 0.35
      : 1.0;

  const frostStressPenalty =
    climateRecord.frostRiskDays > 5
      ? 1 - currentCrop.frostSensitivityScore * 0.18
      : 1.0;

  const chemistryMultiplier = computeSoilChemistryMultiplier(fieldLot, currentCrop);

  const combinedYieldMultiplier =
    waterSatisfactionRatio *
    monoculturePenalty *
    biologicalNitrogenBonus *
    heatStressPenalty *
    frostStressPenalty *
    chemistryMultiplier;

  const netMarginPerHectareUsd =
    currentCrop.grossMarginUsdHa > 0
      ? currentCrop.grossMarginUsdHa * combinedYieldMultiplier
      : currentCrop.grossMarginUsdHa;

  const soilHealthDelta =
    (currentCrop.stubbleCoverScore - 0.5) * 10 + currentCrop.nitrogenBalanceKg * 0.05;

  return {
    waterBalanceMm: Math.round(residualMoistureMm),
    soilHealthDelta,
    marginTotalUsd: netMarginPerHectareUsd * fieldLot.areaHa,
  };
}

/**
 * @brief Evalúa estrategias de rotación sobre toda la cartera de lotes bajo escenarios climáticos y químicos.
 * @param fieldLots Lista de lotes que conforman el establecimiento multicampo.
 * @param climateHistory Serie histórica de campañas climáticas de NASA POWER.
 * @param strategies Estrategias de rotación candidatas a comparar.
 * @param priorities Ponderación de objetivos definida por el agricultor.
 * @param scenarioPerturbation Perturbación opcional de lluvia y temperatura ("What-If").
 * @param horizonYears Horizonte temporal de proyección en años (por defecto 4 campañas).
 * @returns Evaluaciones completas con trayectorias P10/P50/P90, cobertura mensual, alertas químicas y vacíos de información.
 */
export function evaluatePortfolioStrategies(
  fieldLots: FieldLot[],
  climateHistory: ClimateYear[],
  strategies: RotationStrategy[],
  priorities: FarmerPriorities,
  scenarioPerturbation: ClimateScenarioPerturbation = DEFAULT_CLIMATE_PERTURBATION,
  horizonYears = 4
): StrategyEvaluation[] {
  const totalEstablishmentAreaHa = fieldLots.reduce(
    (areaAccumulator, currentLot) => areaAccumulator + currentLot.areaHa,
    0
  );

  const perturbedClimateSeries = climateHistory.map((historicalYear) =>
    applyClimatePerturbation(historicalYear, scenarioPerturbation)
  );

  const spatialUncertaintyWarning =
    totalEstablishmentAreaHa < SPATIAL_CONFIDENCE_THRESHOLD_HECTARES
      ? `Incertidumbre espacial: los lotes suman ${totalEstablishmentAreaHa} ha frente a píxeles NASA SMAP de ~${SMAP_PIXEL_AREA_HECTARES} ha y grilla NASA POWER de ~50 km. Validar humedad y heladas en lomas y bajos.`
      : null;

  const chemistryAudit = auditPortfolioSoilChemistry(fieldLots);

  const rawStrategyEvaluations = strategies.map((strategy) => {
    const lotAssignments: Record<string, string[]> = {};

    fieldLots.forEach((currentLot) => {
      lotAssignments[currentLot.id] = strategy.generateLotSequence(currentLot, horizonYears);
    });

    const monthlyBareSoilRisk = computeMonthlyBareSoilProfile(
      fieldLots,
      lotAssignments,
      totalEstablishmentAreaHa
    );

    const yearlyTrajectory = Array.from({ length: horizonYears }, (_unusedItem, yearIndex) => {
      const waterSamples: number[] = [];
      const soilSamples: number[] = [];
      const marginSamples: number[] = [];

      perturbedClimateSeries.forEach((climateRecord) => {
        let weightedPortfolioWater = 0;
        let weightedPortfolioSoil = 0;
        let totalPortfolioMarginUsd = 0;

        fieldLots.forEach((currentLot) => {
          const assignedSequence = lotAssignments[currentLot.id];
          const activeCropId = assignedSequence[yearIndex];
          const antecedentCropId =
            yearIndex > 0
              ? assignedSequence[yearIndex - 1]
              : currentLot.currentRotation[currentLot.currentRotation.length - 1] ?? null;

          const lotOutcome = simulateSingleLotYear(
            currentLot,
            activeCropId,
            antecedentCropId,
            climateRecord,
            currentLot.initialMoistureMm
          );

          const areaWeight = currentLot.areaHa / (totalEstablishmentAreaHa || 1);
          weightedPortfolioWater += lotOutcome.waterBalanceMm * areaWeight;
          weightedPortfolioSoil += lotOutcome.soilHealthDelta * areaWeight;
          totalPortfolioMarginUsd += lotOutcome.marginTotalUsd;
        });

        waterSamples.push(weightedPortfolioWater);
        soilSamples.push(weightedPortfolioSoil);
        marginSamples.push(totalPortfolioMarginUsd);
      });

      return {
        yearOffset: yearIndex + 1,
        waterBalance: computeUncertaintyPercentiles(waterSamples),
        soilOrganicDelta: computeUncertaintyPercentiles(soilSamples),
        grossMarginTotalUsd: computeUncertaintyPercentiles(marginSamples),
      };
    });

    return {
      strategyId: strategy.id,
      strategyName: strategy.name,
      description: strategy.description,
      lotAssignments,
      yearlyTrajectory,
      monthlyBareSoilRisk,
      spatialUncertaintyWarning,
    };
  });

  const baselineEvaluation = rawStrategyEvaluations[0];

  return rawStrategyEvaluations.map((evaluation) => {
    const finalYearMetrics = evaluation.yearlyTrajectory[evaluation.yearlyTrajectory.length - 1];
    const baselineFinalMetrics =
      baselineEvaluation.yearlyTrajectory[baselineEvaluation.yearlyTrajectory.length - 1];

    const normalizedWaterScore = Math.min(100, Math.max(0, finalYearMetrics.waterBalance.p50));
    const normalizedSoilScore = Math.min(
      100,
      Math.max(0, 50 + finalYearMetrics.soilOrganicDelta.p50 * 4)
    );
    const medianMarginPerHa =
      finalYearMetrics.grossMarginTotalUsd.p50 / (totalEstablishmentAreaHa || 1);
    const normalizedMarginScore = Math.min(100, Math.max(0, (medianMarginPerHa / 500) * 100));

    const weightedScore = Math.round(
      normalizedWaterScore * priorities.waterStability +
        normalizedSoilScore * priorities.soilHealth +
        normalizedMarginScore * priorities.economicMargin
    );

    const pros: string[] = [];
    const cons: string[] = [];
    const informationGaps: string[] = [
      chemistryAudit.missingLabMessage,
      'El modelo no detecta compactación subsuperficial ni banco local de malezas resistentes (requiere recorrida a campo).',
    ];

    if (chemistryAudit.hasLowPhosphorusLot) {
      cons.push(
        'Requiere fertilización fosfatada de reposición en lotes con < 15 ppm para sostener el rinde de leguminosas y trigo.'
      );
    }

    if (chemistryAudit.hasAcidicLot) {
      cons.push(
        'La acidez detectada (pH < 5.6) limita la fijación de nitrógeno; evaluar encalado o cultivos tolerantes.'
      );
    }

    const highBareMonthsCount = evaluation.monthlyBareSoilRisk.filter(
      (bareFraction) => bareFraction >= 0.6
    ).length;

    if (evaluation.strategyId === baselineEvaluation.strategyId) {
      pros.push('Sin curva de aprendizaje ni cambios en logística o maquinaria actual.');
      cons.push(
        `Alta exposición en años secos/heladas (P10 cae a USD ${finalYearMetrics.grossMarginTotalUsd.p10.toLocaleString()}).`
      );
      if (highBareMonthsCount >= 5) {
        cons.push(
          `Deja el suelo descubierto ${highBareMonthsCount} meses al año, elevando el riesgo de erosión y evaporación.`
        );
      }
    } else {
      const floorProtectionDeltaUsd =
        finalYearMetrics.grossMarginTotalUsd.p10 - baselineFinalMetrics.grossMarginTotalUsd.p10;
      const ceilingSacrificeDeltaUsd =
        finalYearMetrics.grossMarginTotalUsd.p90 - baselineFinalMetrics.grossMarginTotalUsd.p90;
      const soilImprovementDelta =
        finalYearMetrics.soilOrganicDelta.p50 - baselineFinalMetrics.soilOrganicDelta.p50;

      if (floorProtectionDeltaUsd > 0) {
        pros.push(
          `Protege el piso en años adversos: +USD ${floorProtectionDeltaUsd.toLocaleString()} en percentil P10.`
        );
      }
      if (soilImprovementDelta > 0) {
        pros.push(
          `Mejora cobertura y balance estructural de suelo (+${soilImprovementDelta} pts vs. línea base).`
        );
      }
      if (ceilingSacrificeDeltaUsd < 0) {
        cons.push(
          `Resigna techo de ganancia en años muy húmedos (USD ${Math.abs(ceilingSacrificeDeltaUsd).toLocaleString()} menos en P90).`
        );
      }

      const usesCoverCrops = Object.values(evaluation.lotAssignments).some((sequence) =>
        sequence.includes('vetch_rye')
      );
      if (usesCoverCrops) {
        cons.push('Requiere inversión directa en cultivos de servicio sin cosecha comercial.');
        informationGaps.push(
          'Definir fecha exacta de secado/rolado de Vicia + Centeno según pronóstico local para no consumir agua del maíz siguiente.'
        );
      }
    }

    return {
      ...evaluation,
      weightedScore,
      pros,
      cons,
      informationGaps,
      soilChemistryAlerts: chemistryAudit.chemistryAlerts,
    };
  });
}
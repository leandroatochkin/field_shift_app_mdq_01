/**
 * @file simulator.ts
 * @brief Motor puro de simulación agro-hidrológica multicampo con cuantificación de incertidumbre.
 */

import { CROPS, SOIL_RETENTION_FACTOR } from './crops';
import { type RotationStrategy } from './strategies';
import {
  type ClimateYear,
  type FarmerPriorities,
  type FieldLot,
  type StrategyEvaluation,
  type UncertaintyBand,
} from './types';

/** @brief Área nativa aproximada de un píxel del satélite NASA SMAP (9 km x 9 km). */
const SMAP_PIXEL_AREA_HECTARES = 8100;

/** @brief Umbral mínimo de hectáreas del establecimiento antes de emitir alerta de resolución espacial. */
const SPATIAL_CONFIDENCE_THRESHOLD_HECTARES = 150;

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
 * @brief Resultado biofísico y económico de simular un lote individual durante una campaña.
 */
interface SingleLotYearOutcome {
  waterBalanceMm: number;
  soilHealthDelta: number;
  marginTotalUsd: number;
}

/**
 * @brief Simula el balance hídrico, nutricional y económico de un lote para un año climático específico.
 * @param fieldLot Lote agrícola evaluado.
 * @param currentCropId Identificador del cultivo sembrado en la campaña actual.
 * @param previousCropId Identificador del cultivo antecesor inmediato (null si no existe).
 * @param climateRecord Registro meteorológico anual proveniente de NASA POWER.
 * @param carryOverMoistureMm Humedad inicial disponible en el perfil del suelo (mm).
 * @returns Métricas resultantes del lote para esa campaña.
 * @remarks Incorpora penalización por monocultivo (Crookston et al., 1991) y estrés térmico >34°C (FAO-56).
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

  const combinedYieldMultiplier =
    waterSatisfactionRatio * monoculturePenalty * biologicalNitrogenBonus * heatStressPenalty;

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
 * @brief Evalúa un conjunto de estrategias de rotación sobre toda la cartera de lotes del establecimiento.
 * @param fieldLots Lista de lotes que conforman el establecimiento multicampo.
 * @param climateHistory Serie histórica de campañas climáticas de NASA POWER.
 * @param strategies Estrategias de rotación candidatas a comparar.
 * @param priorities Ponderación de objetivos definida por el agricultor.
 * @param horizonYears Horizonte temporal de proyección en años (por defecto 4 campañas).
 * @returns Evaluaciones completas con trayectorias P10/P50/P90, puntaje ponderado y trade-offs.
 */
export function evaluatePortfolioStrategies(
  fieldLots: FieldLot[],
  climateHistory: ClimateYear[],
  strategies: RotationStrategy[],
  priorities: FarmerPriorities,
  horizonYears = 4
): StrategyEvaluation[] {
  const totalEstablishmentAreaHa = fieldLots.reduce(
    (areaAccumulator, currentLot) => areaAccumulator + currentLot.areaHa,
    0
  );

  const spatialUncertaintyWarning =
    totalEstablishmentAreaHa < SPATIAL_CONFIDENCE_THRESHOLD_HECTARES
      ? `Incertidumbre espacial: los lotes suman ${totalEstablishmentAreaHa} ha frente a píxeles NASA SMAP de ~${SMAP_PIXEL_AREA_HECTARES} ha. Validar humedad en lomas y bajos.`
      : null;

  const rawStrategyEvaluations = strategies.map((strategy) => {
    const lotAssignments: Record<string, string[]> = {};

    fieldLots.forEach((currentLot) => {
      lotAssignments[currentLot.id] = strategy.generateLotSequence(currentLot, horizonYears);
    });

    const yearlyTrajectory = Array.from({ length: horizonYears }, (_unusedItem, yearIndex) => {
      const waterSamples: number[] = [];
      const soilSamples: number[] = [];
      const marginSamples: number[] = [];

      climateHistory.forEach((climateRecord) => {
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

    if (evaluation.strategyId === baselineEvaluation.strategyId) {
      pros.push('Sin curva de aprendizaje ni cambios en logística o maquinaria actual.');
      cons.push(
        `Alta exposición en años secos (P10 cae a USD ${finalYearMetrics.grossMarginTotalUsd.p10.toLocaleString()}).`
      );
    } else {
      const floorProtectionDeltaUsd =
        finalYearMetrics.grossMarginTotalUsd.p10 - baselineFinalMetrics.grossMarginTotalUsd.p10;
      const ceilingSacrificeDeltaUsd =
        finalYearMetrics.grossMarginTotalUsd.p90 - baselineFinalMetrics.grossMarginTotalUsd.p90;
      const soilImprovementDelta =
        finalYearMetrics.soilOrganicDelta.p50 - baselineFinalMetrics.soilOrganicDelta.p50;

      if (floorProtectionDeltaUsd > 0) {
        pros.push(
          `Protege el piso en años secos: +USD ${floorProtectionDeltaUsd.toLocaleString()} en percentil P10.`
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
      }
    }

    return {
      ...evaluation,
      weightedScore,
      pros,
      cons,
    };
  });
}
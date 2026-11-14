/**
 * @file simulator.ts
 * @brief Pure multi-field agro-hydrological simulation engine with climate perturbation, soil chemistry, and uncertainty.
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

/** @brief Approximate native footprint of a NASA SMAP pixel (9 km x 9 km). */
const SMAP_PIXEL_AREA_HECTARES = 8100;

/** @brief Minimum farm area threshold before emitting a sub-pixel spatial uncertainty warning. */
const SPATIAL_CONFIDENCE_THRESHOLD_HECTARES = 150;

/** @brief Default neutral climate scenario (no perturbation applied to historical NASA series). */
const DEFAULT_CLIMATE_PERTURBATION: ClimateScenarioPerturbation = {
  precipitationDeltaPercent: 0,
  temperatureDeltaCelsius: 0,
};

/**
 * @brief Computes P10, P50, and P90 percentiles from an array of historical climate simulation outcomes.
 * @param sampleValues Numeric array of outcomes obtained across historical seasons.
 * @returns Uncertainty band containing downside (P10), median (P50), and upside (P90) scenarios.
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
 * @brief Applies interactive "What-If" climate scenario sliders to a real historical NASA POWER season.
 * @param historicalRecord Baseline NASA POWER annual climate record.
 * @param perturbation Percentage precipitation delta and temperature warming in °C.
 * @returns Perturbed climate record for sensitivity testing.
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

  const extraHeatStressDays = Math.round(perturbation.temperatureDeltaCelsius * 4.5);
  const perturbedHeatDays = Math.max(0, historicalRecord.heatStressDays + extraHeatStressDays);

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
 * @brief Computes the monthly fraction (Jan–Dec) of farm area left without active living cover.
 * @param fieldLots Parcels composing the farm portfolio.
 * @param lotAssignments Assigned crop sequences per parcel.
 * @param totalAreaHa Total farm area in hectares.
 * @returns Array of 12 ratios (0 to 1) indicating bare soil exposure per month.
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
 * @brief Computes a yield multiplier from local soil chemistry data (Phosphorus and pH) when provided.
 * @param fieldLot Evaluated parcel with optional laboratory test values.
 * @param currentCrop Active crop specification for the simulated season.
 * @returns Agronomic multiplier (1.0 when optimal or when no lab data was entered).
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

  if (typeof labData.phosphorusPpm === 'number' && labData.phosphorusPpm < 15) {
    const isHighPhosphorusDemand =
      currentCrop.family === 'legume' ||
      currentCrop.family === 'cover' ||
      currentCrop.id === 'wheat';
    chemistryMultiplier *= isHighPhosphorusDemand ? 0.85 : 0.92;
  }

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
 * @brief Result of auditing local soil chemistry inputs (Phosphorus and pH) across the farm portfolio.
 */
interface PortfolioChemistryAudit {
  chemistryAlerts: string[];
  missingLabMessage: string;
  hasLowPhosphorusLot: boolean;
  hasAcidicLot: boolean;
}

/**
 * @brief Inspects optional soil lab records across all parcels and generates agronomic warnings.
 * @param fieldLots Parcels composing the multi-field portfolio.
 * @returns Nutrient/pH alerts and sampling coverage status.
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
          ? 'Phosphorus & pH'
          : isMissingPhosphorus
            ? 'Phosphorus'
            : 'pH';
      lotsMissingLabData.push(`${currentLot.name} (${missingFieldsLabel})`);
    }

    if (typeof phosphorusPpm === 'number' && phosphorusPpm < 15) {
      hasLowPhosphorusLot = true;
      chemistryAlerts.push(
        `Critical Phosphorus deficit in ${currentLot.name} (${phosphorusPpm} ppm < 15 ppm threshold): penalizes legume/vetch nodulation (-15%) and wheat yield (-15%).`
      );
    }

    if (typeof phLevel === 'number') {
      if (phLevel < 5.6) {
        hasAcidicLot = true;
        chemistryAlerts.push(
          `Soil acidity in ${currentLot.name} (pH ${phLevel} < 5.6): inhibits biological nitrogen fixation in soybean and vetch (-16%).`
        );
      } else if (phLevel > 7.8) {
        chemistryAlerts.push(
          `Soil alkalinity in ${currentLot.name} (pH ${phLevel} > 7.8): reduces micronutrient availability in corn (-15%).`
        );
      }
    }
  });

  const missingLabMessage =
    lotsMissingLabData.length === 0
      ? 'Local chemistry calibrated: all parcels include ground-truthed Phosphorus and pH values.'
      : `No satellite data for Phosphorus/pH in: ${lotsMissingLabData.join(', ')} (model assumes neutral baseline range).`;

  return {
    chemistryAlerts,
    missingLabMessage,
    hasLowPhosphorusLot,
    hasAcidicLot,
  };
}

/**
 * @brief Biophysical and economic outcome of simulating a single parcel over one season.
 */
interface SingleLotYearOutcome {
  waterBalanceMm: number;
  soilHealthDelta: number;
  marginTotalUsd: number;
}

/**
 * @brief Simulates water balance, thermal/frost stress, soil chemistry, and gross margin for one parcel-year.
 * @param fieldLot Evaluated agricultural parcel.
 * @param currentCropId Active crop identifier for the season.
 * @param previousCropId Preceding crop identifier (null if unavailable).
 * @param climateRecord Annual weather forcing record (historical or perturbed).
 * @param carryOverMoistureMm Initial root-zone soil moisture (mm).
 * @returns Resulting parcel metrics for that season.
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
 * @brief Evaluates candidate rotation strategies across a multi-field portfolio under climate uncertainty.
 * @param fieldLots List of parcels composing the farm portfolio.
 * @param climateHistory Historical NASA POWER climate series.
 * @param strategies Candidate rotation strategies to compare.
 * @param priorities Farmer objective weights.
 * @param scenarioPerturbation Optional "What-If" precipitation and temperature perturbation.
 * @param horizonYears Projection horizon in years (defaults to 4 seasons).
 * @returns Full strategy evaluations with P10/P50/P90 trajectories, monthly bare soil, and information gaps.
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
      ? `Spatial scale uncertainty: parcels total ${totalEstablishmentAreaHa} ha vs. ~${SMAP_PIXEL_AREA_HECTARES} ha NASA SMAP pixels and ~50 km NASA POWER grid cells. Validate moisture and frost risk across local ridges and lowlands.`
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
      'Satellites cannot detect subsurface soil compaction or local herbicide-resistant weed seedbanks (field scouting required).',
    ];

    if (chemistryAudit.hasLowPhosphorusLot) {
      cons.push(
        'Requires starter phosphorus replenishment on parcels below 15 ppm to sustain legume and wheat yields.'
      );
    }

    if (chemistryAudit.hasAcidicLot) {
      cons.push(
        'Detected soil acidity (pH < 5.6) limits biological nitrogen fixation; evaluate agricultural liming or tolerant species.'
      );
    }

    const highBareMonthsCount = evaluation.monthlyBareSoilRisk.filter(
      (bareFraction) => bareFraction >= 0.6
    ).length;

    if (evaluation.strategyId === baselineEvaluation.strategyId) {
      pros.push('Zero learning curve and no changes to current machinery or logistics.');
      cons.push(
        `High downside exposure in drought/frost years (P10 drops to USD ${finalYearMetrics.grossMarginTotalUsd.p10.toLocaleString()}).`
      );
      if (highBareMonthsCount >= 5) {
        cons.push(
          `Leaves soil uncovered for ${highBareMonthsCount} months per year, increasing erosion and evaporation risk.`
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
          `Protects downside floor in adverse seasons: +USD ${floorProtectionDeltaUsd.toLocaleString()} at P10.`
        );
      }
      if (soilImprovementDelta > 0) {
        pros.push(
          `Improves residue cover and structural soil balance (+${soilImprovementDelta} pts vs. baseline).`
        );
      }
      if (ceilingSacrificeDeltaUsd < 0) {
        cons.push(
          `Trades off upside ceiling in very wet seasons (USD ${Math.abs(ceilingSacrificeDeltaUsd).toLocaleString()} less at P90).`
        );
      }

      const usesCoverCrops = Object.values(evaluation.lotAssignments).some((sequence) =>
        sequence.includes('vetch_rye')
      );
      if (usesCoverCrops) {
        cons.push('Requires upfront seed/termination investment in non-harvested cover crops.');
        informationGaps.push(
          'Calibrate exact Vetch + Rye termination date against local short-term forecast to avoid depleting moisture for following corn.'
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
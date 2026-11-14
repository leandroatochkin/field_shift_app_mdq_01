/**
 * @file crops.ts
 * @brief Parametric agronomic catalog of commercial and cover crops calibrated with FAO-56 coefficients.
 */

import { type CropSpec, type SoilType } from './types';

/** @brief Effective rainfall retention multiplier by soil texture. */
export const SOIL_RETENTION_FACTOR: Record<SoilType, number> = {
  sandy: 0.68,
  loam: 0.92,
  clay: 0.85,
  degraded: 0.62,
};

/** @brief Crop catalog with seasonal water demand, nitrogen balance, stress tolerance, and active months. */
export const CROPS: Record<string, CropSpec> = {
  soybean: {
    id: 'soybean',
    name: 'Soybean',
    family: 'legume',
    waterDemandMm: 480,
    nitrogenBalanceKg: 35,
    stubbleCoverScore: 0.35,
    heatToleranceScore: 0.65,
    frostSensitivityScore: 0.85,
    grossMarginUsdHa: 410,
    activeMonths: [11, 12, 1, 2, 3, 4],
  },
  corn: {
    id: 'corn',
    name: 'Corn',
    family: 'cereal',
    waterDemandMm: 580,
    nitrogenBalanceKg: -85,
    stubbleCoverScore: 0.85,
    heatToleranceScore: 0.55,
    frostSensitivityScore: 0.8,
    grossMarginUsdHa: 520,
    activeMonths: [10, 11, 12, 1, 2, 3],
  },
  wheat: {
    id: 'wheat',
    name: 'Wheat',
    family: 'cereal',
    waterDemandMm: 360,
    nitrogenBalanceKg: -55,
    stubbleCoverScore: 0.78,
    heatToleranceScore: 0.75,
    frostSensitivityScore: 0.35,
    grossMarginUsdHa: 310,
    activeMonths: [6, 7, 8, 9, 10, 11],
  },
  sunflower: {
    id: 'sunflower',
    name: 'Sunflower',
    family: 'oilseed',
    waterDemandMm: 410,
    nitrogenBalanceKg: -45,
    stubbleCoverScore: 0.45,
    heatToleranceScore: 0.88,
    frostSensitivityScore: 0.6,
    grossMarginUsdHa: 380,
    activeMonths: [10, 11, 12, 1, 2, 3],
  },
  sorghum: {
    id: 'sorghum',
    name: 'Grain Sorghum',
    family: 'cereal',
    waterDemandMm: 370,
    nitrogenBalanceKg: -60,
    stubbleCoverScore: 0.82,
    heatToleranceScore: 0.92,
    frostSensitivityScore: 0.75,
    grossMarginUsdHa: 340,
    activeMonths: [11, 12, 1, 2, 3, 4],
  },
  vetch_rye: {
    id: 'vetch_rye',
    name: 'Vetch + Rye (Cover)',
    family: 'cover',
    waterDemandMm: 210,
    nitrogenBalanceKg: 75,
    stubbleCoverScore: 0.95,
    heatToleranceScore: 0.85,
    frostSensitivityScore: 0.2,
    grossMarginUsdHa: -95,
    activeMonths: [4, 5, 6, 7, 8, 9],
  },
};
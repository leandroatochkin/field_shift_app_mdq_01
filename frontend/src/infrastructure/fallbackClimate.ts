/**
 * @file fallbackClimate.ts
 * @brief Serie histórica climática de respaldo (15 años) con métricas de heladas y humedad radicular.
 */

import { type ClimateYear } from '../domain/types';

/**
 * @brief Registro histórico de referencia (2011–2025) para continuidad offline.
 */
export const FALLBACK_CLIMATE_HISTORY: ClimateYear[] = [
  { year: 2011, growingSeasonPrecipMm: 510, heatStressDays: 7, frostRiskDays: 4, meanRootZoneMoistureMm: 96 },
  { year: 2012, growingSeasonPrecipMm: 340, heatStressDays: 16, frostRiskDays: 6, meanRootZoneMoistureMm: 64 },
  { year: 2013, growingSeasonPrecipMm: 590, heatStressDays: 5, frostRiskDays: 3, meanRootZoneMoistureMm: 108 },
  { year: 2014, growingSeasonPrecipMm: 640, heatStressDays: 4, frostRiskDays: 2, meanRootZoneMoistureMm: 116 },
  { year: 2015, growingSeasonPrecipMm: 560, heatStressDays: 6, frostRiskDays: 4, meanRootZoneMoistureMm: 102 },
  { year: 2016, growingSeasonPrecipMm: 495, heatStressDays: 8, frostRiskDays: 5, meanRootZoneMoistureMm: 91 },
  { year: 2017, growingSeasonPrecipMm: 615, heatStressDays: 5, frostRiskDays: 3, meanRootZoneMoistureMm: 112 },
  { year: 2018, growingSeasonPrecipMm: 310, heatStressDays: 18, frostRiskDays: 7, meanRootZoneMoistureMm: 58 },
  { year: 2019, growingSeasonPrecipMm: 530, heatStressDays: 7, frostRiskDays: 4, meanRootZoneMoistureMm: 98 },
  { year: 2020, growingSeasonPrecipMm: 410, heatStressDays: 13, frostRiskDays: 6, meanRootZoneMoistureMm: 76 },
  { year: 2021, growingSeasonPrecipMm: 375, heatStressDays: 15, frostRiskDays: 5, meanRootZoneMoistureMm: 71 },
  { year: 2022, growingSeasonPrecipMm: 295, heatStressDays: 19, frostRiskDays: 8, meanRootZoneMoistureMm: 55 },
  { year: 2023, growingSeasonPrecipMm: 480, heatStressDays: 11, frostRiskDays: 4, meanRootZoneMoistureMm: 89 },
  { year: 2024, growingSeasonPrecipMm: 575, heatStressDays: 6, frostRiskDays: 3, meanRootZoneMoistureMm: 105 },
  { year: 2025, growingSeasonPrecipMm: 540, heatStressDays: 7, frostRiskDays: 4, meanRootZoneMoistureMm: 99 },
];
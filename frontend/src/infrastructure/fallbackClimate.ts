/**
 * @file fallbackClimate.ts
 * @brief Serie histórica climática de respaldo (15 años) para garantizar continuidad offline.
 */

import { type ClimateYear } from '../domain/types';

/**
 * @brief Registro histórico de referencia (2011–2025) representativo de la región pampeana.
 * @remarks Incluye campañas secas severas (2012, 2018, 2022) para preservar la dispersión P10–P90.
 */
export const FALLBACK_CLIMATE_HISTORY: ClimateYear[] = [
  { year: 2011, growingSeasonPrecipMm: 510, heatStressDays: 7 },
  { year: 2012, growingSeasonPrecipMm: 340, heatStressDays: 16 },
  { year: 2013, growingSeasonPrecipMm: 590, heatStressDays: 5 },
  { year: 2014, growingSeasonPrecipMm: 640, heatStressDays: 4 },
  { year: 2015, growingSeasonPrecipMm: 560, heatStressDays: 6 },
  { year: 2016, growingSeasonPrecipMm: 495, heatStressDays: 8 },
  { year: 2017, growingSeasonPrecipMm: 615, heatStressDays: 5 },
  { year: 2018, growingSeasonPrecipMm: 310, heatStressDays: 18 },
  { year: 2019, growingSeasonPrecipMm: 530, heatStressDays: 7 },
  { year: 2020, growingSeasonPrecipMm: 410, heatStressDays: 13 },
  { year: 2021, growingSeasonPrecipMm: 375, heatStressDays: 15 },
  { year: 2022, growingSeasonPrecipMm: 295, heatStressDays: 19 },
  { year: 2023, growingSeasonPrecipMm: 480, heatStressDays: 11 },
  { year: 2024, growingSeasonPrecipMm: 575, heatStressDays: 6 },
  { year: 2025, growingSeasonPrecipMm: 540, heatStressDays: 7 },
];
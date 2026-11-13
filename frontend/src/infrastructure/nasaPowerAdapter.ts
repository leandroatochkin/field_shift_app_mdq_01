/**
 * @file nasaPowerAdapter.ts
 * @brief Adaptador HTTP para consumir series diarias de NASA POWER API con fallback automático.
 */

import { type ClimateYear } from '../domain/types';
import { FALLBACK_CLIMATE_HISTORY } from './fallbackClimate';

/** @brief Endpoint base de series temporales diarias de NASA POWER (comunidad Agroclimatología). */
const NASA_POWER_DAILY_ENDPOINT = 'https://power.larc.nasa.gov/api/temporal/daily/point';

/** @brief Tiempo máximo de espera antes de conmutar al respaldo local (ms). */
const REQUEST_TIMEOUT_MS = 4500;

/** @brief Valor centinela utilizado por NASA POWER para indicar datos faltantes. */
const NASA_MISSING_DATA_SENTINEL = -999;

/** @brief Umbral de temperatura máxima diaria (°C) que induce estrés térmico en floración. */
const HEAT_STRESS_THRESHOLD_CELSIUS = 34;

/** @brief Cantidad mínima de campañas válidas requeridas para aceptar la respuesta remota. */
const MINIMUM_VALID_YEARS = 5;

/**
 * @brief Origen efectivo de los datos climáticos devueltos al dominio.
 */
export type ClimateDataSource = 'NASA_POWER_LIVE' | 'CACHED_FALLBACK';

/**
 * @brief Resultado estructurado de la consulta climática histórica.
 */
export interface ClimateHistoryResult {
  data: ClimateYear[];
  source: ClimateDataSource;
}

/**
 * @brief Estructura parcial esperada desde el JSON de NASA POWER API.
 */
interface NasaPowerApiResponse {
  properties?: {
    parameter?: {
      PRECTOTCORR?: Record<string, number>;
      T2M_MAX?: Record<string, number>;
    };
  };
}

/**
 * @brief Convierte los diccionarios diarios de NASA POWER en métricas anuales de campaña estival.
 * @param dailyPrecipitationMap Mapa fecha (YYYYMMDD) -> precipitación corregida (mm/día).
 * @param dailyMaxTempMap Mapa fecha (YYYYMMDD) -> temperatura máxima a 2 metros (°C).
 * @returns Arreglo de años climáticos listos para el motor de simulación.
 */
function parseNasaPowerPayload(
  dailyPrecipitationMap: Record<string, number>,
  dailyMaxTempMap: Record<string, number>
): ClimateYear[] {
  const yearlyAccumulator = new Map<number, { accumulatedPrecipMm: number; heatDaysCount: number }>();

  Object.entries(dailyPrecipitationMap).forEach(([dateKey, precipitationMm]) => {
    if (precipitationMm <= NASA_MISSING_DATA_SENTINEL || precipitationMm < 0) {
      return;
    }

    const calendarYear = Number(dateKey.slice(0, 4));
    const calendarMonth = Number(dateKey.slice(4, 6));

    // Ventana crítica de cultivos estivales en hemisferio sur (Octubre a Marzo)
    const isSummerGrowingSeason = calendarMonth >= 10 || calendarMonth <= 3;
    if (!isSummerGrowingSeason) {
      return;
    }

    const currentStats = yearlyAccumulator.get(calendarYear) ?? {
      accumulatedPrecipMm: 0,
      heatDaysCount: 0,
    };

    currentStats.accumulatedPrecipMm += precipitationMm;

    const maxTempCelsius = dailyMaxTempMap[dateKey];
    if (
      typeof maxTempCelsius === 'number' &&
      maxTempCelsius > NASA_MISSING_DATA_SENTINEL &&
      maxTempCelsius > HEAT_STRESS_THRESHOLD_CELSIUS
    ) {
      currentStats.heatDaysCount += 1;
    }

    yearlyAccumulator.set(calendarYear, currentStats);
  });

  return Array.from(yearlyAccumulator.entries())
    .map(([yearNumber, annualStats]) => ({
      year: yearNumber,
      growingSeasonPrecipMm: Math.round(annualStats.accumulatedPrecipMm),
      heatStressDays: annualStats.heatDaysCount,
    }))
    .sort((firstYear, secondYear) => firstYear.year - secondYear.year);
}

/**
 * @brief Obtiene el historial climático de 15 años desde NASA POWER para una coordenada dada.
 * @param latitude Latitud en grados decimales (ej. -37.98).
 * @param longitude Longitud en grados decimales (ej. -57.85).
 * @returns Promesa con los años climáticos y la etiqueta de origen (en vivo o fallback).
 */
export async function fetchNasaClimateHistory(
  latitude: number,
  longitude: number
): Promise<ClimateHistoryResult> {
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MS);

  const queryParams = new URLSearchParams({
    parameters: 'PRECTOTCORR,T2M_MAX',
    community: 'AG',
    longitude: String(longitude),
    latitude: String(latitude),
    start: '20110101',
    end: '20251231',
    format: 'JSON',
  });

  try {
    const httpResponse = await fetch(`${NASA_POWER_DAILY_ENDPOINT}?${queryParams.toString()}`, {
      signal: abortController.signal,
    });
    clearTimeout(timeoutHandle);

    if (!httpResponse.ok) {
      return { data: FALLBACK_CLIMATE_HISTORY, source: 'CACHED_FALLBACK' };
    }

    const rawPayload = (await httpResponse.json()) as NasaPowerApiResponse;
    const dailyPrecipitation = rawPayload.properties?.parameter?.PRECTOTCORR;
    const dailyMaxTemp = rawPayload.properties?.parameter?.T2M_MAX;

    if (!dailyPrecipitation || !dailyMaxTemp) {
      return { data: FALLBACK_CLIMATE_HISTORY, source: 'CACHED_FALLBACK' };
    }

    const parsedClimateYears = parseNasaPowerPayload(dailyPrecipitation, dailyMaxTemp);

    if (parsedClimateYears.length < MINIMUM_VALID_YEARS) {
      return { data: FALLBACK_CLIMATE_HISTORY, source: 'CACHED_FALLBACK' };
    }

    return {
      data: parsedClimateYears,
      source: 'NASA_POWER_LIVE',
    };
  } catch {
    clearTimeout(timeoutHandle);
    return {
      data: FALLBACK_CLIMATE_HISTORY,
      source: 'CACHED_FALLBACK',
    };
  }
}
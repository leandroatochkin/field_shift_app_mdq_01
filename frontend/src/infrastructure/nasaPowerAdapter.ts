/**
 * @file nasaPowerAdapter.ts
 * @brief Adaptador HTTP para consumir NASA POWER (lluvia, máximas, heladas y humedad radicular).
 */

import { type ClimateYear } from '../domain/types';
import { FALLBACK_CLIMATE_HISTORY } from './fallbackClimate';

/** @brief Endpoint base de series temporales diarias de NASA POWER (Agroclimatología). */
const NASA_POWER_DAILY_ENDPOINT = 'https://power.larc.nasa.gov/api/temporal/daily/point';

/** @brief Tiempo máximo de espera antes de conmutar al respaldo local (ms). */
const REQUEST_TIMEOUT_MS = 5000;

/** @brief Valor centinela utilizado por NASA POWER para datos faltantes. */
const NASA_MISSING_DATA_SENTINEL = -999;

/** @brief Umbral de temperatura máxima diaria (°C) que induce estrés térmico reproductivo. */
const HEAT_STRESS_THRESHOLD_CELSIUS = 34;

/** @brief Umbral de temperatura mínima diaria (°C) asociado a riesgo de helada agronómica. */
const FROST_RISK_THRESHOLD_CELSIUS = 2;

/** @brief Capacidad de agua útil de referencia del perfil radicular (mm) para escalar GWETROOT. */
const ROOT_ZONE_CAPACITY_MM = 150;

/** @brief Cantidad mínima de campañas válidas requeridas para aceptar la respuesta remota. */
const MINIMUM_VALID_YEARS = 5;

/**
 * @brief Origen efectivo de los datos climáticos devueltos al dominio.
 */
export type ClimateDataSource = 'NASA_POWER_LIVE' | 'CACHED_FALLBACK';

/**
 * @brief Resultado estructurado de la consulta climática histórica y radicular.
 */
export interface ClimateHistoryResult {
  data: ClimateYear[];
  source: ClimateDataSource;
  estimatedRootZoneMoistureMm: number;
}

/**
 * @brief Estructura esperada desde el JSON de NASA POWER API.
 */
interface NasaPowerApiResponse {
  properties?: {
    parameter?: {
      PRECTOTCORR?: Record<string, number>;
      T2M_MAX?: Record<string, number>;
      T2M_MIN?: Record<string, number>;
      GWETROOT?: Record<string, number>;
    };
  };
}

/**
 * @brief Acumulador interno por año calendario durante el parseo de series diarias.
 */
interface AnnualClimateAccumulator {
  accumulatedPrecipMm: number;
  heatDaysCount: number;
  frostDaysCount: number;
  rootWetnessSum: number;
  rootWetnessSamples: number;
}

/**
 * @brief Calcula el promedio histórico de humedad radicular (mm) a partir de una serie anual.
 * @param climateSeries Arreglo de años climáticos procesados.
 * @returns Humedad radicular media redondeada en milímetros.
 */
function computeMeanRootZoneMoisture(climateSeries: ClimateYear[]): number {
  if (climateSeries.length === 0) {
    return 90;
  }
  const moistureTotal = climateSeries.reduce(
    (moistureSum, yearRecord) => moistureSum + yearRecord.meanRootZoneMoistureMm,
    0
  );
  return Math.round(moistureTotal / climateSeries.length);
}

/**
 * @brief Convierte los diccionarios diarios de NASA POWER en métricas anuales de campaña.
 * @param dailyPrecipMap Mapa fecha -> precipitación corregida (mm/día).
 * @param dailyMaxTempMap Mapa fecha -> temperatura máxima a 2 m (°C).
 * @param dailyMinTempMap Mapa fecha -> temperatura mínima a 2 m (°C).
 * @param dailyRootWetnessMap Mapa fecha -> fracción de humedad radicular GWETROOT (0..1).
 * @returns Serie anual ordenada cronológicamente.
 */
function parseNasaPowerPayload(
  dailyPrecipMap: Record<string, number>,
  dailyMaxTempMap: Record<string, number>,
  dailyMinTempMap: Record<string, number>,
  dailyRootWetnessMap: Record<string, number>
): ClimateYear[] {
  const yearlyAccumulator = new Map<number, AnnualClimateAccumulator>();

  Object.entries(dailyPrecipMap).forEach(([dateKey, precipitationMm]) => {
    if (precipitationMm <= NASA_MISSING_DATA_SENTINEL || precipitationMm < 0) {
      return;
    }

    const calendarYear = Number(dateKey.slice(0, 4));
    const calendarMonth = Number(dateKey.slice(4, 6));

    const currentStats: AnnualClimateAccumulator = yearlyAccumulator.get(calendarYear) ?? {
      accumulatedPrecipMm: 0,
      heatDaysCount: 0,
      frostDaysCount: 0,
      rootWetnessSum: 0,
      rootWetnessSamples: 0,
    };

    // Precipitación y golpes de calor durante campaña estival (Octubre a Marzo)
    const isSummerGrowingSeason = calendarMonth >= 10 || calendarMonth <= 3;
    if (isSummerGrowingSeason) {
      currentStats.accumulatedPrecipMm += precipitationMm;

      const maxTempCelsius = dailyMaxTempMap[dateKey];
      if (
        typeof maxTempCelsius === 'number' &&
        maxTempCelsius > NASA_MISSING_DATA_SENTINEL &&
        maxTempCelsius > HEAT_STRESS_THRESHOLD_CELSIUS
      ) {
        currentStats.heatDaysCount += 1;
      }
    }

    // Riesgo de heladas tardías de primavera (Sep–Nov) y tempranas de otoño (Abr–May)
    const isFrostTransitionWindow =
      (calendarMonth >= 9 && calendarMonth <= 11) || calendarMonth === 4 || calendarMonth === 5;
    if (isFrostTransitionWindow) {
      const minTempCelsius = dailyMinTempMap[dateKey];
      if (
        typeof minTempCelsius === 'number' &&
        minTempCelsius > NASA_MISSING_DATA_SENTINEL &&
        minTempCelsius <= FROST_RISK_THRESHOLD_CELSIUS
      ) {
        currentStats.frostDaysCount += 1;
      }
    }

    // Humedad en zona radicular GWETROOT (0 a 1)
    const rootWetnessFraction = dailyRootWetnessMap[dateKey];
    if (
      typeof rootWetnessFraction === 'number' &&
      rootWetnessFraction >= 0 &&
      rootWetnessFraction <= 1
    ) {
      currentStats.rootWetnessSum += rootWetnessFraction;
      currentStats.rootWetnessSamples += 1;
    }

    yearlyAccumulator.set(calendarYear, currentStats);
  });

  return Array.from(yearlyAccumulator.entries())
    .map(([yearNumber, annualStats]) => {
      const averageWetnessRatio =
        annualStats.rootWetnessSamples > 0
          ? annualStats.rootWetnessSum / annualStats.rootWetnessSamples
          : 0.6;

      return {
        year: yearNumber,
        growingSeasonPrecipMm: Math.round(annualStats.accumulatedPrecipMm),
        heatStressDays: annualStats.heatDaysCount,
        frostRiskDays: annualStats.frostDaysCount,
        meanRootZoneMoistureMm: Math.round(averageWetnessRatio * ROOT_ZONE_CAPACITY_MM),
      };
    })
    .sort((firstYear, secondYear) => firstYear.year - secondYear.year);
}

/**
 * @brief Obtiene el historial climático y radicular de 15 años desde NASA POWER para un punto GPS.
 * @param latitude Latitud en grados decimales.
 * @param longitude Longitud en grados decimales.
 * @returns Promesa con los años climáticos, origen del dato y humedad radicular estimada.
 */
export async function fetchNasaClimateHistory(
  latitude: number,
  longitude: number
): Promise<ClimateHistoryResult> {
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MS);

  const queryParams = new URLSearchParams({
    parameters: 'PRECTOTCORR,T2M_MAX,T2M_MIN,GWETROOT',
    community: 'AG',
    longitude: String(longitude),
    latitude: String(latitude),
    start: '20110101',
    end: '20251231',
    format: 'JSON',
  });

  const fallbackMeanMoisture = computeMeanRootZoneMoisture(FALLBACK_CLIMATE_HISTORY);

  try {
    const httpResponse = await fetch(`${NASA_POWER_DAILY_ENDPOINT}?${queryParams.toString()}`, {
      signal: abortController.signal,
    });
    clearTimeout(timeoutHandle);

    if (!httpResponse.ok) {
      return {
        data: FALLBACK_CLIMATE_HISTORY,
        source: 'CACHED_FALLBACK',
        estimatedRootZoneMoistureMm: fallbackMeanMoisture,
      };
    }

    const rawPayload = (await httpResponse.json()) as NasaPowerApiResponse;
    const parameterBlock = rawPayload.properties?.parameter;

    if (
      !parameterBlock?.PRECTOTCORR ||
      !parameterBlock?.T2M_MAX ||
      !parameterBlock?.T2M_MIN ||
      !parameterBlock?.GWETROOT
    ) {
      return {
        data: FALLBACK_CLIMATE_HISTORY,
        source: 'CACHED_FALLBACK',
        estimatedRootZoneMoistureMm: fallbackMeanMoisture,
      };
    }

    const parsedClimateYears = parseNasaPowerPayload(
      parameterBlock.PRECTOTCORR,
      parameterBlock.T2M_MAX,
      parameterBlock.T2M_MIN,
      parameterBlock.GWETROOT
    );

    if (parsedClimateYears.length < MINIMUM_VALID_YEARS) {
      return {
        data: FALLBACK_CLIMATE_HISTORY,
        source: 'CACHED_FALLBACK',
        estimatedRootZoneMoistureMm: fallbackMeanMoisture,
      };
    }

    return {
      data: parsedClimateYears,
      source: 'NASA_POWER_LIVE',
      estimatedRootZoneMoistureMm: computeMeanRootZoneMoisture(parsedClimateYears),
    };
  } catch {
    clearTimeout(timeoutHandle);
    return {
      data: FALLBACK_CLIMATE_HISTORY,
      source: 'CACHED_FALLBACK',
      estimatedRootZoneMoistureMm: fallbackMeanMoisture,
    };
  }
}
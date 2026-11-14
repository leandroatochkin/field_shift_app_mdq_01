/**
 * @file types.ts
 * @brief Contratos de datos centrales del dominio agro-hidrológico y soporte a decisiones.
 */

export type SoilType = 'sandy' | 'loam' | 'clay' | 'degraded';
export type CropFamily = 'grass' | 'legume' | 'broadleaf' | 'cover' | 'cereal' | 'oilseed';

/**
 * @brief Especificación agronómica y ecofisiológica de un cultivo o consorcio de servicio.
 */
export interface CropSpec {
  id: string;
  name: string;
  family: CropFamily;
  waterDemandMm: number;        // Consumo hídrico en ciclo crítico (mm)
  nitrogenBalanceKg: number;    // Negativo = extrae N; Positivo = fija N atmosférico (kg/ha)
  stubbleCoverScore: number;    // 0 a 1 (protección contra erosión y evaporación)
  grossMarginUsdHa: number;     // Margen bruto base en año neutro (USD/ha)
  heatToleranceScore: number;   // 0 a 1 (resiliencia a golpes de calor > 34°C)
  frostSensitivityScore: number; // 0 a 1 (susceptibilidad a heladas tardías/tempranas <= 2°C)
  activeMonths: number[];       // Meses calendario (1..12) con cobertura vegetal viva en el lote
}

/**
 * @brief Representa una parcela individual dentro de la cartera multicampo del productor.
 */
export interface FieldLot {
  id: string;
  name: string;
  areaHa: number;
  soilType: SoilType;
  initialMoistureMm: number;
  currentRotation: string[];
  coordinates: [number, number];
  rotationDeg?: number;
}

/**
 * @brief Resumen meteorológico anual extraído de series diarias de NASA POWER.
 */
export interface ClimateYear {
  year: number;
  growingSeasonPrecipMm: number;  // Lluvia acumulada en campaña estival (PRECTOTCORR)
  heatStressDays: number;         // Días con T2M_MAX > 34°C en ventana reproductiva
  frostRiskDays: number;          // Días con T2M_MIN <= 2°C en ventanas críticas de implantación/llenado
  meanRootZoneMoistureMm: number; // Humedad radicular estimada desde GWETROOT (mm equivalentes)
}

/**
 * @brief Ponderación de objetivos definida por el agricultor (suma normalizada = 1.0).
 */
export interface FarmerPriorities {
  waterStability: number;
  soilHealth: number;
  economicMargin: number;
}

/**
 * @brief Perturbación climática interactiva ("What-If") aplicada sobre la serie histórica.
 */
export interface ClimateScenarioPerturbation {
  precipitationDeltaPercent: number; // Rango: -30% a +20%
  temperatureDeltaCelsius: number;   // Rango: 0.0°C a +3.0°C
}

/**
 * @brief Banda de dispersión estadística basada en percentiles históricos.
 */
export interface UncertaintyBand {
  p10: number; // Escenario adverso (sequía / estrés extremo)
  p50: number; // Mediana esperada
  p90: number; // Escenario favorable
}

/**
 * @brief Resultado integral de simular y auditar una estrategia de rotación multicampo.
 */
export interface StrategyEvaluation {
  strategyId: string;
  strategyName: string;
  description: string;
  lotAssignments: Record<string, string[]>;
  yearlyTrajectory: {
    yearOffset: number;
    waterBalance: UncertaintyBand;
    soilOrganicDelta: UncertaintyBand;
    grossMarginTotalUsd: UncertaintyBand;
  }[];
  monthlyBareSoilRisk: number[];
  weightedScore: number;
  pros: string[];
  cons: string[];
  informationGaps: string[];
  soilChemistryAlerts: string[];
  spatialUncertaintyWarning: string | null;
}

/**
 * @brief Datos opcionales provenientes de análisis químico de suelo en laboratorio.
 */
export interface SoilLabAnalysis {
  phosphorusPpm?: number; // Fósforo extractable Bray-1 (ppm)
  phLevel?: number;       // Acidez/alcalinidad en escala 4.0 a 9.5
}

/**
 * @brief Representa una parcela individual dentro de la cartera multicampo del productor.
 */
export interface FieldLot {
  id: string;
  name: string;
  areaHa: number;
  soilType: SoilType;
  initialMoistureMm: number;
  currentRotation: string[];
  coordinates: [number, number];
  rotationDeg?: number;
  soilLabData?: SoilLabAnalysis;
}

/**
 * @brief Agro-climatic preset region with geographic center and representative default parcels.
 */
export interface AgriculturalRegion {
  id: string;
  name: string;
  coordinates: [number, number];
  defaultLots: FieldLot[];
}
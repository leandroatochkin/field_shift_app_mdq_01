export type SoilType = 'sandy' | 'loam' | 'clay' | 'degraded';
export type CropFamily = 'grass' | 'legume' | 'broadleaf' | 'cover';

export interface CropSpec {
  id: string;
  name: string;
  family: CropFamily;
  waterDemandMm: number;      // Consumo hídrico en ciclo crítico (mm)
  nitrogenBalanceKg: number;  // Negativo = extrae N; Positivo = fija N atmosférico
  stubbleCoverScore: number;  // 0 a 1 (protección contra erosión y evaporación)
  grossMarginUsdHa: number;   // Margen bruto base en año neutro (USD/ha)
  heatToleranceScore: number; // 0 a 1 (resiliencia a golpes de calor)
}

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

export interface ClimateYear {
  year: number;
  growingSeasonPrecipMm: number; // Lluvia acumulada en campaña (NASA POWER PRECTOTCORR)
  heatStressDays: number;        // Días > 34°C en floración (NASA POWER T2M_MAX)
}

export interface FarmerPriorities {
  waterStability: number; // 0 a 1
  soilHealth: number;     // 0 a 1
  economicMargin: number; // 0 a 1
}

export interface UncertaintyBand {
  p10: number; // Escenario adverso (año seco / estrés térmico)
  p50: number; // Mediana esperada
  p90: number; // Escenario favorable (año húmedo)
}

export interface StrategyEvaluation {
  strategyId: string;
  strategyName: string;
  description: string;
  lotAssignments: Record<string, string[]>; // lotId -> secuencia recomendada de cultivos
  yearlyTrajectory: {
    yearOffset: number;
    waterBalance: UncertaintyBand;
    soilOrganicDelta: UncertaintyBand;
    grossMarginTotalUsd: UncertaintyBand;
  }[];
  weightedScore: number;
  pros: string[];
  cons: string[];
  spatialUncertaintyWarning: string | null;
}
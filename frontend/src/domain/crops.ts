import { type CropSpec, type SoilType } from './types';

export const CROPS: Record<string, CropSpec> = {
  soybean: {
    id: 'soybean',
    name: 'Soja',
    family: 'legume',
    waterDemandMm: 450,
    nitrogenBalanceKg: 15,
    stubbleCoverScore: 0.35,
    grossMarginUsdHa: 420,
    heatToleranceScore: 0.65,
  },
  corn: {
    id: 'corn',
    name: 'Maíz',
    family: 'grass',
    waterDemandMm: 580,
    nitrogenBalanceKg: -110,
    stubbleCoverScore: 0.85,
    grossMarginUsdHa: 540,
    heatToleranceScore: 0.50,
  },
  wheat: {
    id: 'wheat',
    name: 'Trigo',
    family: 'grass',
    waterDemandMm: 340,
    nitrogenBalanceKg: -65,
    stubbleCoverScore: 0.75,
    grossMarginUsdHa: 310,
    heatToleranceScore: 0.80,
  },
  sorghum: {
    id: 'sorghum',
    name: 'Sorgo Granífero',
    family: 'grass',
    waterDemandMm: 360,
    nitrogenBalanceKg: -70,
    stubbleCoverScore: 0.80,
    grossMarginUsdHa: 350,
    heatToleranceScore: 0.90,
  },
  sunflower: {
    id: 'sunflower',
    name: 'Girasol',
    family: 'broadleaf',
    waterDemandMm: 390,
    nitrogenBalanceKg: -55,
    stubbleCoverScore: 0.45,
    grossMarginUsdHa: 380,
    heatToleranceScore: 0.85,
  },
  vetch_rye: {
    id: 'vetch_rye',
    name: 'Vicia + Centeno (Servicio)',
    family: 'cover',
    waterDemandMm: 180,
    nitrogenBalanceKg: 75,
    stubbleCoverScore: 0.95,
    grossMarginUsdHa: -90, // Costo de implantación sin cosecha directa
    heatToleranceScore: 0.90,
  },
};

export const SOIL_RETENTION_FACTOR: Record<SoilType, number> = {
  sandy: 0.55,
  loam: 0.80,
  clay: 0.72,
  degraded: 0.48,
};
/**
 * @file regions.ts
 * @brief Escenarios regionales preconfigurados con coordenadas reales y perfiles edáficos típicos.
 */

import { type FieldLot } from './types';

/**
 * @brief Define un establecimiento modelo asociado a coordenadas geográficas reales.
 */
export interface AgriculturalRegionPreset {
  id: string;
  name: string;
  climateSummary: string;
  coordinates: [number, number];
  defaultLots: FieldLot[];
}

/**
 * @brief Regiones agrícolas disponibles para demostración rápida y consulta NASA POWER.
 */
export const AGRICULTURAL_REGIONS: AgriculturalRegionPreset[] = [
  {
    id: 'southeast_pampas',
    name: 'Sudeste Bonaerense (Balcarce / Mar del Plata)',
    climateSummary: 'Subhúmedo · Loma arenosa + bajo franco profundo',
    coordinates: [-37.85, -58.25],
    defaultLots: [
      {
        id: 'lot-se-ridge',
        name: 'Lote 1 - Loma Norte',
        areaHa: 65,
        soilType: 'sandy',
        initialMoistureMm: 68,
        currentRotation: ['soybean', 'soybean', 'corn'],
        coordinates: [-37.85, -58.25],
      },
      {
        id: 'lot-se-valley',
        name: 'Lote 2 - Bajo Sur',
        areaHa: 80,
        soilType: 'loam',
        initialMoistureMm: 118,
        currentRotation: ['corn', 'soybean', 'corn'],
        coordinates: [-37.86, -58.24],
      },
    ],
  },
  {
    id: 'core_pampas',
    name: 'Zona Núcleo (Pergamino, Buenos Aires)',
    climateSummary: 'Templado húmedo · Alta presión de monocultivo estival',
    coordinates: [-33.89, -60.57],
    defaultLots: [
      {
        id: 'lot-core-east',
        name: 'Lote 1 - Cuartel Este',
        areaHa: 110,
        soilType: 'loam',
        initialMoistureMm: 125,
        currentRotation: ['soybean', 'soybean', 'soybean'],
        coordinates: [-33.89, -60.57],
      },
      {
        id: 'lot-core-west',
        name: 'Lote 2 - Cuartel Degradado',
        areaHa: 75,
        soilType: 'degraded',
        initialMoistureMm: 82,
        currentRotation: ['soybean', 'corn', 'soybean'],
        coordinates: [-33.9, -60.58],
      },
    ],
  },
  {
    id: 'semiarid_pampas',
    name: 'Región Semiárida (Anguil, La Pampa)',
    climateSummary: 'Déficit hídrico frecuente · Suelos arenosos vulnerables',
    coordinates: [-36.53, -64.01],
    defaultLots: [
      {
        id: 'lot-semi-north',
        name: 'Lote 1 - Médano Alto',
        areaHa: 140,
        soilType: 'sandy',
        initialMoistureMm: 48,
        currentRotation: ['corn', 'soybean', 'sunflower'],
        coordinates: [-36.53, -64.01],
      },
      {
        id: 'lot-semi-south',
        name: 'Lote 2 - Planicie',
        areaHa: 120,
        soilType: 'sandy',
        initialMoistureMm: 62,
        currentRotation: ['soybean', 'soybean', 'corn'],
        coordinates: [-36.54, -64.02],
      },
    ],
  },
];
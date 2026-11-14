/**
 * @file regions.ts
 * @brief Contrasting agro-climatic preset regions for rapid multi-field scenario demonstrations.
 */

import { type AgriculturalRegion } from './types';

/** @brief Preset regions with representative parcel configurations and initial SMAP moisture levels. */
export const AGRICULTURAL_REGIONS: AgriculturalRegion[] = [
  {
    id: 'subhumid_southeast',
    name: 'Southeast Pampas (Balcarce / Mar del Plata)',
    coordinates: [-37.84, -58.25],
    defaultLots: [
      {
        id: 'lot-1',
        name: 'North Ridge',
        areaHa: 65,
        soilType: 'sandy',
        initialMoistureMm: 68,
        currentRotation: ['soybean', 'soybean', 'corn'],
        coordinates: [-37.835, -58.255],
        rotationDeg: 15,
      },
      {
        id: 'lot-2',
        name: 'South Lowland',
        areaHa: 80,
        soilType: 'loam',
        initialMoistureMm: 112,
        currentRotation: ['soybean', 'corn', 'soybean'],
        coordinates: [-37.846, -58.242],
        rotationDeg: 0,
      },
    ],
  },
  {
    id: 'humid_core',
    name: 'Humid Core Zone (Pergamino)',
    coordinates: [-33.89, -60.57],
    defaultLots: [
      {
        id: 'lot-core-1',
        name: 'West Parcel',
        areaHa: 110,
        soilType: 'loam',
        initialMoistureMm: 125,
        currentRotation: ['soybean', 'soybean', 'soybean'],
        coordinates: [-33.885, -60.578],
        rotationDeg: 0,
      },
      {
        id: 'lot-core-2',
        name: 'East Parcel',
        areaHa: 95,
        soilType: 'clay',
        initialMoistureMm: 130,
        currentRotation: ['corn', 'soybean', 'soybean'],
        coordinates: [-33.895, -60.562],
        rotationDeg: 25,
      },
    ],
  },
  {
    id: 'semiarid_west',
    name: 'Semiarid Region (Anguil, La Pampa)',
    coordinates: [-36.53, -63.98],
    defaultLots: [
      {
        id: 'lot-semi-1',
        name: 'High Dune',
        areaHa: 140,
        soilType: 'sandy',
        initialMoistureMm: 54,
        currentRotation: ['sunflower', 'soybean', 'sunflower'],
        coordinates: [-36.525, -63.988],
        rotationDeg: 10,
      },
      {
        id: 'lot-semi-2',
        name: 'Caldenal Plain',
        areaHa: 160,
        soilType: 'degraded',
        initialMoistureMm: 62,
        currentRotation: ['soybean', 'sorghum', 'soybean'],
        coordinates: [-36.538, -63.972],
        rotationDeg: 0,
      },
    ],
  },
];
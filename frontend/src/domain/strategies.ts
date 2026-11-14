/**
 * @file strategies.ts
 * @brief Multi-field crop rotation strategies evaluated against baseline farmer practices.
 */

import { type FieldLot } from './types';

/**
 * @brief Contract implemented by every rotation strategy evaluated by the DSS engine.
 */
export interface RotationStrategy {
  id: string;
  name: string;
  description: string;
  generateLotSequence: (fieldLot: FieldLot, horizonYears: number) => string[];
}

/**
 * @brief Repeats the farmer's historical 3-year crop rotation cyclically as a reference baseline.
 */
export class BaselineStrategy implements RotationStrategy {
  public readonly id = 'baseline';
  public readonly name = 'Baseline (Current Rotation)';
  public readonly description =
    'Continues the current historical sequence per parcel without introducing cover crops or soil-specific adjustments.';

  public generateLotSequence(fieldLot: FieldLot, horizonYears: number): string[] {
    const basePattern =
      fieldLot.currentRotation.length > 0
        ? fieldLot.currentRotation
        : ['soybean', 'corn', 'soybean'];

    return Array.from(
      { length: horizonYears },
      (_unusedItem, yearIndex) => basePattern[yearIndex % basePattern.length]
    );
  }
}

/**
 * @brief Assigns drought- and heat-tolerant crops to sandy/degraded soils while maximizing deep loam potential.
 */
export class WaterResilientStrategy implements RotationStrategy {
  public readonly id = 'water_resilient';
  public readonly name = 'Water-Resilient Rotation';
  public readonly description =
    'Matches crop water demand to parcel soil texture: sorghum and sunflower on ridges, corn and wheat on deep loams.';

  public generateLotSequence(fieldLot: FieldLot, horizonYears: number): string[] {
    const isLowRetentionSoil =
      fieldLot.soilType === 'sandy' || fieldLot.soilType === 'degraded';

    const adaptiveSequence = isLowRetentionSoil
      ? ['sorghum', 'sunflower', 'wheat', 'soybean']
      : ['corn', 'soybean', 'wheat', 'sunflower'];

    return Array.from(
      { length: horizonYears },
      (_unusedItem, yearIndex) => adaptiveSequence[yearIndex % adaptiveSequence.length]
    );
  }
}

/**
 * @brief Integrates winter legume-grass cover crops to eliminate bare soil windows and fix biological nitrogen.
 */
export class RegenerativeStrategy implements RotationStrategy {
  public readonly id = 'regenerative';
  public readonly name = 'Regenerative & Soil Cover';
  public readonly description =
    'Introduces Vetch + Rye cover crops before extractive cereals to build protective residue, fix nitrogen, and prevent erosion.';

  public generateLotSequence(fieldLot: FieldLot, horizonYears: number): string[] {
    const isLowRetentionSoil =
      fieldLot.soilType === 'sandy' || fieldLot.soilType === 'degraded';

    const regenerativeSequence = isLowRetentionSoil
      ? ['vetch_rye', 'sorghum', 'sunflower', 'wheat']
      : ['vetch_rye', 'corn', 'soybean', 'wheat'];

    return Array.from(
      { length: horizonYears },
      (_unusedItem, yearIndex) => regenerativeSequence[yearIndex % regenerativeSequence.length]
    );
  }
}
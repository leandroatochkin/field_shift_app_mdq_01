import { type FieldLot } from './types';

export interface RotationStrategy {
  id: string;
  name: string;
  description: string;
  generateLotSequence(lot: FieldLot, horizonYears: number): string[];
}

export class BaselineStrategy implements RotationStrategy {
  id = 'baseline';
  name = 'Rotación Actual (Línea Base)';
  description = 'Mantiene el esquema histórico declarado por el productor en cada lote.';

  generateLotSequence(lot: FieldLot, horizonYears: number): string[] {
    const seq: string[] = [];
    for (let i = 0; i < horizonYears; i++) {
      seq.push(lot.currentRotation[i % lot.currentRotation.length] || 'soybean');
    }
    return seq;
  }
}

export class WaterResilientStrategy implements RotationStrategy {
  id = 'water_resilient';
  name = 'Resiliencia Hídrica (Bajo Riesgo)';
  description = 'Asigna cultivos rústicos en lomas/suelos arenosos y reserva gramíneas exigentes para lotes con mejor perfil hídrico.';

  generateLotSequence(lot: FieldLot, horizonYears: number): string[] {
    const isFragile = lot.soilType === 'sandy' || lot.soilType === 'degraded' || lot.initialMoistureMm < 90;
    const template = isFragile
      ? ['sorghum', 'sunflower', 'wheat']
      : ['wheat', 'soybean', 'corn'];

    return Array.from({ length: horizonYears }, (_, i) => template[i % template.length]);
  }
}

export class RegenerativeStrategy implements RotationStrategy {
  id = 'regenerative';
  name = 'Regenerativa y Balance de Carbono';
  description = 'Alterna familias botánicas e incorpora cultivos de servicio para fijar nitrógeno y eliminar suelo desnudo.';

  generateLotSequence(lot: FieldLot, horizonYears: number): string[] {
    const template = lot.soilType === 'degraded'
      ? ['vetch_rye', 'corn', 'soybean']
      : ['wheat', 'vetch_rye', 'corn'];

    return Array.from({ length: horizonYears }, (_, i) => template[i % template.length]);
  }
}
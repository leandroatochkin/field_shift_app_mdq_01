/**
 * @file simulationHistoryRepository.ts
 * @brief Repositorio desacoplado para persistir y recuperar snapshots de simulaciones agronómicas.
 * @remarks Implementado sobre localStorage para el frontend; reemplazable por llamadas REST/SQL sin tocar la UI.
 */

import {
  type ClimateScenarioPerturbation,
  type FarmerPriorities,
  type FieldLot,
  type StrategyEvaluation,
} from '../domain/types';

/**
 * @brief Registro completo e inmutable de una simulación guardada por el usuario.
 */
export interface SavedSimulationRecord {
  id: string;
  title: string;
  createdAtIso: string;
  regionId: string;
  regionName: string;
  viewportCenter: [number, number];
  fieldLots: FieldLot[];
  priorities: FarmerPriorities;
  climatePerturbation: ClimateScenarioPerturbation;
  evaluations: StrategyEvaluation[];
  chosenStrategyId: string;
}

/** @brief Clave de almacenamiento local para el historial de simulaciones del MVP. */
const STORAGE_KEY = 'fieldshift_dss_simulation_history_v1';

/** @brief Límite máximo de simulaciones retenidas localmente para evitar saturar el navegador. */
const MAX_STORED_SIMULATIONS = 25;

/**
 * @brief Recupera todas las simulaciones guardadas ordenadas de la más reciente a la más antigua.
 * @returns Promesa con el listado de registros históricos disponibles.
 */
export async function listSavedSimulations(): Promise<SavedSimulationRecord[]> {
  try {
    const rawSerialized = window.localStorage.getItem(STORAGE_KEY);
    if (!rawSerialized) {
      return [];
    }
    const parsedRecords = JSON.parse(rawSerialized) as SavedSimulationRecord[];
    return Array.isArray(parsedRecords) ? parsedRecords : [];
  } catch {
    return [];
  }
}

/**
 * @brief Persiste un nuevo snapshot de simulación junto con la estrategia elegida por el productor.
 * @param payload Datos de entrada, resultados proyectados y estrategia seleccionada.
 * @returns Promesa con el registro creado (incluyendo ID único y marca temporal ISO).
 */
export async function saveSimulationSnapshot(
  payload: Omit<SavedSimulationRecord, 'id' | 'createdAtIso'>
): Promise<SavedSimulationRecord> {
  const existingRecords = await listSavedSimulations();

  const newRecord: SavedSimulationRecord = {
    ...payload,
    id: `sim-${Date.now()}`,
    createdAtIso: new Date().toISOString(),
  };

  // Clonado profundo para garantizar inmutabilidad del snapshot histórico
  const immutableSnapshot = JSON.parse(JSON.stringify(newRecord)) as SavedSimulationRecord;
  const updatedHistory = [immutableSnapshot, ...existingRecords].slice(0, MAX_STORED_SIMULATIONS);

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));
  return immutableSnapshot;
}

/**
 * @brief Elimina un registro puntual del historial de simulaciones por su identificador.
 * @param simulationId Identificador único del registro a remover.
 */
export async function deleteSavedSimulation(simulationId: string): Promise<void> {
  const existingRecords = await listSavedSimulations();
  const filteredRecords = existingRecords.filter(
    (candidateRecord) => candidateRecord.id !== simulationId
  );
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filteredRecords));
}
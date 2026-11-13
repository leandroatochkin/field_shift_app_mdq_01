/**
 * @file App.tsx
 * @brief Orquestador principal de la aplicación de soporte a decisiones agronómicas multicampo.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ClimateScenarioControls } from './components/ClimateScenarioControls';
import { DssDashboard } from './components/DssDashboard';
import { FieldMap } from './components/FieldMap';
import { MethodologyModal } from './components/MethodologyModal';
import { PrioritySliders } from './components/PrioritySliders';
import { AGRICULTURAL_REGIONS } from './domain/regions';
import { evaluatePortfolioStrategies } from './domain/simulator';
import {
  BaselineStrategy,
  RegenerativeStrategy,
  WaterResilientStrategy,
} from './domain/strategies';
import {
  type ClimateScenarioPerturbation,
  type ClimateYear,
  type FarmerPriorities,
  type FieldLot,
} from './domain/types';
import {
  type ClimateDataSource,
  fetchNasaClimateHistory,
} from './infrastructure/nasaPowerAdapter';

/**
 * @brief Estado climático resuelto asociado a la coordenada que originó la consulta.
 */
interface LoadedClimateState {
  coordinatesKey: string;
  history: ClimateYear[];
  source: ClimateDataSource;
  estimatedRootZoneMoistureMm: number;
}

/**
 * @brief Componente raíz que conecta NASA POWER, el mapa satelital y el motor DSS.
 * @returns Interfaz completa de la herramienta.
 */
export const App: React.FC = () => {
  const initialRegion = AGRICULTURAL_REGIONS[0];

  const [selectedRegionId, setSelectedRegionId] = useState<string>(initialRegion.id);
  const [viewportCenter, setViewportCenter] = useState<[number, number]>(initialRegion.coordinates);
  const [activeClimateCoordinates, setActiveClimateCoordinates] = useState<[number, number]>(
    initialRegion.coordinates
  );
  const [fieldLots, setFieldLots] = useState<FieldLot[]>(initialRegion.defaultLots);
  const [selectedLotId, setSelectedLotId] = useState<string>(initialRegion.defaultLots[0].id);
  const [priorities, setPriorities] = useState<FarmerPriorities>({
    waterStability: 0.4,
    soilHealth: 0.35,
    economicMargin: 0.25,
  });
  const [climatePerturbation, setClimatePerturbation] = useState<ClimateScenarioPerturbation>({
    precipitationDeltaPercent: 0,
    temperatureDeltaCelsius: 0,
  });

  const [loadedClimate, setLoadedClimate] = useState<LoadedClimateState | null>(null);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState<boolean>(false);

  const [activeLatitude, activeLongitude] = activeClimateCoordinates;
  const activeCoordinatesKey = `${activeLatitude},${activeLongitude}`;
  const isFetchingClimate = loadedClimate?.coordinatesKey !== activeCoordinatesKey;

  useEffect(() => {
    let isCurrentRequest = true;
    const [targetLatitude, targetLongitude] = activeClimateCoordinates;
    const requestCoordinatesKey = `${targetLatitude},${targetLongitude}`;

    fetchNasaClimateHistory(targetLatitude, targetLongitude).then((climateResponse) => {
      if (!isCurrentRequest) return;
      setLoadedClimate({
        coordinatesKey: requestCoordinatesKey,
        history: climateResponse.data,
        source: climateResponse.source,
        estimatedRootZoneMoistureMm: climateResponse.estimatedRootZoneMoistureMm,
      });
    });

    return () => {
      isCurrentRequest = false;
    };
  }, [activeClimateCoordinates]);

  const dataSourceLabel = isFetchingClimate
    ? `Consultando NASA POWER (${activeLatitude}, ${activeLongitude})...`
    : loadedClimate.source === 'NASA_POWER_LIVE'
      ? `NASA POWER En Vivo (${activeLatitude}, ${activeLongitude})`
      : 'Serie Histórica NASA Cacheada (Offline Safe)';

  const nasaRootZoneMoistureMm = loadedClimate?.estimatedRootZoneMoistureMm ?? 90;

  const strategyInstances = useMemo(
    () => [new BaselineStrategy(), new WaterResilientStrategy(), new RegenerativeStrategy()],
    []
  );

  const strategyEvaluations = useMemo(() => {
    const climateHistory = loadedClimate?.history ?? [];
    if (climateHistory.length === 0) return [];
    return evaluatePortfolioStrategies(
      fieldLots,
      climateHistory,
      strategyInstances,
      priorities,
      climatePerturbation
    );
  }, [fieldLots, loadedClimate, strategyInstances, priorities, climatePerturbation]);

  const handleRegionChange = (newRegionId: string): void => {
    const chosenRegion = AGRICULTURAL_REGIONS.find(
      (candidateRegion) => candidateRegion.id === newRegionId
    );
    if (!chosenRegion) return;

    const clonedLots = chosenRegion.defaultLots.map((lotTemplate) => ({
      ...lotTemplate,
      currentRotation: [...lotTemplate.currentRotation],
    }));

    setSelectedRegionId(chosenRegion.id);
    setViewportCenter(chosenRegion.coordinates);
    setActiveClimateCoordinates(chosenRegion.coordinates);
    setFieldLots(clonedLots);
    setSelectedLotId(clonedLots[0].id);
  };

  const handleUpdateLot = (updatedLot: FieldLot): void => {
    setFieldLots((previousLots) =>
      previousLots.map((lotItem) => (lotItem.id === updatedLot.id ? updatedLot : lotItem))
    );
  };

  /**
 * @brief Elimina un lote de la cartera multicampo manteniendo al menos una parcela activa.
 * @param lotIdToRemove Identificador del lote a quitar.
 */
const handleDeleteLot = (lotIdToRemove: string): void => {
  if (fieldLots.length <= 1) return;

  const remainingLots = fieldLots.filter((lotItem) => lotItem.id !== lotIdToRemove);
  setFieldLots(remainingLots);

  if (selectedLotId === lotIdToRemove) {
    setSelectedLotId(remainingLots[0].id);
  }
};

  const handleAddLotAtCoordinates = (clickedCoordinates: [number, number]): void => {
    const nextLotNumber = fieldLots.length + 1;
    const createdLot: FieldLot = {
      id: `lot-sat-${Date.now()}`,
      name: `Lote ${nextLotNumber} - Satélite`,
      areaHa: 70,
      soilType: 'loam',
      initialMoistureMm: nasaRootZoneMoistureMm,
      currentRotation: ['soybean', 'corn', 'soybean'],
      coordinates: clickedCoordinates,
      rotationDeg: 0,
    };

    setFieldLots((previousLots) => [...previousLots, createdLot]);
    setSelectedLotId(createdLot.id);
    setActiveClimateCoordinates(clickedCoordinates);
  };

  const handleMoveActiveLotToCoordinates = (clickedCoordinates: [number, number]): void => {
    setFieldLots((previousLots) =>
      previousLots.map((lotItem) =>
        lotItem.id === selectedLotId ? { ...lotItem, coordinates: clickedCoordinates } : lotItem
      )
    );
    setActiveClimateCoordinates(clickedCoordinates);
  };

  const handleApplyNasaMoistureToLots = (): void => {
    setFieldLots((previousLots) =>
      previousLots.map((lotItem) => ({
        ...lotItem,
        initialMoistureMm: nasaRootZoneMoistureMm,
      }))
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 text-slate-900 md:p-6">
      <header className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            FieldShift DSS · Planificador Multicampo con Datos NASA
          </h1>
          <p className="text-xs text-slate-600">
            Evaluación de rotaciones bajo variabilidad climática histórica (SMAP + NASA POWER)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Seleccionar región agrícola"
            value={selectedRegionId}
            onChange={(changeEvent: React.ChangeEvent<HTMLSelectElement>) =>
              handleRegionChange(changeEvent.target.value)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm"
          >
            {AGRICULTURAL_REGIONS.map((regionOption) => (
              <option key={regionOption.id} value={regionOption.id}>
                {regionOption.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIsMethodologyOpen(true)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Metodología y Ciencia
          </button>

          <span className="rounded-full bg-slate-800 px-3 py-1 font-mono text-xs text-emerald-300">
            {dataSourceLabel}
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <FieldMap
            fieldLots={fieldLots}
            selectedLotId={selectedLotId}
            viewportCenter={viewportCenter}
            onSelectLot={setSelectedLotId}
            onUpdateLot={handleUpdateLot}
            onAddLotAtCoordinates={handleAddLotAtCoordinates}
            onMoveActiveLotToCoordinates={handleMoveActiveLotToCoordinates}
            onDeleteLot={handleDeleteLot}
          />
          <ClimateScenarioControls
            perturbation={climatePerturbation}
            nasaRootZoneMoistureMm={nasaRootZoneMoistureMm}
            onPerturbationChange={setClimatePerturbation}
            onApplyNasaMoistureToLots={handleApplyNasaMoistureToLots}
          />
          <PrioritySliders priorities={priorities} onPrioritiesChange={setPriorities} />
        </div>

        <div className="lg:col-span-7">
          <DssDashboard evaluations={strategyEvaluations} fieldLots={fieldLots} />
        </div>
      </main>

      <MethodologyModal
        isOpen={isMethodologyOpen}
        onClose={() => setIsMethodologyOpen(false)}
      />
    </div>
  );
};

export default App;
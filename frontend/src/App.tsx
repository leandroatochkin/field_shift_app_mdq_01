/**
 * @file App.tsx
 * @brief Root orchestrator connecting NASA POWER climate feeds, simulation history, and the DSS engine.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ClimateScenarioControls } from './components/ClimateScenarioControls';
import { DssDashboard } from './components/DssDashboard';
import { FieldMap } from './components/FieldMap';
import { MethodologyModal } from './components/MethodologyModal';
import { PrioritySliders } from './components/PrioritySliders';
import { SimulationHistoryModal } from './components/SimulationHistoryModal';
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
import {
  deleteSavedSimulation,
  listSavedSimulations,
  type SavedSimulationRecord,
  saveSimulationSnapshot,
} from './infrastructure/simulationHistoryRepository';

/** @brief Left-panel input configuration tabs. */
type InputWorkspaceTabKey = 'map_and_lots' | 'climate_and_priorities';

/**
 * @brief Resolved climate dataset bound to the coordinates that initiated the fetch.
 */
interface LoadedClimateState {
  coordinatesKey: string;
  history: ClimateYear[];
  source: ClimateDataSource;
  estimatedRootZoneMoistureMm: number;
}

/**
 * @brief Root application component orchestrating map inputs, scenario persistence, and DSS outputs.
 * @returns Full FieldShift DSS web interface.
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
  const [activeInputTab, setActiveInputTab] = useState<InputWorkspaceTabKey>('map_and_lots');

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

  const [savedSimulations, setSavedSimulations] = useState<SavedSimulationRecord[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [dashboardSessionKey, setDashboardSessionKey] = useState<number>(0);
  const [restoredStrategyId, setRestoredStrategyId] = useState<string | undefined>(undefined);

  useEffect(() => {
    let isMounted = true;
    listSavedSimulations().then((records) => {
      if (isMounted) {
        setSavedSimulations(records);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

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
    ? `Querying NASA POWER (${activeLatitude}, ${activeLongitude})...`
    : loadedClimate.source === 'NASA_POWER_LIVE'
      ? `NASA POWER Live (${activeLatitude}, ${activeLongitude})`
      : 'Cached NASA Historical Series (Offline Safe)';

  const nasaRootZoneMoistureMm = loadedClimate?.estimatedRootZoneMoistureMm ?? 90;

  const isClimatePerturbed =
    climatePerturbation.precipitationDeltaPercent !== 0 ||
    climatePerturbation.temperatureDeltaCelsius !== 0;

  const activeRegionName =
    AGRICULTURAL_REGIONS.find((candidateRegion) => candidateRegion.id === selectedRegionId)?.name ??
    'Custom Farm Portfolio';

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

  const handleAddLotAtCoordinates = (clickedCoordinates: [number, number]): void => {
    const nextLotNumber = fieldLots.length + 1;
    const createdLot: FieldLot = {
      id: `lot-sat-${Date.now()}`,
      name: `Lot ${nextLotNumber} - Satellite`,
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

  const handleDeleteLot = (lotIdToRemove: string): void => {
    if (fieldLots.length <= 1) return;

    const remainingLots = fieldLots.filter((lotItem) => lotItem.id !== lotIdToRemove);
    setFieldLots(remainingLots);

    if (selectedLotId === lotIdToRemove) {
      setSelectedLotId(remainingLots[0].id);
    }
  };

  const handleApplyNasaMoistureToLots = (): void => {
    setFieldLots((previousLots) =>
      previousLots.map((lotItem) => ({
        ...lotItem,
        initialMoistureMm: nasaRootZoneMoistureMm,
      }))
    );
  };

  const handleSaveSimulation = async (
    customTitle: string,
    chosenStrategyId: string
  ): Promise<void> => {
    const chosenStrategy = strategyEvaluations.find(
      (candidateEval) => candidateEval.strategyId === chosenStrategyId
    );

    const fallbackTitle = `${activeRegionName.split('(')[0].trim()} · ${
      chosenStrategy?.strategyName ?? 'Scenario'
    }`;

    const savedRecord = await saveSimulationSnapshot({
      title: customTitle || fallbackTitle,
      regionId: selectedRegionId,
      regionName: activeRegionName,
      viewportCenter,
      fieldLots,
      priorities,
      climatePerturbation,
      evaluations: strategyEvaluations,
      chosenStrategyId,
    });

    setSavedSimulations((previousRecords) => [savedRecord, ...previousRecords]);
  };

  const handleLoadSimulation = (recordToLoad: SavedSimulationRecord): void => {
    const clonedLots = JSON.parse(JSON.stringify(recordToLoad.fieldLots)) as FieldLot[];

    setSelectedRegionId(recordToLoad.regionId);
    setViewportCenter(recordToLoad.viewportCenter);
    setActiveClimateCoordinates(
      clonedLots[0]?.coordinates ?? recordToLoad.viewportCenter
    );
    setFieldLots(clonedLots);
    setSelectedLotId(clonedLots[0]?.id ?? '');
    setPriorities({ ...recordToLoad.priorities });
    setClimatePerturbation({ ...recordToLoad.climatePerturbation });
    setRestoredStrategyId(recordToLoad.chosenStrategyId);
    setDashboardSessionKey((previousKey) => previousKey + 1);
    setIsHistoryOpen(false);
  };

  const handleDeleteSimulation = async (simulationIdToRemove: string): Promise<void> => {
    await deleteSavedSimulation(simulationIdToRemove);
    setSavedSimulations((previousRecords) =>
      previousRecords.filter((recordItem) => recordItem.id !== simulationIdToRemove)
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 text-slate-900 md:p-5">
      <header className="mx-auto mb-5 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            FieldShift DSS · Multi-Field Rotation Planner with NASA Data
          </h1>
          <p className="text-xs text-slate-600">
            Crop rotation evaluation under historical climate variability (SMAP + NASA POWER)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select agricultural region"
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
            onClick={() => setIsHistoryOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <span>History</span>
            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
              {savedSimulations.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsMethodologyOpen(true)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Methodology & Science
          </button>

          <span className="rounded-full bg-slate-800 px-3 py-1 font-mono text-xs text-emerald-300">
            {dataSourceLabel}
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left Column: Farm Input Controls in Tabs */}
        <div className="space-y-3 lg:col-span-5">
          <div
            role="tablist"
            aria-label="Farm configuration"
            className="flex gap-1.5 rounded-xl border border-slate-200 bg-slate-200/70 p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeInputTab === 'map_and_lots'}
              onClick={() => setActiveInputTab('map_and_lots')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeInputTab === 'map_and_lots'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:bg-white/50 hover:text-slate-900'
              }`}
            >
              <span>Map & Lots</span>
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {fieldLots.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeInputTab === 'climate_and_priorities'}
              onClick={() => setActiveInputTab('climate_and_priorities')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeInputTab === 'climate_and_priorities'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:bg-white/50 hover:text-slate-900'
              }`}
            >
              <span>Climate & Priorities</span>
              {isClimatePerturbed && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  What-If
                </span>
              )}
            </button>
          </div>

          {activeInputTab === 'map_and_lots' ? (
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
          ) : (
            <div className="space-y-4">
              <ClimateScenarioControls
                perturbation={climatePerturbation}
                nasaRootZoneMoistureMm={nasaRootZoneMoistureMm}
                onPerturbationChange={setClimatePerturbation}
                onApplyNasaMoistureToLots={handleApplyNasaMoistureToLots}
              />
              <PrioritySliders priorities={priorities} onPrioritiesChange={setPriorities} />
            </div>
          )}
        </div>

        {/* Right Column: DSS Outputs & Analysis Dashboard */}
        <div className="lg:col-span-7">
          <DssDashboard
            key={dashboardSessionKey}
            evaluations={strategyEvaluations}
            fieldLots={fieldLots}
            isLoading={isFetchingClimate}
            defaultStrategyId={restoredStrategyId}
            regionName={activeRegionName}
            climatePerturbation={climatePerturbation}
            priorities={priorities}
            onSaveSimulation={handleSaveSimulation}
          />
        </div>
      </main>

      <SimulationHistoryModal
        isOpen={isHistoryOpen}
        records={savedSimulations}
        onClose={() => setIsHistoryOpen(false)}
        onLoadRecord={handleLoadSimulation}
        onDeleteRecord={handleDeleteSimulation}
      />

      <MethodologyModal
        isOpen={isMethodologyOpen}
        onClose={() => setIsMethodologyOpen(false)}
      />
    </div>
  );
};

export default App;
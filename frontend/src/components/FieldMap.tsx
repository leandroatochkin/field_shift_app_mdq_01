/**
 * @file FieldMap.tsx
 * @brief Interactive multi-field satellite map with explicit lot creation, NASA SMAP overlay, rotation, and scaling.
 */

import { divIcon, type DragEndEvent, type LeafletEvent } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useEffect, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { CROPS } from '../domain/crops';
import {
  type AreaMeasurementUnit,
  computeAreaHectaresFromCornerDrag,
  computeParcelPolygonCoordinates,
  computeRotationDegreesFromHandleDrag,
  computeRotationHandleCoordinate,
  computeSmapPixelFootprintCoordinates,
  convertAreaFromHectares,
  convertAreaToHectares,
} from '../domain/parcelGeometry';
import { type FieldLot, type SoilType } from '../domain/types';

/**
 * @brief Props for FieldMap.
 */
export interface FieldMapProps {
  fieldLots: FieldLot[];
  selectedLotId: string;
  viewportCenter: [number, number];
  onSelectLot: (lotId: string) => void;
  onUpdateLot: (updatedLot: FieldLot) => void;
  onAddLotAtCoordinates: (coordinates: [number, number]) => void;
  onMoveActiveLotToCoordinates: (coordinates: [number, number]) => void;
  onDeleteLot?: (lotIdToRemove: string) => void;
}

/** @brief Cursor interaction states over the satellite map. */
type MapInteractionMode = 'inspect' | 'place_new_lot' | 'move_active_lot';

/** @brief Human-readable agronomic soil texture labels. */
const SOIL_TYPE_LABELS: Record<SoilType, string> = {
  sandy: 'Sandy Ridge (Low retention)',
  loam: 'Deep Loam (High retention)',
  clay: 'Clay (Waterlogging risk)',
  degraded: 'Degraded / Low Organic Matter',
};

/** @brief Area measurement unit labels. */
const AREA_UNIT_LABELS: Record<AreaMeasurementUnit, string> = {
  ha: 'Hectares (ha)',
  m2: 'Square Meters (m²)',
  km2: 'Square Kilometers (km²)',
};

/** @brief Global high-resolution satellite imagery tile service. */
const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

/** @brief Transparent boundaries and places reference layer. */
const REFERENCE_LABELS_TILE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

/** @brief Draggable corner handle icon for parcel resizing. */
const CORNER_RESIZE_ICON = divIcon({
  className: 'parcel-corner-handle',
  html: '<div style="width:12px;height:12px;background:#ffffff;border:2px solid #0f172a;border-radius:2px;cursor:nwse-resize;box-shadow:0 1px 3px rgba(0,0,0,0.6);"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

/** @brief Draggable top handle icon for parcel rotation. */
const ROTATION_HANDLE_ICON = divIcon({
  className: 'parcel-rotation-handle',
  html: '<div style="width:14px;height:14px;background:#10b981;border:2px solid #ffffff;border-radius:9999px;cursor:grab;box-shadow:0 1px 4px rgba(0,0,0,0.7);"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

/**
 * @brief Resolves polygon border and fill colors according to the active map layer.
 * @param fieldLot Parcel to render on the map.
 * @param showSmapOverlay Whether NASA SMAP moisture or local soil texture is active.
 * @param isSelected Whether the parcel is currently selected.
 * @returns Leaflet PathOptions style configuration.
 */
function resolvePolygonStyleOptions(
  fieldLot: FieldLot,
  showSmapOverlay: boolean,
  isSelected: boolean
): { color: string; fillColor: string; fillOpacity: number; weight: number } {
  const borderColor = isSelected ? '#facc15' : '#ffffff';
  const borderWeight = isSelected ? 3.5 : 2;

  if (showSmapOverlay) {
    if (fieldLot.initialMoistureMm >= 110) {
      return { color: borderColor, fillColor: '#0284c7', fillOpacity: 0.52, weight: borderWeight };
    }
    if (fieldLot.initialMoistureMm >= 80) {
      return { color: borderColor, fillColor: '#06b6d4', fillOpacity: 0.52, weight: borderWeight };
    }
    return { color: borderColor, fillColor: '#f97316', fillOpacity: 0.55, weight: borderWeight };
  }

  const soilFillPalette: Record<SoilType, string> = {
    loam: '#16a34a',
    clay: '#6366f1',
    sandy: '#eab308',
    degraded: '#e11d48',
  };

  return {
    color: borderColor,
    fillColor: soilFillPalette[fieldLot.soilType],
    fillOpacity: 0.5,
    weight: borderWeight,
  };
}

/**
 * @brief Internal Leaflet bridge capturing explicit placement clicks and tracking camera center.
 */
interface MapEventsBridgeProps {
  isPlacementActive: boolean;
  onExplicitMapClick: (clickedCoordinates: [number, number]) => void;
  currentCameraCenterRef: React.MutableRefObject<[number, number]>;
}

const MapEventsBridge: React.FC<MapEventsBridgeProps> = ({
  isPlacementActive,
  onExplicitMapClick,
  currentCameraCenterRef,
}) => {
  const mapInstance = useMapEvents({
    click(leafletMouseEvent) {
      if (!isPlacementActive) {
        return;
      }
      const roundedLatitude = Number(leafletMouseEvent.latlng.lat.toFixed(4));
      const roundedLongitude = Number(leafletMouseEvent.latlng.lng.toFixed(4));
      onExplicitMapClick([roundedLatitude, roundedLongitude]);
    },
    moveend() {
      const centerLatLng = mapInstance.getCenter();
      currentCameraCenterRef.current = [
        Number(centerLatLng.lat.toFixed(4)),
        Number(centerLatLng.lng.toFixed(4)),
      ];
    },
  });

  return null;
};

/**
 * @brief Internal controller synchronizing camera flyTo and invalidating map size on fullscreen toggle.
 */
interface MapViewportControllerProps {
  targetCenter: [number, number];
  isFullscreen: boolean;
}

const MapViewportController: React.FC<MapViewportControllerProps> = ({
  targetCenter,
  isFullscreen,
}) => {
  const mapInstance = useMap();

  useEffect(() => {
    mapInstance.flyTo(targetCenter, 13, { duration: 1.1 });
  }, [mapInstance, targetCenter]);

  useEffect(() => {
    const resizeTimer = setTimeout(() => {
      mapInstance.invalidateSize();
    }, 60);
    return () => clearTimeout(resizeTimer);
  }, [mapInstance, isFullscreen]);

  return null;
};

/**
 * @brief Renders the multi-field satellite map with button-gated lot creation, SMAP footprint, and parcel editor.
 * @param props Portfolio parcels, viewport center, and parcel mutation callbacks.
 * @returns JSX element containing the interactive satellite viewer and parcel inspector.
 */
export const FieldMap: React.FC<FieldMapProps> = ({
  fieldLots,
  selectedLotId,
  viewportCenter,
  onSelectLot,
  onUpdateLot,
  onAddLotAtCoordinates,
  onMoveActiveLotToCoordinates,
  onDeleteLot,
}) => {
  const [showSmapLayer, setShowSmapLayer] = useState<boolean>(true);
  const [interactionMode, setInteractionMode] = useState<MapInteractionMode>('inspect');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [areaUnit, setAreaUnit] = useState<AreaMeasurementUnit>('ha');

  const currentCameraCenterRef = useRef<[number, number]>(viewportCenter);

  useEffect(() => {
    currentCameraCenterRef.current = viewportCenter;
  }, [viewportCenter]);

  useEffect(() => {
    if (!isFullscreen && interactionMode === 'inspect') {
      return;
    }

    const handleEscapeKey = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key !== 'Escape') {
        return;
      }
      if (interactionMode !== 'inspect') {
        setInteractionMode('inspect');
        return;
      }
      if (isFullscreen) {
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleEscapeKey);
    return () => window.removeEventListener('keydown', handleEscapeKey);
  }, [isFullscreen, interactionMode]);

  const activeLot =
    fieldLots.find((candidateLot) => candidateLot.id === selectedLotId) ?? fieldLots[0];

  const totalHectares = Number(
    fieldLots
      .reduce((hectareSum, currentLot) => hectareSum + currentLot.areaHa, 0)
      .toFixed(2)
  );

  const canAddMoreLots = fieldLots.length < 4;
  const effectiveInteractionMode: MapInteractionMode =
    interactionMode === 'place_new_lot' && !canAddMoreLots ? 'inspect' : interactionMode;

  const handleExplicitMapClick = (clickedCoordinates: [number, number]): void => {
    if (effectiveInteractionMode === 'place_new_lot' && canAddMoreLots) {
      onAddLotAtCoordinates(clickedCoordinates);
      setInteractionMode('inspect');
      return;
    }

    if (effectiveInteractionMode === 'move_active_lot') {
      onMoveActiveLotToCoordinates(clickedCoordinates);
      setInteractionMode('inspect');
    }
  };

  const handlePlaceNewLotAtCenter = (): void => {
    if (!canAddMoreLots) {
      return;
    }
    onAddLotAtCoordinates(currentCameraCenterRef.current);
    setInteractionMode('inspect');
  };

  const handleRotationSlotChange = (campaignSlotIndex: number, selectedCropId: string): void => {
    if (!activeLot) return;

    const updatedSequence = [...activeLot.currentRotation];
    updatedSequence[campaignSlotIndex] = selectedCropId;

    onUpdateLot({
      ...activeLot,
      currentRotation: updatedSequence,
    });
  };

  const handleManualAreaInput = (rawAreaValue: number): void => {
    if (!activeLot || Number.isNaN(rawAreaValue)) return;
    const updatedAreaHectares = convertAreaToHectares(rawAreaValue, areaUnit);
    onUpdateLot({
      ...activeLot,
      areaHa: updatedAreaHectares,
    });
  };

  const handleManualRotationInput = (rawDegrees: number): void => {
    if (!activeLot || Number.isNaN(rawDegrees)) return;
    const normalizedDegrees = ((Math.round(rawDegrees) % 360) + 360) % 360;
    onUpdateLot({
      ...activeLot,
      rotationDeg: normalizedDegrees,
    });
  };

  const commercialCropKeys = Object.keys(CROPS).filter(
    (cropCandidateKey) => CROPS[cropCandidateKey].family !== 'cover'
  );

  const smapPixelPolygon = computeSmapPixelFootprintCoordinates(
    activeLot?.coordinates ?? viewportCenter
  );

  const activeLotRotationDeg = activeLot?.rotationDeg ?? 0;
  const activeLotVertices = activeLot
    ? computeParcelPolygonCoordinates(
        activeLot.coordinates,
        activeLot.areaHa,
        activeLotRotationDeg
      )
    : [];
  const activeLotRotationHandle = activeLot
    ? computeRotationHandleCoordinate(
        activeLot.coordinates,
        activeLot.areaHa,
        activeLotRotationDeg
      )
    : null;

  const displayedAreaValue = activeLot
    ? convertAreaFromHectares(activeLot.areaHa, areaUnit)
    : 0;

  const areaStepByUnit: Record<AreaMeasurementUnit, number> = {
    ha: 1,
    m2: 500,
    km2: 0.05,
  };

  const containerWrapperClass = isFullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-white p-4'
    : 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  const mapContainerHeightClass = isFullscreen
    ? 'relative min-h-[340px] flex-1 w-full overflow-hidden rounded-lg border border-slate-300'
    : 'relative h-72 w-full overflow-hidden rounded-lg border border-slate-300';

  return (
    <section className={containerWrapperClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-800">
            Multi-Field Satellite Map ({fieldLots.length}/4 lots · {totalHectares} ha)
          </h2>
          <p className="text-xs text-slate-500">
            Pan freely across satellite imagery; use top buttons to create or relocate parcels
            without accidental clicks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSmapLayer((previousState) => !previousState)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              showSmapLayer
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-emerald-700 text-white shadow-sm'
            }`}
          >
            {showSmapLayer ? 'NASA SMAP Layer: ON' : 'Soil Texture Layer: ON'}
          </button>

          {canAddMoreLots && (
            <button
              type="button"
              onClick={() =>
                setInteractionMode((previousMode) =>
                  previousMode === 'place_new_lot' ? 'inspect' : 'place_new_lot'
                )
              }
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                effectiveInteractionMode === 'place_new_lot'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {effectiveInteractionMode === 'place_new_lot' ? 'Cancel Creation' : '+ New Lot'}
            </button>
          )}

          {activeLot && (
            <button
              type="button"
              onClick={() =>
                setInteractionMode((previousMode) =>
                  previousMode === 'move_active_lot' ? 'inspect' : 'move_active_lot'
                )
              }
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                effectiveInteractionMode === 'move_active_lot'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {effectiveInteractionMode === 'move_active_lot'
                ? 'Cancel Relocation'
                : 'Relocate Lot'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((previousState) => !previousState)}
            className="rounded-lg border border-slate-300 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            {isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Interactive Leaflet Satellite Viewer */}
      <div className={mapContainerHeightClass}>
        <MapContainer
          center={viewportCenter}
          zoom={13}
          scrollWheelZoom={true}
          className="z-0 h-full w-full"
        >
          <TileLayer
            attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
            url={SATELLITE_TILE_URL}
          />
          <TileLayer url={REFERENCE_LABELS_TILE_URL} />

          <MapViewportController targetCenter={viewportCenter} isFullscreen={isFullscreen} />
          <MapEventsBridge
            isPlacementActive={effectiveInteractionMode !== 'inspect'}
            onExplicitMapClick={handleExplicitMapClick}
            currentCameraCenterRef={currentCameraCenterRef}
          />

          {/* Native NASA SMAP Pixel Footprint (9 km x 9 km) */}
          {showSmapLayer && (
            <Polygon
              positions={smapPixelPolygon}
              interactive={false}
              pathOptions={{
                color: '#38bdf8',
                weight: 2,
                dashArray: '8 6',
                fillColor: '#0284c7',
                fillOpacity: 0.08,
              }}
            />
          )}

          {fieldLots.map((currentLot) => {
            const isSelected = currentLot.id === activeLot?.id;
            const parcelVertices = computeParcelPolygonCoordinates(
              currentLot.coordinates,
              currentLot.areaHa,
              currentLot.rotationDeg ?? 0
            );
            const polygonStyle = resolvePolygonStyleOptions(
              currentLot,
              showSmapLayer,
              isSelected
            );

            return (
              <Polygon
                key={`${currentLot.id}-${showSmapLayer ? 'smap' : 'soil'}`}
                positions={parcelVertices}
                pathOptions={polygonStyle}
                eventHandlers={{
                  click: (leafletEvent) => {
                    if (effectiveInteractionMode !== 'inspect') {
                      return;
                    }
                    leafletEvent.originalEvent.stopPropagation();
                    onSelectLot(currentLot.id);
                  },
                }}
              >
                <Tooltip sticky>
                  <div className="text-xs">
                    <strong>{currentLot.name}</strong> ({currentLot.areaHa} ha ·{' '}
                    {currentLot.rotationDeg ?? 0}°)
                    <br />
                    SMAP: {currentLot.initialMoistureMm} mm · {SOIL_TYPE_LABELS[currentLot.soilType]}
                  </div>
                </Tooltip>
              </Polygon>
            );
          })}

          {/* Draggable corner resize and rotation handles for the active parcel */}
          {activeLot &&
            activeLotVertices.map((cornerCoordinate, cornerIndex) => (
              <Marker
                key={`${activeLot.id}-corner-${cornerIndex}`}
                position={cornerCoordinate}
                icon={CORNER_RESIZE_ICON}
                draggable={true}
                eventHandlers={{
                  drag: (dragEvent: LeafletEvent) => {
                    const markerPosition = dragEvent.target.getLatLng();
                    const updatedAreaHa = computeAreaHectaresFromCornerDrag(activeLot.coordinates, [
                      markerPosition.lat,
                      markerPosition.lng,
                    ]);
                    onUpdateLot({
                      ...activeLot,
                      areaHa: updatedAreaHa,
                    });
                  },
                  dragend: (dragEndEvent: DragEndEvent) => {
                    const markerPosition = dragEndEvent.target.getLatLng();
                    const updatedAreaHa = computeAreaHectaresFromCornerDrag(activeLot.coordinates, [
                      markerPosition.lat,
                      markerPosition.lng,
                    ]);
                    onUpdateLot({
                      ...activeLot,
                      areaHa: updatedAreaHa,
                    });
                  },
                }}
              />
            ))}

          {activeLot && activeLotRotationHandle && (
            <>
              <Polyline
                positions={[activeLot.coordinates, activeLotRotationHandle]}
                pathOptions={{ color: '#10b981', weight: 2, dashArray: '4 4' }}
              />
              <Marker
                position={activeLotRotationHandle}
                icon={ROTATION_HANDLE_ICON}
                draggable={true}
                eventHandlers={{
                  drag: (dragEvent: LeafletEvent) => {
                    const handlePosition = dragEvent.target.getLatLng();
                    const updatedDegrees = computeRotationDegreesFromHandleDrag(
                      activeLot.coordinates,
                      [handlePosition.lat, handlePosition.lng]
                    );
                    onUpdateLot({
                      ...activeLot,
                      rotationDeg: updatedDegrees,
                    });
                  },
                  dragend: (dragEndEvent: DragEndEvent) => {
                    const handlePosition = dragEndEvent.target.getLatLng();
                    const updatedDegrees = computeRotationDegreesFromHandleDrag(
                      activeLot.coordinates,
                      [handlePosition.lat, handlePosition.lng]
                    );
                    onUpdateLot({
                      ...activeLot,
                      rotationDeg: updatedDegrees,
                    });
                  },
                }}
              >
                <Tooltip direction="top">Rotate parcel ({activeLotRotationDeg}°)</Tooltip>
              </Marker>
            </>
          )}
        </MapContainer>

        {/* Placement guide banner shown only when "+ New Lot" or "Relocate Lot" is active */}
        {effectiveInteractionMode !== 'inspect' && (
          <div className="absolute top-2 right-2 left-2 z-[1000] flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400 bg-slate-900/90 px-3 py-2 text-xs text-white shadow-lg backdrop-blur-xs">
            <span>
              {effectiveInteractionMode === 'place_new_lot'
                ? 'Click on the target field in the satellite map to place the new lot.'
                : `Click on the map to relocate "${activeLot?.name ?? 'Active Lot'}".`}
            </span>

            <div className="flex items-center gap-1.5">
              {effectiveInteractionMode === 'place_new_lot' && (
                <button
                  type="button"
                  onClick={handlePlaceNewLotAtCenter}
                  className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                >
                  Place at Map Center
                </button>
              )}
              <button
                type="button"
                onClick={() => setInteractionMode('inspect')}
                className="rounded bg-slate-700 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-600"
              >
                Cancel (Esc)
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Overlay Legend */}
        <div className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded-lg border border-slate-700/70 bg-slate-900/85 px-2.5 py-2 text-[10px] text-white backdrop-blur-xs">
          {showSmapLayer ? (
            <div className="space-y-1">
              <div className="font-semibold text-sky-300">NASA SMAP Soil Moisture</div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#0284c7]" />
                <span>&ge; 110 mm (Optimal reserve)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#06b6d4]" />
                <span>80–109 mm (Moderate reserve)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#f97316]" />
                <span>&lt; 80 mm (Moisture deficit)</span>
              </div>
              <div className="flex items-center gap-1.5 border-t border-slate-700 pt-1 text-sky-200">
                <span className="inline-block w-2.5 border-t-2 border-dashed border-sky-400" />
                <span>Native SMAP grid (9×9 km)</span>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="font-semibold text-emerald-300">Local Soil Texture</div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#16a34a]" />
                <span>Deep Loam</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#6366f1]" />
                <span>Clay</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#eab308]" />
                <span>Sandy Ridge</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#e11d48]" />
                <span>Degraded</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Lot Selector Tabs */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {fieldLots.map((lotItem) => {
          const isSelected = lotItem.id === activeLot?.id;
          return (
            <button
              key={lotItem.id}
              type="button"
              onClick={() => onSelectLot(lotItem.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                isSelected
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {lotItem.name} ({lotItem.areaHa} ha)
            </button>
          );
        })}
      </div>

      {/* Active Lot Geometry, Soil, Lab Chemistry, and Baseline Rotation Editor */}
      {activeLot && (
        <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Editing: <strong className="text-slate-700">{activeLot.name}</strong>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono">
                GPS: {activeLot.coordinates[0]}, {activeLot.coordinates[1]}
              </span>
              {fieldLots.length > 1 && onDeleteLot && (
                <button
                  type="button"
                  onClick={() => onDeleteLot(activeLot.id)}
                  className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                >
                  Delete Lot
                </button>
              )}
            </div>
          </div>

          {/* Manual Geometry Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Area Unit</label>
              <select
                aria-label="Select area measurement unit"
                value={areaUnit}
                onChange={(changeEvent: React.ChangeEvent<HTMLSelectElement>) =>
                  setAreaUnit(changeEvent.target.value as AreaMeasurementUnit)
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                {(Object.keys(AREA_UNIT_LABELS) as AreaMeasurementUnit[]).map((unitKey) => (
                  <option key={unitKey} value={unitKey}>
                    {AREA_UNIT_LABELS[unitKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Area ({areaUnit})
              </label>
              <input
                type="number"
                min={0}
                step={areaStepByUnit[areaUnit]}
                value={displayedAreaValue}
                onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                  handleManualAreaInput(Number(changeEvent.target.value))
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Rotation ({activeLotRotationDeg}°)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={359}
                  step={1}
                  value={activeLotRotationDeg}
                  onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                    handleManualRotationInput(Number(changeEvent.target.value))
                  }
                  className="h-2 w-full cursor-pointer accent-emerald-600"
                />
                <input
                  type="number"
                  min={0}
                  max={359}
                  value={activeLotRotationDeg}
                  onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                    handleManualRotationInput(Number(changeEvent.target.value))
                  }
                  className="w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Agronomic Soil & Moisture Attributes */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Soil Type</label>
              <select
                value={activeLot.soilType}
                onChange={(changeEvent: React.ChangeEvent<HTMLSelectElement>) =>
                  onUpdateLot({
                    ...activeLot,
                    soilType: changeEvent.target.value as SoilType,
                  })
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                {(Object.keys(SOIL_TYPE_LABELS) as SoilType[]).map((soilKey) => (
                  <option key={soilKey} value={soilKey}>
                    {SOIL_TYPE_LABELS[soilKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                SMAP Soil Moisture (mm)
              </label>
              <input
                type="number"
                min={20}
                max={180}
                value={activeLot.initialMoistureMm}
                onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) =>
                  onUpdateLot({
                    ...activeLot,
                    initialMoistureMm: Math.max(20, Number(changeEvent.target.value)),
                  })
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Optional Local Soil Lab Data (Ground-Truthing) */}
          <div className="border-t border-slate-200 pt-2.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Bray-1 Phosphorus (ppm · Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={150}
                  step={1}
                  placeholder="No satellite data"
                  value={activeLot.soilLabData?.phosphorusPpm ?? ''}
                  onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) => {
                    const rawText = changeEvent.target.value;
                    const parsedPhosphorus =
                      rawText === '' ? undefined : Math.max(0, Number(rawText));
                    onUpdateLot({
                      ...activeLot,
                      soilLabData: {
                        ...activeLot.soilLabData,
                        phosphorusPpm: parsedPhosphorus,
                      },
                    });
                  }}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Soil pH (4.0 – 9.5 · Optional)
                </label>
                <input
                  type="number"
                  min={4.0}
                  max={9.5}
                  step={0.1}
                  placeholder="No satellite data"
                  value={activeLot.soilLabData?.phLevel ?? ''}
                  onChange={(changeEvent: React.ChangeEvent<HTMLInputElement>) => {
                    const rawText = changeEvent.target.value;
                    const parsedPh = rawText === '' ? undefined : Number(rawText);
                    onUpdateLot({
                      ...activeLot,
                      soilLabData: {
                        ...activeLot.soilLabData,
                        phLevel: parsedPh,
                      },
                    });
                  }}
                  onBlur={() => {
                    const currentPh = activeLot.soilLabData?.phLevel;
                    if (typeof currentPh !== 'number' || Number.isNaN(currentPh)) return;
                    const clampedPh = Number(Math.min(9.5, Math.max(4.0, currentPh)).toFixed(1));
                    onUpdateLot({
                      ...activeLot,
                      soilLabData: {
                        ...activeLot.soilLabData,
                        phLevel: clampedPh,
                      },
                    });
                  }}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-2">
              {typeof activeLot.soilLabData?.phosphorusPpm === 'number' &&
              activeLot.soilLabData.phosphorusPpm < 15 ? (
                <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800">
                  Alert in {activeLot.name}: Low Phosphorus ({activeLot.soilLabData.phosphorusPpm}{' '}
                  ppm &lt; 15 ppm). Penalizes legumes and wheat in simulation.
                </p>
              ) : typeof activeLot.soilLabData?.phLevel === 'number' &&
                (activeLot.soilLabData.phLevel < 5.6 || activeLot.soilLabData.phLevel > 7.8) ? (
                <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
                  Alert in {activeLot.name}: pH {activeLot.soilLabData.phLevel} outside optimal
                  range (6.0–7.5).
                </p>
              ) : typeof activeLot.soilLabData?.phosphorusPpm === 'number' ||
                typeof activeLot.soilLabData?.phLevel === 'number' ? (
                <p className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                  Local soil chemistry calibrated within optimal agronomic range for{' '}
                  {activeLot.name}.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No soil lab analysis entered: satellites cannot measure subsurface nutrients.
                </p>
              )}
            </div>
          </div>

          {/* Historical Parcel Crop Sequence */}
          <div className="border-t border-slate-200 pt-2">
            <span className="block text-xs font-medium text-slate-600">
              Current Parcel Rotation (Last 3 Seasons · Baseline)
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((campaignSlotIndex) => (
                <select
                  key={campaignSlotIndex}
                  value={activeLot.currentRotation[campaignSlotIndex] ?? 'soybean'}
                  onChange={(changeEvent: React.ChangeEvent<HTMLSelectElement>) =>
                    handleRotationSlotChange(campaignSlotIndex, changeEvent.target.value)
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {commercialCropKeys.map((cropOptionKey) => (
                    <option key={cropOptionKey} value={cropOptionKey}>
                      {CROPS[cropOptionKey].name}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
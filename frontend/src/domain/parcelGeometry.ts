/**
 * @file parcelGeometry.ts
 * @brief Funciones puras de geometría geográfica plana y conversión de unidades de superficie.
 */

/** @brief Unidades de superficie soportadas para la edición manual de parcelas. */
export type AreaMeasurementUnit = 'ha' | 'm2' | 'km2';

/** @brief Relación de aspecto ancho/alto representativa de potreros agrícolas rectangulares. */
const PARCEL_ASPECT_RATIO = 1.25;

/** @brief Metros lineales aproximados por grado de latitud terrestre. */
const METERS_PER_DEGREE_LATITUDE = 111320;

/** @brief Superficie mínima permitida para un lote agrícola en hectáreas (1,000 m²). */
export const MINIMUM_PARCEL_AREA_HA = 0.1;

/** @brief Superficie máxima permitida para un lote agrícola en hectáreas (100 km²). */
export const MAXIMUM_PARCEL_AREA_HA = 10000;

/**
 * @brief Convierte una superficie almacenada en hectáreas a la unidad seleccionada por el usuario.
 * @param areaHectares Superficie canónica en hectáreas.
 * @param targetUnit Unidad destino ('ha', 'm2' o 'km2').
 * @returns Valor numérico expresado en la unidad solicitada.
 */
export function convertAreaFromHectares(
  areaHectares: number,
  targetUnit: AreaMeasurementUnit
): number {
  if (targetUnit === 'm2') {
    return Math.round(areaHectares * 10000);
  }
  if (targetUnit === 'km2') {
    return Number((areaHectares / 100).toFixed(4));
  }
  return Number(areaHectares.toFixed(2));
}

/**
 * @brief Convierte un valor ingresado en m², km² o ha a hectáreas canónicas del dominio.
 * @param rawAreaValue Valor numérico ingresado por el usuario.
 * @param sourceUnit Unidad de origen ('ha', 'm2' o 'km2').
 * @returns Superficie equivalente en hectáreas, acotada al rango válido.
 */
export function convertAreaToHectares(
  rawAreaValue: number,
  sourceUnit: AreaMeasurementUnit
): number {
  let convertedHectares = rawAreaValue;

  if (sourceUnit === 'm2') {
    convertedHectares = rawAreaValue / 10000;
  } else if (sourceUnit === 'km2') {
    convertedHectares = rawAreaValue * 100;
  }

  const clampedHectares = Math.min(
    MAXIMUM_PARCEL_AREA_HA,
    Math.max(MINIMUM_PARCEL_AREA_HA, convertedHectares)
  );

  return Number(clampedHectares.toFixed(2));
}

/**
 * @brief Rota un vector métrico plano en sentido horario según un acimut en grados.
 * @param eastMeters Desplazamiento original hacia el Este (m).
 * @param northMeters Desplazamiento original hacia el Norte (m).
 * @param rotationDegrees Ángulo de rotación horario en grados.
 * @returns Desplazamientos [Este, Norte] rotados en metros.
 */
function rotatePlanarOffsetMeters(
  eastMeters: number,
  northMeters: number,
  rotationDegrees: number
): [number, number] {
  const angleRadians = (rotationDegrees * Math.PI) / 180;
  const cosineAngle = Math.cos(angleRadians);
  const sineAngle = Math.sin(angleRadians);

  const rotatedEastMeters = eastMeters * cosineAngle + northMeters * sineAngle;
  const rotatedNorthMeters = -eastMeters * sineAngle + northMeters * cosineAngle;

  return [rotatedEastMeters, rotatedNorthMeters];
}

/**
 * @brief Convierte desplazamientos métricos relativos a un centro GPS en coordenadas [lat, lon].
 * @param centerCoordinates Coordenadas de referencia [latitud, longitud].
 * @param eastOffsetMeters Desplazamiento hacia el Este en metros.
 * @param northOffsetMeters Desplazamiento hacia el Norte en metros.
 * @returns Coordenada geográfica resultante [latitud, longitud].
 */
function offsetCoordinatesByMeters(
  centerCoordinates: [number, number],
  eastOffsetMeters: number,
  northOffsetMeters: number
): [number, number] {
  const [centerLatitude, centerLongitude] = centerCoordinates;
  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.max(0.1, Math.cos((centerLatitude * Math.PI) / 180));

  const targetLatitude = centerLatitude + northOffsetMeters / METERS_PER_DEGREE_LATITUDE;
  const targetLongitude = centerLongitude + eastOffsetMeters / metersPerDegreeLongitude;

  return [targetLatitude, targetLongitude];
}

/**
 * @brief Calcula los 4 vértices geográficos de un potrero escalado por área y rotado.
 * @param centerCoordinates Coordenadas centrales [latitud, longitud] del lote.
 * @param areaHectares Superficie del lote en hectáreas.
 * @param rotationDegrees Orientación horaria del lote en grados (0° = alineado Norte-Sur).
 * @returns Arreglo ordenado de 4 vértices [latitud, longitud] (NO, NE, SE, SO).
 */
export function computeParcelPolygonCoordinates(
  centerCoordinates: [number, number],
  areaHectares: number,
  rotationDegrees = 0
): Array<[number, number]> {
  const areaSquareMeters = Math.max(MINIMUM_PARCEL_AREA_HA, areaHectares) * 10000;
  const parcelHeightMeters = Math.sqrt(areaSquareMeters / PARCEL_ASPECT_RATIO);
  const parcelWidthMeters = parcelHeightMeters * PARCEL_ASPECT_RATIO;

  const halfWidthMeters = parcelWidthMeters / 2;
  const halfHeightMeters = parcelHeightMeters / 2;

  const localCornerOffsets: Array<[number, number]> = [
    [-halfWidthMeters, halfHeightMeters],
    [halfWidthMeters, halfHeightMeters],
    [halfWidthMeters, -halfHeightMeters],
    [-halfWidthMeters, -halfHeightMeters],
  ];

  return localCornerOffsets.map(([rawEastMeters, rawNorthMeters]) => {
    const [rotatedEast, rotatedNorth] = rotatePlanarOffsetMeters(
      rawEastMeters,
      rawNorthMeters,
      rotationDegrees
    );
    return offsetCoordinatesByMeters(centerCoordinates, rotatedEast, rotatedNorth);
  });
}

/**
 * @brief Calcula la posición geográfica de la manija superior de rotación del lote.
 * @param centerCoordinates Coordenadas centrales [latitud, longitud] del lote.
 * @param areaHectares Superficie del lote en hectáreas.
 * @param rotationDegrees Orientación horaria actual del lote en grados.
 * @returns Coordenada [latitud, longitud] ubicada fuera del borde superior del polígono.
 */
export function computeRotationHandleCoordinate(
  centerCoordinates: [number, number],
  areaHectares: number,
  rotationDegrees = 0
): [number, number] {
  const areaSquareMeters = Math.max(MINIMUM_PARCEL_AREA_HA, areaHectares) * 10000;
  const parcelHeightMeters = Math.sqrt(areaSquareMeters / PARCEL_ASPECT_RATIO);
  const handleDistanceMeters = parcelHeightMeters * 0.72;

  const [rotatedEast, rotatedNorth] = rotatePlanarOffsetMeters(
    0,
    handleDistanceMeters,
    rotationDegrees
  );

  return offsetCoordinatesByMeters(centerCoordinates, rotatedEast, rotatedNorth);
}

/**
 * @brief Calcula la nueva superficie en hectáreas al arrastrar cualquiera de las 4 esquinas.
 * @param centerCoordinates Coordenadas centrales del lote.
 * @param draggedCornerCoordinates Nueva posición GPS de la esquina arrastrada.
 * @returns Superficie actualizada en hectáreas manteniendo la proporción del potrero.
 */
export function computeAreaHectaresFromCornerDrag(
  centerCoordinates: [number, number],
  draggedCornerCoordinates: [number, number]
): number {
  const [centerLatitude, centerLongitude] = centerCoordinates;
  const [cornerLatitude, cornerLongitude] = draggedCornerCoordinates;

  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.max(0.1, Math.cos((centerLatitude * Math.PI) / 180));

  const deltaNorthMeters = (cornerLatitude - centerLatitude) * METERS_PER_DEGREE_LATITUDE;
  const deltaEastMeters = (cornerLongitude - centerLongitude) * metersPerDegreeLongitude;

  const diagonalRadiusSquared =
    deltaEastMeters * deltaEastMeters + deltaNorthMeters * deltaNorthMeters;

  // Para proporción 1.25:1, área = (80 / 41) * R²
  const areaSquareMeters = (80 / 41) * diagonalRadiusSquared;
  const computedHectares = areaSquareMeters / 10000;

  return Number(
    Math.min(MAXIMUM_PARCEL_AREA_HA, Math.max(MINIMUM_PARCEL_AREA_HA, computedHectares)).toFixed(2)
  );
}

/**
 * @brief Calcula el ángulo de rotación horario (0° a 359°) al arrastrar la manija de giro.
 * @param centerCoordinates Coordenadas centrales del lote.
 * @param draggedHandleCoordinates Posición GPS actual de la manija de rotación.
 * @returns Ángulo normalizado entre 0 y 359 grados.
 */
export function computeRotationDegreesFromHandleDrag(
  centerCoordinates: [number, number],
  draggedHandleCoordinates: [number, number]
): number {
  const [centerLatitude, centerLongitude] = centerCoordinates;
  const [handleLatitude, handleLongitude] = draggedHandleCoordinates;

  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.max(0.1, Math.cos((centerLatitude * Math.PI) / 180));

  const deltaNorthMeters = (handleLatitude - centerLatitude) * METERS_PER_DEGREE_LATITUDE;
  const deltaEastMeters = (handleLongitude - centerLongitude) * metersPerDegreeLongitude;

  const angleRadians = Math.atan2(deltaEastMeters, deltaNorthMeters);
  const rawDegrees = Math.round((angleRadians * 180) / Math.PI);
  const normalizedDegrees = ((rawDegrees % 360) + 360) % 360;

  return normalizedDegrees;
}

/** @brief Tamaño lineal nativo de la grilla EASE-Grid 2.0 de NASA SMAP (9 km = 9,000 m). */
const SMAP_GRID_SIZE_METERS = 9000;

/**
 * @brief Calcula los 4 vértices geográficos del píxel nativo de NASA SMAP (9 km x 9 km) centrado en un punto.
 * @param centerCoordinates Coordenadas de referencia [latitud, longitud] del establecimiento.
 * @returns Arreglo de 4 vértices [latitud, longitud] que delimitan la celda satelital SMAP.
 */
export function computeSmapPixelFootprintCoordinates(
  centerCoordinates: [number, number]
): Array<[number, number]> {
  const [centerLatitude, centerLongitude] = centerCoordinates;
  const halfCellMeters = SMAP_GRID_SIZE_METERS / 2;
  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.max(0.1, Math.cos((centerLatitude * Math.PI) / 180));

  const deltaLatitude = halfCellMeters / METERS_PER_DEGREE_LATITUDE;
  const deltaLongitude = halfCellMeters / metersPerDegreeLongitude;

  return [
    [centerLatitude + deltaLatitude, centerLongitude - deltaLongitude],
    [centerLatitude + deltaLatitude, centerLongitude + deltaLongitude],
    [centerLatitude - deltaLatitude, centerLongitude + deltaLongitude],
    [centerLatitude - deltaLatitude, centerLongitude - deltaLongitude],
  ];
}
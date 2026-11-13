/**
 * @file DssDashboard.tsx
 * @brief Tablero de soporte a decisiones (DSS) con incertidumbre P10/P50/P90, cobertura mensual y vacíos de información.
 */

import React, { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CROPS } from '../domain/crops';
import {
  type FieldLot,
  type StrategyEvaluation,
  type UncertaintyBand,
} from '../domain/types';

/**
 * @brief Propiedades del componente DssDashboard.
 */
export interface DssDashboardProps {
  evaluations: StrategyEvaluation[];
  fieldLots: FieldLot[];
}

/** @brief Dimensiones biofísicas y económicas seleccionables en el gráfico de abanico. */
type FanChartMetricKey = 'margin' | 'water' | 'soil';

/** @brief Abreviaturas de los 12 meses calendario para el mapa de cobertura vegetal. */
const CALENDAR_MONTH_LABELS: string[] = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

/**
 * @brief Configuración visual y de unidades para cada métrica proyectada.
 */
interface MetricVisualConfig {
  label: string;
  title: string;
  subtitle: string;
  unitPrefix: string;
  unitSuffix: string;
  primaryStrokeHex: string;
  bandFillHex: string;
}

/** @brief Diccionario de estilos y etiquetas por métrica del tablero DSS. */
const METRIC_VISUAL_CONFIGS: Record<FanChartMetricKey, MetricVisualConfig> = {
  margin: {
    label: 'Margen Bruto (USD)',
    title: 'Proyección Económica Multicampo con Banda de Riesgo (P10 – P90)',
    subtitle:
      'Dispersión del margen bruto total del establecimiento entre años secos (P10) y húmedos (P90).',
    unitPrefix: 'USD ',
    unitSuffix: '',
    primaryStrokeHex: '#047857',
    bandFillHex: '#10b981',
  },
  water: {
    label: 'Balance Hídrico (mm)',
    title: 'Evolución de Reserva Hídrica Residual en el Perfil (P10 – P90)',
    subtitle:
      'Agua útil remanente ponderada por superficie tras cubrir la evapotranspiración del cultivo.',
    unitPrefix: '',
    unitSuffix: ' mm',
    primaryStrokeHex: '#0369a1',
    bandFillHex: '#0ea5e9',
  },
  soil: {
    label: 'Salud de Suelo (pts)',
    title: 'Trayectoria Estructural de Carbono y Nitrógeno (P10 – P90)',
    subtitle:
      'Variación acumulada por aporte de rastrojo protector y fijación biológica de nitrógeno.',
    unitPrefix: '',
    unitSuffix: ' pts',
    primaryStrokeHex: '#b45309',
    bandFillHex: '#f59e0b',
  },
};

/**
 * @brief Extrae la banda de incertidumbre correspondiente a la métrica seleccionada en una campaña.
 * @param trajectoryPoint Punto anual de trayectoria de una estrategia.
 * @param metricKey Clave de la métrica activa ('margin', 'water' o 'soil').
 * @returns Banda de percentiles P10, P50 y P90 de esa dimensión.
 */
function extractBandForMetric(
  trajectoryPoint: StrategyEvaluation['yearlyTrajectory'][number],
  metricKey: FanChartMetricKey
): UncertaintyBand {
  if (metricKey === 'water') {
    return trajectoryPoint.waterBalance;
  }
  if (metricKey === 'soil') {
    return trajectoryPoint.soilOrganicDelta;
  }
  return trajectoryPoint.grossMarginTotalUsd;
}

/**
 * @brief Determina el estilo visual y etiqueta de riesgo para un mes según su fracción de suelo desnudo.
 * @param bareSoilFraction Proporción de superficie sin cobertura viva (0.0 a 1.0).
 * @returns Clases CSS de color y etiqueta descriptiva corta.
 */
function resolveMonthlyCoverBadge(bareSoilFraction: number): {
  containerClass: string;
  statusText: string;
} {
  if (bareSoilFraction >= 0.7) {
    return {
      containerClass: 'border-rose-300 bg-rose-100/80 text-rose-900',
      statusText: 'Desnudo',
    };
  }
  if (bareSoilFraction >= 0.35) {
    return {
      containerClass: 'border-amber-300 bg-amber-100/80 text-amber-900',
      statusText: 'Parcial',
    };
  }
  return {
    containerClass: 'border-emerald-300 bg-emerald-100/80 text-emerald-900',
    statusText: 'Cubierto',
  };
}

/**
 * @brief Renderiza la comparativa de estrategias, proyección con bandas de riesgo, suelo desnudo y trade-offs.
 * @param props Evaluaciones generadas por el motor y listado de lotes para mostrar asignaciones.
 * @returns Elemento JSX del tablero de decisión.
 */
export const DssDashboard: React.FC<DssDashboardProps> = ({ evaluations, fieldLots }) => {
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>(
    evaluations[1]?.strategyId ?? evaluations[0]?.strategyId ?? ''
  );
  const [selectedMetric, setSelectedMetric] = useState<FanChartMetricKey>('margin');

  const activeEvaluation =
    evaluations.find((candidateEval) => candidateEval.strategyId === selectedStrategyId) ??
    evaluations[0];

  if (!activeEvaluation) {
    return null;
  }

  const activeMetricConfig = METRIC_VISUAL_CONFIGS[selectedMetric];

  const fanChartSeries = activeEvaluation.yearlyTrajectory.map((yearPoint) => {
    const activeBand = extractBandForMetric(yearPoint, selectedMetric);

    return {
      campaignLabel: `Año ${yearPoint.yearOffset}`,
      p10Value: activeBand.p10,
      p50Value: activeBand.p50,
      p90Value: activeBand.p90,
      uncertaintySpread: [activeBand.p10, activeBand.p90],
    };
  });

  const formatMetricNumber = (numericValue: number): string =>
    `${activeMetricConfig.unitPrefix}${numericValue.toLocaleString()}${activeMetricConfig.unitSuffix}`;

  const highBareSoilMonthsCount = activeEvaluation.monthlyBareSoilRisk.filter(
    (bareFraction) => bareFraction >= 0.7
  ).length;

  return (
    <section className="space-y-4">
      {/* Alerta honesta de resolución satelital */}
      {activeEvaluation.spatialUncertaintyWarning && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <strong>Nota de Incertidumbre Espacial:</strong>{' '}
          {activeEvaluation.spatialUncertaintyWarning}
        </div>
      )}
      

      {/* Alertas agronómicas derivadas de análisis de suelo local (Fósforo / pH) */}
      {activeEvaluation.soilChemistryAlerts.length > 0 && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
          <strong className="block font-semibold">
            Diagnóstico de Química Edáfica (Ground-Truthing Local):
          </strong>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {activeEvaluation.soilChemistryAlerts.map((alertMessage, alertIndex) => (
              <li key={alertIndex}>{alertMessage}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tarjetas comparativas de las 3 estrategias */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {evaluations.map((strategyEval) => {
          const isActive = strategyEval.strategyId === activeEvaluation.strategyId;
          const finalYearSnapshot =
            strategyEval.yearlyTrajectory[strategyEval.yearlyTrajectory.length - 1];

          return (
            <button
              key={strategyEval.strategyId}
              type="button"
              onClick={() => setSelectedStrategyId(strategyEval.strategyId)}
              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                isActive
                  ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    Score: {strategyEval.weightedScore}/100
                  </span>
                  {isActive && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white">
                      En inspección
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-800">
                  {strategyEval.strategyName}
                </h3>
                <p className="mt-1 text-xs text-slate-600">{strategyEval.description}</p>
              </div>

              {finalYearSnapshot && (
                <div className="mt-3 grid grid-cols-3 gap-1 border-t border-slate-200/80 pt-2 font-mono text-[10px] text-slate-600">
                  <div>
                    <span className="block text-slate-400">Agua P50</span>
                    <strong className="text-sky-700">
                      {finalYearSnapshot.waterBalance.p50} mm
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Suelo P50</span>
                    <strong className="text-amber-700">
                      {finalYearSnapshot.soilOrganicDelta.p50 >= 0 ? '+' : ''}
                      {finalYearSnapshot.soilOrganicDelta.p50} pts
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Piso P10</span>
                    <strong className="text-emerald-700">
                      ${Math.round(finalYearSnapshot.grossMarginTotalUsd.p10 / 1000)}k
                    </strong>
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Gráfico de Abanico Multi-Métrica (Fan Chart P10-P50-P90) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">{activeMetricConfig.title}</h3>
            <p className="text-xs text-slate-500">{activeMetricConfig.subtitle}</p>
          </div>

          <div className="flex rounded-lg bg-slate-100 p-1">
            {(Object.keys(METRIC_VISUAL_CONFIGS) as FanChartMetricKey[]).map((metricKey) => {
              const isMetricSelected = metricKey === selectedMetric;
              return (
                <button
                  key={metricKey}
                  type="button"
                  onClick={() => setSelectedMetric(metricKey)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    isMetricSelected
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {METRIC_VISUAL_CONFIGS[metricKey].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={fanChartSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="campaignLabel" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(metricValue) =>
                  Array.isArray(metricValue)
                    ? `${formatMetricNumber(metricValue[0])} – ${formatMetricNumber(metricValue[1])}`
                    : metricValue == null
                      ? ''
                      : formatMetricNumber(Number(metricValue))
                }
              />
              <Area
                type="monotone"
                dataKey="uncertaintySpread"
                fill={activeMetricConfig.bandFillHex}
                fillOpacity={0.2}
                stroke="none"
                name="Rango Climático P10–P90"
              />
              <Line
                type="monotone"
                dataKey="p50Value"
                stroke={activeMetricConfig.primaryStrokeHex}
                strokeWidth={3}
                name="Mediana Esperada (P50)"
              />
              <Line
                type="monotone"
                dataKey="p10Value"
                stroke="#d97706"
                strokeDasharray="4 4"
                strokeWidth={2}
                name="Escenario Adverso (P10)"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Calendario Mensual de Cobertura Vegetal y Ventanas de Suelo Desnudo */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Ventanas Estacionales de Cobertura y Suelo Desnudo (Ene – Dic)
            </h4>
            <p className="text-xs text-slate-500">
              Identifica meses críticos donde el lote queda expuesto a erosión y pérdida de humedad
              (patrón NDVI bajo).
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              highBareSoilMonthsCount >= 5
                ? 'bg-rose-100 text-rose-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {highBareSoilMonthsCount} meses críticos descubiertos
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-12">
          {activeEvaluation.monthlyBareSoilRisk.map((bareSoilFraction, monthIndex) => {
            const coverPercentage = Math.round((1 - bareSoilFraction) * 100);
            const badgeStyle = resolveMonthlyCoverBadge(bareSoilFraction);

            return (
              <div
                key={CALENDAR_MONTH_LABELS[monthIndex]}
                className={`flex flex-col items-center rounded-lg border px-1.5 py-2 text-center ${badgeStyle.containerClass}`}
              >
                <span className="text-[11px] font-bold">{CALENDAR_MONTH_LABELS[monthIndex]}</span>
                <span className="mt-0.5 font-mono text-xs font-semibold">{coverPercentage}%</span>
                <span className="text-[9px] uppercase tracking-tight opacity-85">
                  {badgeStyle.statusText}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Auditoría de Trade-offs: Ventajas, Desventajas y Vacíos de Información */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Ventajas y Resiliencia
          </h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
            {activeEvaluation.pros.map((proItem, proIndex) => (
              <li key={proIndex}>{proItem}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800">
            Desventajas y Riesgos
          </h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
            {activeEvaluation.cons.map((conItem, conIndex) => (
              <li key={conIndex}>{conItem}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
            Vacíos de Información Satelital
          </h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
            {activeEvaluation.informationGaps.map((gapItem, gapIndex) => (
              <li key={gapIndex}>{gapItem}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Asignación de cultivos por lote */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
          Secuencia Recomendada por Lote (4 Campañas)
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Lote</th>
                <th className="py-2">Año 1</th>
                <th className="py-2">Año 2</th>
                <th className="py-2">Año 3</th>
                <th className="py-2">Año 4</th>
              </tr>
            </thead>
            <tbody>
              {fieldLots.map((currentLot) => {
                const cropSequence = activeEvaluation.lotAssignments[currentLot.id] ?? [];

                return (
                  <tr key={currentLot.id} className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-800">{currentLot.name}</td>
                    {cropSequence.map((cropId, campaignIndex) => (
                      <td key={campaignIndex} className="py-2 text-slate-600">
                        {CROPS[cropId]?.name ?? cropId}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recordatorio de diseño centrado en el agricultor */}
      <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
        <strong>Herramienta de apoyo a la decisión:</strong> Estas proyecciones sintetizan datos
        satelitales de la NASA y coeficientes agronómicos regionales para explorar escenarios.{' '}
        <strong>No reemplazan</strong> el muestreo de suelo en lote, la observación directa ni el
        criterio del productor y su ingeniero agrónomo asesor.
      </div>
    </section>
  );
};
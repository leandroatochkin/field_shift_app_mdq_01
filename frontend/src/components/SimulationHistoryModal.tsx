/**
 * @file SimulationHistoryModal.tsx
 * @brief Modal interactivo para consultar, cargar y eliminar simulaciones guardadas previamente.
 */

import React, { useEffect } from 'react';
import { type SavedSimulationRecord } from '../infrastructure/simulationHistoryRepository';

/**
 * @brief Propiedades del componente SimulationHistoryModal.
 */
export interface SimulationHistoryModalProps {
  isOpen: boolean;
  records: SavedSimulationRecord[];
  onClose: () => void;
  onLoadRecord: (record: SavedSimulationRecord) => void;
  onDeleteRecord: (simulationId: string) => void;
}

/**
 * @brief Formatea una marca temporal ISO a fecha y hora legible local.
 * @param isoTimestamp Cadena de fecha en formato ISO-8601.
 * @returns Fecha y hora formateadas para lectura rápida.
 */
function formatSimulationDate(isoTimestamp: string): string {
  try {
    const parsedDate = new Date(isoTimestamp);
    return parsedDate.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoTimestamp;
  }
}

/**
 * @brief Renderiza el listado de simulaciones guardadas con resumen de escenario y acciones de carga.
 * @param props Estado de apertura, listado de registros y callbacks de carga/eliminación.
 * @returns Elemento JSX del modal o null si está cerrado.
 */
export const SimulationHistoryModal: React.FC<SimulationHistoryModalProps> = ({
  isOpen,
  records,
  onClose,
  onLoadRecord,
  onDeleteRecord,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleEscapeKey = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscapeKey);
    return () => window.removeEventListener('keydown', handleEscapeKey);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div>
            <h2 id="history-modal-title" className="text-base font-bold text-slate-900">
              Historial de Simulaciones Guardadas ({records.length})
            </h2>
            <p className="text-xs text-slate-500">
              Recuperá escenarios anteriores con sus lotes, datos de laboratorio, clima y
              estrategia elegida.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cerrar (Esc)
          </button>
        </div>

        {/* Lista de simulaciones */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {records.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Todavía no hay simulaciones guardadas
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Configurá tus lotes, ajustá las prioridades o el clima y presioná{' '}
                <strong>&ldquo;Guardar Simulación&rdquo;</strong> en el tablero de resultados.
              </p>
            </div>
          ) : (
            records.map((recordItem) => {
              const totalHectares = Number(
                recordItem.fieldLots
                  .reduce((hectareSum, currentLot) => hectareSum + currentLot.areaHa, 0)
                  .toFixed(1)
              );

              const chosenEvaluation =
                recordItem.evaluations.find(
                  (candidateEval) => candidateEval.strategyId === recordItem.chosenStrategyId
                ) ?? recordItem.evaluations[0];

              const finalYearSnapshot =
                chosenEvaluation?.yearlyTrajectory[chosenEvaluation.yearlyTrajectory.length - 1];

              const hasClimatePerturbation =
                recordItem.climatePerturbation.precipitationDeltaPercent !== 0 ||
                recordItem.climatePerturbation.temperatureDeltaCelsius !== 0;

              const hasLocalLabData = recordItem.fieldLots.some(
                (lotItem) =>
                  typeof lotItem.soilLabData?.phosphorusPpm === 'number' ||
                  typeof lotItem.soilLabData?.phLevel === 'number'
              );

              return (
                <div
                  key={recordItem.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{recordItem.title}</h3>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {formatSimulationDate(recordItem.createdAtIso)} · {recordItem.regionName} (
                        {recordItem.fieldLots.length} lotes · {totalHectares} ha)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasClimatePerturbation && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                          What-If: {recordItem.climatePerturbation.precipitationDeltaPercent >= 0 ? '+' : ''}
                          {recordItem.climatePerturbation.precipitationDeltaPercent}% lluvia / +
                          {recordItem.climatePerturbation.temperatureDeltaCelsius}°C
                        </span>
                      )}
                      {hasLocalLabData && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                          Con Lab. Local (P / pH)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Resumen de la decisión tomada y métricas proyectadas */}
                  {chosenEvaluation && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-500">Estrategia elegida: </span>
                        <strong className="text-emerald-800">
                          {chosenEvaluation.strategyName}
                        </strong>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({chosenEvaluation.weightedScore}/100)
                        </span>
                      </div>

                      {finalYearSnapshot && (
                        <div className="flex gap-3 font-mono text-[11px] text-slate-700">
                          <span>
                            P10:{' '}
                            <strong>
                              USD {finalYearSnapshot.grossMarginTotalUsd.p10.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            P50:{' '}
                            <strong>
                              USD {finalYearSnapshot.grossMarginTotalUsd.p50.toLocaleString()}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Acciones */}
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(recordItem.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      Eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadRecord(recordItem)}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                    >
                      Cargar en el Tablero
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
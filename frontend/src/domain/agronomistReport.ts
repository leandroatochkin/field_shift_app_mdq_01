/**
 * @file agronomistReport.ts
 * @brief Generador puro de reportes ejecutivos y órdenes de muestreo en Markdown para validación a campo.
 */

import { CROPS } from './crops';
import {
  type ClimateScenarioPerturbation,
  type FarmerPriorities,
  type FieldLot,
  type SoilType,
  type StrategyEvaluation,
} from './types';

/**
 * @brief Parámetros requeridos para construir la hoja de ruta agronómica.
 */
export interface AgronomistReportInput {
  regionName: string;
  fieldLots: FieldLot[];
  activeEvaluation: StrategyEvaluation;
  climatePerturbation: ClimateScenarioPerturbation;
  priorities: FarmerPriorities;
}

/** @brief Nombres legibles de textura edáfica para el reporte impreso. */
const SOIL_DISPLAY_NAMES: Record<SoilType, string> = {
  sandy: 'Loma Arenosa',
  loam: 'Franco Profundo',
  clay: 'Arcilloso',
  degraded: 'Degradado',
};

/**
 * @brief Construye un documento Markdown estructurado con el plan de rotación y tareas de campo.
 * @param input Contexto regional, lotes, estrategia seleccionada, prioridades y escenario climático.
 * @returns Cadena en formato Markdown lista para descargar o imprimir.
 */
export function buildAgronomistRoadmapMarkdown(input: AgronomistReportInput): string {
  const { regionName, fieldLots, activeEvaluation, climatePerturbation, priorities } = input;

  const generatedDateLabel = new Date().toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const totalAreaHa = Number(
    fieldLots
      .reduce((areaSum, currentLot) => areaSum + currentLot.areaHa, 0)
      .toFixed(1)
  );

  const finalYearTrajectory =
    activeEvaluation.yearlyTrajectory[activeEvaluation.yearlyTrajectory.length - 1];

  const criticalBareMonthsCount = activeEvaluation.monthlyBareSoilRisk.filter(
    (bareFraction) => bareFraction >= 0.7
  ).length;

  const waterPriorityPct = Math.round(priorities.waterStability * 100);
  const soilPriorityPct = Math.round(priorities.soilHealth * 100);
  const marginPriorityPct = Math.round(priorities.economicMargin * 100);

  const precipSign = climatePerturbation.precipitationDeltaPercent >= 0 ? '+' : '';
  const climateScenarioLabel =
    climatePerturbation.precipitationDeltaPercent === 0 &&
    climatePerturbation.temperatureDeltaCelsius === 0
      ? 'Serie histórica NASA POWER sin perturbación (0% lluvia / +0 °C)'
      : `Escenario What-If (${precipSign}${climatePerturbation.precipitationDeltaPercent}% precipitación / +${climatePerturbation.temperatureDeltaCelsius} °C)`;

  const lotTableRows = fieldLots
    .map((currentLot) => {
      const assignedCrops = activeEvaluation.lotAssignments[currentLot.id] ?? [];
      const cropLabels = [0, 1, 2, 3].map(
        (campaignIdx) => CROPS[assignedCrops[campaignIdx]]?.name ?? '—'
      );

      const phosphorusLabel =
        typeof currentLot.soilLabData?.phosphorusPpm === 'number'
          ? `${currentLot.soilLabData.phosphorusPpm} ppm`
          : 'Sin dato';
      const phLabel =
        typeof currentLot.soilLabData?.phLevel === 'number'
          ? `${currentLot.soilLabData.phLevel}`
          : 'Sin dato';

      return `| ${currentLot.name} | ${currentLot.areaHa} ha | ${SOIL_DISPLAY_NAMES[currentLot.soilType]} | ${currentLot.initialMoistureMm} mm | P: ${phosphorusLabel} / pH: ${phLabel} | ${cropLabels[0]} | ${cropLabels[1]} | ${cropLabels[2]} | ${cropLabels[3]} |`;
    })
    .join('\n');

  const fieldChecklistItems: string[] = [];

  if (activeEvaluation.spatialUncertaintyWarning) {
    fieldChecklistItems.push(
      `- [ ] **Validar escala sub-píxel:** ${activeEvaluation.spatialUncertaintyWarning}`
    );
  }

  activeEvaluation.soilChemistryAlerts.forEach((chemistryAlert) => {
    fieldChecklistItems.push(`- [ ] **Corrección nutricional / pH:** ${chemistryAlert}`);
  });

  activeEvaluation.informationGaps.forEach((gapDescription) => {
    fieldChecklistItems.push(`- [ ] **Relevamiento a campo:** ${gapDescription}`);
  });

  const prosListMarkdown = activeEvaluation.pros
    .map((proItem) => `- ${proItem}`)
    .join('\n');

  const consListMarkdown = activeEvaluation.cons
    .map((conItem) => `- ${conItem}`)
    .join('\n');

  return [
    `# Hoja de Ruta Agronómica · FieldShift DSS`,
    `**Fecha de emisión:** ${generatedDateLabel}  `,
    `**Región / Establecimiento:** ${regionName} (${fieldLots.length} lotes · ${totalAreaHa} ha totales)  `,
    `**Estrategia Seleccionada:** ${activeEvaluation.strategyName} (Puntaje ponderado: ${activeEvaluation.weightedScore}/100)`,
    ``,
    `---`,
    ``,
    `## 1. Criterios de Decisión y Escenario Climático`,
    `- **Ponderación del productor:** Estabilidad Hídrica **${waterPriorityPct}%** · Salud de Suelo **${soilPriorityPct}%** · Margen Bruto **${marginPriorityPct}%**`,
    `- **Forzante meteorológico:** ${climateScenarioLabel}`,
    `- **Cobertura vegetal anual:** ${12 - criticalBareMonthsCount} de 12 meses con cobertura activa (${criticalBareMonthsCount} meses críticos de suelo desnudo).`,
    ``,
    `## 2. Proyección de Riesgo al Horizonte de 4 Campañas (Bandas NASA POWER)`,
    finalYearTrajectory
      ? [
          `| Dimensión Evaluada | Escenario Adverso (P10) | Mediana Esperada (P50) | Escenario Favorable (P90) |`,
          `| :--- | :---: | :---: | :---: |`,
          `| **Margen Bruto Total** | USD ${finalYearTrajectory.grossMarginTotalUsd.p10.toLocaleString()} | USD ${finalYearTrajectory.grossMarginTotalUsd.p50.toLocaleString()} | USD ${finalYearTrajectory.grossMarginTotalUsd.p90.toLocaleString()} |`,
          `| **Reserva Hídrica Residual** | ${finalYearTrajectory.waterBalance.p10} mm | ${finalYearTrajectory.waterBalance.p50} mm | ${finalYearTrajectory.waterBalance.p90} mm |`,
          `| **Salud Estructural de Suelo** | ${finalYearTrajectory.soilOrganicDelta.p10 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p10} pts | ${finalYearTrajectory.soilOrganicDelta.p50 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p50} pts | ${finalYearTrajectory.soilOrganicDelta.p90 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p90} pts |`,
        ].join('\n')
      : `_Sin datos de trayectoria disponibles._`,
    ``,
    `## 3. Secuencia Recomendada por Parcela (4 Campañas)`,
    `| Lote | Sup. | Suelo | Humedad SMAP | Lab. Local | Año 1 | Año 2 | Año 3 | Año 4 |`,
    `| :--- | :---: | :--- | :---: | :--- | :--- | :--- | :--- | :--- |`,
    lotTableRows,
    ``,
    `## 4. Orden de Muestreo y Validación a Campo (Human-in-the-Loop)`,
    `> Los sensores orbitales (SMAP 9 km / NASA POWER 50 km) no detectan química subsuperficial ni micro-relieve. Completar las siguientes verificaciones antes de ejecutar la siembra:`,
    ``,
    ...fieldChecklistItems,
    ``,
    `## 5. Balance de Compromisos (Trade-Offs)`,
    `**Ventajas esperadas:**`,
    prosListMarkdown || `- Sin ventajas registradas.`,
    ``,
    `**Riesgos y costos de oportunidad:**`,
    consListMarkdown || `- Sin riesgos adicionales registrados.`,
    ``,
    `---`,
    `_Nota: Documento generado por FieldShift DSS como herramienta de apoyo a la decisión. No reemplaza el diagnóstico presencial ni la prescripción de un ingeniero agrónomo matriculado._`,
  ].join('\n');
}

/**
 * @brief Genera un nombre de archivo seguro y legible para descargar la hoja de ruta.
 * @param strategyName Nombre de la estrategia elegida.
 * @returns Nombre de archivo con extensión .md.
 */
export function buildRoadmapFilename(strategyName: string): string {
  const normalizedSlug = strategyName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const dateStamp = new Date().toISOString().slice(0, 10);
  return `hoja-de-ruta-${normalizedSlug || 'fieldshift'}-${dateStamp}.md`;
}
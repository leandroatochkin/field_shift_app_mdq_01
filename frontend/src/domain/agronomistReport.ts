/**
 * @file agronomistReport.ts
 * @brief Pure Markdown generator for executive agronomic roadmaps and field scouting checklists.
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
 * @brief Input parameters required to compile the agronomist roadmap report.
 */
export interface AgronomistReportInput {
  regionName: string;
  fieldLots: FieldLot[];
  activeEvaluation: StrategyEvaluation;
  climatePerturbation: ClimateScenarioPerturbation;
  priorities: FarmerPriorities;
}

/** @brief Human-readable soil texture labels for exported reports. */
const SOIL_DISPLAY_NAMES: Record<SoilType, string> = {
  sandy: 'Sandy Ridge',
  loam: 'Deep Loam',
  clay: 'Clay',
  degraded: 'Degraded',
};

/**
 * @brief Builds a structured Markdown document containing the rotation plan and field verification tasks.
 * @param input Regional context, parcels, selected strategy, priorities, and climate scenario.
 * @returns Formatted Markdown string ready for download or printing.
 */
export function buildAgronomistRoadmapMarkdown(input: AgronomistReportInput): string {
  const { regionName, fieldLots, activeEvaluation, climatePerturbation, priorities } = input;

  const generatedDateLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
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
      ? 'Historical NASA POWER baseline (0% precipitation / +0 °C)'
      : `What-If Climate Scenario (${precipSign}${climatePerturbation.precipitationDeltaPercent}% precipitation / +${climatePerturbation.temperatureDeltaCelsius} °C)`;

  const lotTableRows = fieldLots
    .map((currentLot) => {
      const assignedCrops = activeEvaluation.lotAssignments[currentLot.id] ?? [];
      const cropLabels = [0, 1, 2, 3].map(
        (campaignIdx) => CROPS[assignedCrops[campaignIdx]]?.name ?? '—'
      );

      const phosphorusLabel =
        typeof currentLot.soilLabData?.phosphorusPpm === 'number'
          ? `${currentLot.soilLabData.phosphorusPpm} ppm`
          : 'No data';
      const phLabel =
        typeof currentLot.soilLabData?.phLevel === 'number'
          ? `${currentLot.soilLabData.phLevel}`
          : 'No data';

      return `| ${currentLot.name} | ${currentLot.areaHa} ha | ${SOIL_DISPLAY_NAMES[currentLot.soilType]} | ${currentLot.initialMoistureMm} mm | P: ${phosphorusLabel} / pH: ${phLabel} | ${cropLabels[0]} | ${cropLabels[1]} | ${cropLabels[2]} | ${cropLabels[3]} |`;
    })
    .join('\n');

  const fieldChecklistItems: string[] = [];

  if (activeEvaluation.spatialUncertaintyWarning) {
    fieldChecklistItems.push(
      `- [ ] **Validate sub-pixel scale:** ${activeEvaluation.spatialUncertaintyWarning}`
    );
  }

  activeEvaluation.soilChemistryAlerts.forEach((chemistryAlert) => {
    fieldChecklistItems.push(`- [ ] **Nutrient / pH correction:** ${chemistryAlert}`);
  });

  activeEvaluation.informationGaps.forEach((gapDescription) => {
    fieldChecklistItems.push(`- [ ] **Field scouting task:** ${gapDescription}`);
  });

  const prosListMarkdown = activeEvaluation.pros
    .map((proItem) => `- ${proItem}`)
    .join('\n');

  const consListMarkdown = activeEvaluation.cons
    .map((conItem) => `- ${conItem}`)
    .join('\n');

  return [
    `# Agronomic Action Roadmap · FieldShift DSS`,
    `**Date Issued:** ${generatedDateLabel}  `,
    `**Region / Farm:** ${regionName} (${fieldLots.length} parcels · ${totalAreaHa} ha total)  `,
    `**Selected Strategy:** ${activeEvaluation.strategyName} (Weighted Score: ${activeEvaluation.weightedScore}/100)`,
    ``,
    `---`,
    ``,
    `## 1. Decision Priorities & Climate Forcing`,
    `- **Farmer Priority Weights:** Water Stability **${waterPriorityPct}%** · Soil Health **${soilPriorityPct}%** · Gross Margin **${marginPriorityPct}%**`,
    `- **Meteorological Forcing:** ${climateScenarioLabel}`,
    `- **Annual Living Cover:** ${12 - criticalBareMonthsCount} of 12 months covered (${criticalBareMonthsCount} high-exposure bare soil months).`,
    ``,
    `## 2. 4-Season Risk Projection (NASA POWER Uncertainty Bands)`,
    finalYearTrajectory
      ? [
          `| Dimension | Downside Scenario (P10) | Expected Median (P50) | Upside Scenario (P90) |`,
          `| :--- | :---: | :---: | :---: |`,
          `| **Total Gross Margin** | USD ${finalYearTrajectory.grossMarginTotalUsd.p10.toLocaleString()} | USD ${finalYearTrajectory.grossMarginTotalUsd.p50.toLocaleString()} | USD ${finalYearTrajectory.grossMarginTotalUsd.p90.toLocaleString()} |`,
          `| **Residual Soil Moisture** | ${finalYearTrajectory.waterBalance.p10} mm | ${finalYearTrajectory.waterBalance.p50} mm | ${finalYearTrajectory.waterBalance.p90} mm |`,
          `| **Structural Soil Health** | ${finalYearTrajectory.soilOrganicDelta.p10 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p10} pts | ${finalYearTrajectory.soilOrganicDelta.p50 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p50} pts | ${finalYearTrajectory.soilOrganicDelta.p90 >= 0 ? '+' : ''}${finalYearTrajectory.soilOrganicDelta.p90} pts |`,
        ].join('\n')
      : `_No trajectory data available._`,
    ``,
    `## 3. Recommended Crop Sequence by Parcel (4 Seasons)`,
    `| Parcel | Area | Soil Texture | SMAP Moisture | Local Lab | Year 1 | Year 2 | Year 3 | Year 4 |`,
    `| :--- | :---: | :--- | :---: | :--- | :--- | :--- | :--- | :--- |`,
    lotTableRows,
    ``,
    `## 4. Field Verification & Sampling Order (Human-in-the-Loop)`,
    `> Orbital sensors (SMAP 9 km / NASA POWER 50 km) cannot detect subsurface soil chemistry or micro-topography. Complete the following ground checks prior to planting:`,
    ``,
    ...fieldChecklistItems,
    ``,
    `## 5. Trade-Off Audit`,
    `**Expected Advantages:**`,
    prosListMarkdown || `- None recorded.`,
    ``,
    `**Risks & Opportunity Costs:**`,
    consListMarkdown || `- None recorded.`,
    ``,
    `---`,
    `_Disclaimer: Generated by FieldShift DSS as a decision-support aid. Does not replace in-field soil sampling or the professional judgment of a certified agronomist._`,
  ].join('\n');
}

/**
 * @brief Generates a clean, URL-safe filename for downloading the agronomic roadmap.
 * @param strategyName Name of the selected rotation strategy.
 * @returns Filename ending in .md.
 */
export function buildRoadmapFilename(strategyName: string): string {
  const normalizedSlug = strategyName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const dateStamp = new Date().toISOString().slice(0, 10);
  return `agronomic-roadmap-${normalizedSlug || 'fieldshift'}-${dateStamp}.md`;
}
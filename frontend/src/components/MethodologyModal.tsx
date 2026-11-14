/**
 * @file MethodologyModal.tsx
 * @brief Modal documenting NASA Earth observation datasets, multi-resolution fusion, equations, and farmer glossary.
 */

import React from 'react';

/**
 * @brief Props for MethodologyModal.
 */
export interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * @brief Renders scientific documentation, spatial scale harmonization, and an agronomic glossary.
 * @param props Modal visibility flag and close callback.
 * @returns JSX element with methodology documentation or null when closed.
 */
export const MethodologyModal: React.FC<MethodologyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Scientific Methodology, Multi-Scale Data Fusion & Glossary
            </h2>
            <p className="text-xs text-slate-500">
              Parametric agro-hydrological surrogate model powered by 15-year NASA historical risk
              analysis
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs leading-relaxed text-slate-700">
          <section>
            <h3 className="font-bold text-slate-900">1. NASA Earth Observation Datasets</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>NASA POWER (2011–2025):</strong> Daily time series of bias-corrected
                precipitation (<code>PRECTOTCORR</code>), maximum temperature (<code>T2M_MAX</code>
                ), minimum temperature (<code>T2M_MIN</code>), and root-zone wetness (
                <code>GWETROOT</code>).
              </li>
              <li>
                <strong>NASA SMAP (Soil Moisture Active Passive):</strong> Initial profile soil
                moisture used to initialize parcel-level water balance simulations.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">
              2. Multi-Resolution Harmonization (Satellite vs. Field Parcel)
            </h3>
            <p className="mt-1">
              Orbital sensors operate on coarse spatial grids compared to individual farm fields.
              FieldShift DSS harmonizes both scales through local soil parameterization:
            </p>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-1.5">Data Source</th>
                    <th className="px-3 py-1.5">Native Resolution</th>
                    <th className="px-3 py-1.5">Role in Model Fusion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3 py-1.5 font-medium">NASA POWER / GPM</td>
                    <td className="px-3 py-1.5 font-mono">~50 km (0.5° × 0.625°)</td>
                    <td className="px-3 py-1.5">
                      Interannual meteorological forcing across 15 real growing seasons.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium">NASA SMAP</td>
                    <td className="px-3 py-1.5 font-mono">~9 km (8,100 ha)</td>
                    <td className="px-3 py-1.5">
                      Baseline soil moisture; triggers uncertainty notice when farm &lt; 150 ha.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium">Farmer Parcel Polygons</td>
                    <td className="px-3 py-1.5 font-mono">Field scale (10–500 ha)</td>
                    <td className="px-3 py-1.5">
                      Downscales regional rainfall via local soil texture, retention, and lab tests.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">3. Biophysical Rules & Literature</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>Monoculture penalty (-15%):</strong> Repeating the same botanical family
                reduces expected yield due to soil-borne pathogens and allelopathy (Crookston et
                al., 1991, <em>Agronomy Journal</em>).
              </li>
              <li>
                <strong>Biological nitrogen synergy (+12%):</strong> Planting extractive cereals
                following legumes or cover crops boosts available nitrogen (Tonitto et al., 2006).
              </li>
              <li>
                <strong>Heat (&gt;34 °C) & frost (&le;2 °C) stress:</strong> Penalizes sensitive
                crops during flowering or establishment using FAO-56 coefficients.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">4. Farmer Quick-Reference Glossary</h3>
            <dl className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Crop Evapotranspiration (ETc)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Combined water evaporated from bare soil plus water transpired by the crop to
                  produce biomass and grain.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Soil Moisture Anomaly</dt>
                <dd className="mt-0.5 text-slate-600">
                  Departure between current root-zone stored water (SMAP) and the multi-year
                  historical average for that date.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Vegetation Index (NDVI)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Satellite measure of canopy greenness. Persistent low values indicate bare soil
                  and elevated erosion risk.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Agronomic Frost Risk</dt>
                <dd className="mt-0.5 text-slate-600">
                  Frequency of days with 2 m minimum temperature &le; 2 °C (~0 °C at canopy level)
                  during sensitive growth stages.
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
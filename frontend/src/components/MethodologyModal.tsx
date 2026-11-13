/**
 * @file MethodologyModal.tsx
 * @brief Ventana modal que documenta datasets NASA, fusión de resoluciones, fórmulas y glosario agronómico.
 */

import React from 'react';

/**
 * @brief Propiedades del componente MethodologyModal.
 */
export interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * @brief Renderiza el detalle técnico, fusión de escalas y glosario para productores.
 * @param props Estado de visibilidad del modal y función de cierre.
 * @returns Elemento JSX con la documentación metodológica o null si está cerrado.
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
              Metodología Científica, Fusión de Datos y Glosario
            </h2>
            <p className="text-xs text-slate-500">
              Modelo sustituto agro-hidrológico paramétrico con análisis de riesgo histórico NASA
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Cerrar
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs leading-relaxed text-slate-700">
          <section>
            <h3 className="font-bold text-slate-900">1. Datasets de Observación Terrestre NASA</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>NASA POWER (2011–2025):</strong> Series diarias de precipitación corregida
                (<code>PRECTOTCORR</code>), temperatura máxima (<code>T2M_MAX</code>), temperatura
                mínima (<code>T2M_MIN</code>) y humedad radicular (<code>GWETROOT</code>).
              </li>
              <li>
                <strong>NASA SMAP (Soil Moisture Active Passive):</strong> Humedad inicial del
                perfil utilizada para inicializar el balance hídrico diferencial por parcela.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">
              2. Armonización Multi-Resolución (Satélite vs. Lote)
            </h3>
            <p className="mt-1">
              Los sensores orbitales operan en grillas gruesas respecto a un potrero individual.
              El sistema armoniza ambas escalas mediante parametrización edáfica local:
            </p>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-1.5">Fuente de Datos</th>
                    <th className="px-3 py-1.5">Resolución Nativa</th>
                    <th className="px-3 py-1.5">Rol en la Fusión del Modelo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3 py-1.5 font-medium">NASA POWER / GPM</td>
                    <td className="px-3 py-1.5 font-mono">~50 km (0.5° × 0.625°)</td>
                    <td className="px-3 py-1.5">
                      Forzante meteorológico interanual (15 campañas reales).
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium">NASA SMAP</td>
                    <td className="px-3 py-1.5 font-mono">~9 km (8,100 ha)</td>
                    <td className="px-3 py-1.5">
                      Condición hídrica inicial; dispara alerta si el establecimiento &lt; 150 ha.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium">Polígonos del Productor</td>
                    <td className="px-3 py-1.5 font-mono">Escala lote (10–500 ha)</td>
                    <td className="px-3 py-1.5">
                      Desagrega la lluvia regional según textura y retención de cada lote.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">3. Reglas Biofísicas y Referencias</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>Penalización por monocultivo (-15%):</strong> Repetir la misma familia
                botánica reduce el rendimiento esperado por patógenos edáficos y alelopatía
                (Crookston et al., 1991, <em>Agronomy Journal</em>).
              </li>
              <li>
                <strong>Sinergia de fijación biológica (+12%):</strong> Sembrar gramíneas
                extractivas detrás de leguminosas o cultivos de servicio mejora el nitrógeno
                disponible (Tonitto et al., 2006).
              </li>
              <li>
                <strong>Estrés térmico (&gt;34 °C) y heladas (&le;2 °C):</strong> Penalizan
                cultivos sensibles en floración o implantación según coeficientes FAO-56.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">
              4. Glosario Rápido de Indicadores para el Productor
            </h3>
            <dl className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Evapotranspiración (ETc)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Suma del agua evaporada desde el suelo desnudo más la transpirada por el cultivo
                  para producir biomasa y grano.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Anomalía de Humedad de Suelo</dt>
                <dd className="mt-0.5 text-slate-600">
                  Diferencia entre el agua almacenada hoy en el perfil radicular (SMAP) y el
                  promedio histórico de esa misma fecha.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Índice Verde (NDVI)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Indicador satelital de vigor vegetal. Valores bajos persistentes señalan suelo
                  desnudo y mayor riesgo de erosión.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="font-bold text-slate-800">Riesgo de Helada Agronómica</dt>
                <dd className="mt-0.5 text-slate-600">
                  Frecuencia de días con temperatura mínima &le; 2 °C a 2 m (equivalente a ~0 °C a
                  nivel de cultivo) en siembra o llenado.
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
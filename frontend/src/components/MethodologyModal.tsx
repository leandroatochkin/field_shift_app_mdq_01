/**
 * @file MethodologyModal.tsx
 * @brief Ventana modal que documenta los datasets NASA, fórmulas agronómicas y supuestos de incertidumbre.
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
 * @brief Renderiza el detalle técnico y bibliográfico del motor de simulación.
 * @param props Estado de visibilidad del modal y función de cierre.
 * @returns Elemento JSX con la documentación metodológica o null si está cerrado.
 */
export const MethodologyModal: React.FC<MethodologyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Metodología Científica y Fuentes NASA
            </h2>
            <p className="text-xs text-slate-500">
              Modelo sustituto agro-hidrológico paramétrico con análisis de riesgo histórico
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

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-700">
          <section>
            <h3 className="font-bold text-slate-900">1. Datasets de Observación Terrestre</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>NASA POWER (2011–2025):</strong> Series diarias de precipitación corregida
                (<code>PRECTOTCORR</code>) y temperatura máxima a 2 m (<code>T2M_MAX</code>) para
                cuantificar oferta hídrica estival y días de estrés térmico (&gt;34 °C).
              </li>
              <li>
                <strong>NASA SMAP (Soil Moisture Active Passive):</strong> Humedad inicial del
                perfil utilizada para inicializar el balance hídrico diferencial por lote.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">2. Reglas Biofísicas y Referencias</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>Penalización por monocultivo (-15%):</strong> Repetir la misma familia
                botánica reduce el rendimiento esperado por presión de patógenos edáficos y
                alelopatía (Crookston et al., 1991, <em>Agronomy Journal</em>).
              </li>
              <li>
                <strong>Sinergia de fijación biológica (+12%):</strong> Sembrar gramíneas
                extractivas detrás de leguminosas o cultivos de servicio mejora la disponibilidad
                de nitrógeno mineral (Tonitto et al., 2006).
              </li>
              <li>
                <strong>Estrés térmico en floración:</strong> Días con máximas superiores a 34 °C
                penalizan cultivos sensibles como maíz según su tolerancia térmica (FAO Irrigation
                &amp; Drainage Paper 56).
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-slate-900">3. Cuantificación de Incertidumbre</h3>
            <p className="mt-1">
              En lugar de proyectar con un año climático promedio, cada estrategia se evalúa contra
              las <strong>15 campañas reales de NASA POWER</strong>. Los gráficos de abanico
              muestran el percentil <strong>P10</strong> (años secos severos tipo La Niña),{' '}
              <strong>P50</strong> (mediana) y <strong>P90</strong> (años húmedos), además de
              alertar sobre la diferencia de escala frente al píxel nativo de SMAP (~9 km).
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
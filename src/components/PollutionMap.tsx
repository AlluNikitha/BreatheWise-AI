import L from 'leaflet';
import { Compass, Info } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { EnvironmentalSnapshot } from '../types/breathewise';
import { formatTimestamp, getUsAqiCategory } from '../utils/aqi';

interface PollutionMapProps {
  env: EnvironmentalSnapshot;
}

export function PollutionMap({ env }: PollutionMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const { latitude, longitude, name } = env.location;
  const aqi = env.current.usAqi;
  const pm25 = env.current.pm25;
  const category = getUsAqiCategory(aqi);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    map.setView([latitude, longitude], 11, { animate: true });

    // Model-grid footprint circle (~11km radius representative of CAMS grid cell)
    L.circle([latitude, longitude], {
      radius: 11000,
      color: category.accentHex,
      weight: 1.5,
      opacity: 0.75,
      fillColor: category.accentHex,
      fillOpacity: 0.16,
    }).addTo(group);

    const marker = L.circleMarker([latitude, longitude], {
      radius: 9,
      color: '#ECF3EF',
      weight: 2.5,
      fillColor: category.accentHex,
      fillOpacity: 0.95,
    }).addTo(group);

    const safeName = name
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const popupHtml = `
      <div style="min-width: 210px; line-height: 1.5;">
        <div style="font-weight: 700; font-size: 14px; margin-bottom: 4px;">${safeName}</div>
        <div style="font-size: 12px; color: #94A39B; margin-bottom: 6px;">
          ${latitude.toFixed(4)}, ${longitude.toFixed(4)}
        </div>
        <div style="font-size: 13px;">
          US AQI: <strong style="color: ${category.accentHex};">${aqi !== null ? Math.round(aqi) : 'N/A'}</strong> (${category.label})
        </div>
        <div style="font-size: 12px;">
          PM2.5: <strong>${pm25 !== null ? `${pm25.toFixed(1)} µg/m³` : 'Unavailable'}</strong>
        </div>
        <div style="font-size: 11px; color: #94A39B; margin-top: 6px;">
          ${env.isDemo ? 'Demo sample scenario' : 'Open-Meteo CAMS regional grid estimate'}<br/>
          Updated: ${formatTimestamp(env.fetchedAt)}
        </div>
      </div>
    `;

    marker.bindPopup(popupHtml).openPopup();
  }, [latitude, longitude, name, aqi, pm25, category.accentHex, category.label, env.isDemo, env.fetchedAt]);

  function handleRecenter() {
    mapRef.current?.setView([latitude, longitude], 11, { animate: true });
  }

  return (
    <div className="glass-surface rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#ECF3EF]">
            Atmospheric Coverage Map
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            OpenStreetMap base layer · Selected coordinate &amp; Copernicus CAMS ~11 km model grid cell
          </p>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Compass className="w-3.5 h-3.5 text-emerald-400" />
          <span>Recenter Map</span>
        </button>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-white/10 h-80 sm:h-96">
        <div ref={containerRef} className="w-full h-full z-0" />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-400">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
          <span>
            {env.coverageNote} No synthetic neighborhood hotspots or unverified street sensors are plotted.
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-300 shrink-0">
          Grid Center: {latitude.toFixed(3)}, {longitude.toFixed(3)}
        </span>
      </div>
    </div>
  );
}

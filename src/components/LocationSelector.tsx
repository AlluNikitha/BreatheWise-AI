import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ipLocateApi, reverseGeocodeApi, searchLocationsApi } from '../services/apiClient';
import type { LocationInfo } from '../types/breathewise';

interface LocationSelectorProps {
  currentLocation: LocationInfo;
  onSelectLocation: (loc: LocationInfo) => void;
  isDemoMode: boolean;
  onExitDemoMode?: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

const PRESET_CITIES: LocationInfo[] = [
  { name: 'Hyderabad', admin1: 'Telangana', country: 'India', latitude: 17.385, longitude: 78.4867 },
  { name: 'New Delhi', admin1: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.209 },
  { name: 'Mumbai', admin1: 'Maharashtra', country: 'India', latitude: 19.076, longitude: 72.8777 },
  { name: 'Bengaluru', admin1: 'Karnataka', country: 'India', latitude: 12.9716, longitude: 77.5946 },
  { name: 'London', admin1: 'England', country: 'United Kingdom', latitude: 51.5072, longitude: -0.1276 },
  { name: 'San Francisco', admin1: 'California', country: 'United States', latitude: 37.7749, longitude: -122.4194 },
];

export function LocationSelector({
  currentLocation,
  onSelectLocation,
  isDemoMode,
  onExitDemoMode,
  inputRef: externalInputRef,
}: LocationSelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationInfo[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = externalInputRef ?? internalInputRef;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const list = await searchLocationsApi(trimmed);
        setResults(list);
        setOpen(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'City search failed');
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => window.clearTimeout(timer);
  }, [query]);

  function pickLocation(loc: LocationInfo, notice?: string) {
    if (isDemoMode && onExitDemoMode) {
      onExitDemoMode();
    }
    onSelectLocation(loc);
    setQuery('');
    setResults([]);
    setOpen(false);
    setError(null);
    setInfoNotice(notice ?? null);
  }

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (results.length > 0) {
      pickLocation(results[0]);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const list = await searchLocationsApi(trimmed);
      if (list.length > 0) {
        pickLocation(list[0]);
      } else {
        setResults([]);
        setOpen(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'City search failed');
    } finally {
      setSearching(false);
    }
  }

  function getBrowserCoords(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('Geolocation unsupported'));
        return;
      }
      try {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 5500,
          maximumAge: 300000,
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function handleGeolocate() {
    setLocating(true);
    setError(null);
    setInfoNotice(null);

    try {
      const pos = await getBrowserCoords();
      try {
        const resolved = await reverseGeocodeApi(pos.coords.latitude, pos.coords.longitude);
        pickLocation(resolved);
      } catch {
        pickLocation({
          name: `My Location (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      }
    } catch {
      // Seamless global fallback when browser GPS is denied, blocked by iframe policy, or times out
      try {
        const ipLocation = await ipLocateApi();
        pickLocation(
          ipLocation,
          `Approximate city (${ipLocation.name}) detected via network IP because browser GPS is unavailable or blocked. Search any city or lat, lon above to refine.`
        );
      } catch {
        setError(
          'Unable to auto-detect your location on this network. Please search your city or enter coordinates (e.g., 17.38, 78.48) above.'
        );
      }
    } finally {
      setLocating(false);
    }
  }

  return (
    <div ref={wrapperRef} className="space-y-3">
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-emerald-400/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search any city or lat, lon (active: ${currentLocation.name})...`}
            aria-label="Search city, region, or coordinates"
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#091410] border border-white/10 text-sm text-[#ECF3EF] placeholder:text-slate-400 focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/40 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {open && (results.length > 0 || searching || query.trim().length >= 2) && (
            <div className="absolute z-40 left-0 right-0 mt-1.5 rounded-xl bg-[#0D1A15] border border-white/12 shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
              {searching && (
                <div className="px-4 py-3 text-xs text-slate-300">Searching Open-Meteo geocoder...</div>
              )}
              {!searching && results.length === 0 && query.trim().length >= 2 && (
                <div className="px-4 py-3 text-xs text-slate-400">
                  No matching cities found for &ldquo;{query}&rdquo;.
                </div>
              )}
              {results.map((loc) => (
                <button
                  key={`${loc.name}-${loc.latitude}-${loc.longitude}`}
                  type="button"
                  onClick={() => pickLocation(loc)}
                  className="w-full text-left px-4 py-2.5 hover:bg-emerald-500/10 border-b border-white/5 last:border-none flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="truncate">
                      <span className="text-sm font-medium text-[#ECF3EF]">{loc.name}</span>
                      <span className="text-xs text-slate-400 ml-2">
                        {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleGeolocate}
          disabled={locating}
          className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
        >
          <LocateFixed className="w-4 h-4" />
          <span>{locating ? 'Detecting...' : 'Use My Location'}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400">Quick locations:</span>
        {PRESET_CITIES.map((city) => {
          const active =
            !isDemoMode &&
            Math.abs(city.latitude - currentLocation.latitude) < 0.05 &&
            Math.abs(city.longitude - currentLocation.longitude) < 0.05;
          return (
            <button
              key={city.name}
              type="button"
              onClick={() => pickLocation(city)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-500 text-[#06120D]'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/8'
              }`}
            >
              {city.name}
            </button>
          );
        })}
      </div>

      {infoNotice && (
        <p className="text-xs text-teal-200 bg-teal-950/40 border border-teal-500/30 rounded-lg px-3 py-2">
          {infoNotice}
        </p>
      )}

      {error && (
        <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}

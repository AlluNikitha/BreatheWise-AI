export interface TransportModeSpec {
  id: 'solo_car' | 'two_wheeler' | 'carpool' | 'public_transit' | 'cycling' | 'walking';
  label: string;
  gramsCo2PerKm: number;
  assumptionNote: string;
  activeExertion: boolean;
  weatherSensitive: boolean;
}

/**
 * Approximate passenger-km lifecycle tailpipe CO2e factors derived from
 * UK DEFRA / IPCC urban transport averages (rounded for transparent comparison).
 */
export const TRANSPORT_MODES: TransportModeSpec[] = [
  {
    id: 'solo_car',
    label: 'Solo Petrol Car',
    gramsCo2PerKm: 171,
    assumptionNote: 'Average medium petrol passenger vehicle, single occupancy (~171 g CO₂/km).',
    activeExertion: false,
    weatherSensitive: false,
  },
  {
    id: 'two_wheeler',
    label: 'Motorbike / Scooter',
    gramsCo2PerKm: 83,
    assumptionNote: 'Average 125cc–250cc urban petrol two-wheeler (~83 g CO₂/km).',
    activeExertion: false,
    weatherSensitive: true,
  },
  {
    id: 'carpool',
    label: 'Carpool (2–3 Riders)',
    gramsCo2PerKm: 68,
    assumptionNote: 'Shared passenger car assuming 2.5 occupants (~68 g CO₂/passenger-km).',
    activeExertion: false,
    weatherSensitive: false,
  },
  {
    id: 'public_transit',
    label: 'Public Bus / Metro',
    gramsCo2PerKm: 49,
    assumptionNote: 'Blended urban bus & electric metro rail average (~49 g CO₂/passenger-km).',
    activeExertion: false,
    weatherSensitive: false,
  },
  {
    id: 'cycling',
    label: 'Bicycle',
    gramsCo2PerKm: 0,
    assumptionNote: 'Zero tailpipe emissions (0 g CO₂/km). High inhalation rate outdoors.',
    activeExertion: true,
    weatherSensitive: true,
  },
  {
    id: 'walking',
    label: 'Walking',
    gramsCo2PerKm: 0,
    assumptionNote: 'Zero tailpipe emissions (0 g CO₂/km). Best for < 3 km in clean air.',
    activeExertion: true,
    weatherSensitive: true,
  },
];

export interface MobilityComparisonRow {
  id: TransportModeSpec['id'];
  label: string;
  emissionsKg: number;
  savedVsSoloCarKg: number;
  safetyStatus: 'Ideal' | 'Caution' | 'High Exposure Risk';
  safetyReason: string;
  assumptionNote: string;
}

export function computeMobilityComparisons(
  distanceKm: number,
  usAqi: number | null,
  windSpeedKmh: number | null,
  tempC: number | null
): MobilityComparisonRow[] {
  const safeDist = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const soloKg = (171 * safeDist) / 1000;

  return TRANSPORT_MODES.map((mode) => {
    const emissionsKg = Number(((mode.gramsCo2PerKm * safeDist) / 1000).toFixed(2));
    const savedVsSoloCarKg = Number(Math.max(0, soloKg - emissionsKg).toFixed(2));

    let safetyStatus: MobilityComparisonRow['safetyStatus'] = 'Ideal';
    let safetyReason = 'Low exposure and practical for this distance.';

    if (mode.activeExertion) {
      if (mode.id === 'walking' && safeDist > 5) {
        safetyStatus = 'Caution';
        safetyReason = `${safeDist} km walk takes >1 hour; combine with transit for efficiency.`;
      } else if (mode.id === 'cycling' && safeDist > 18) {
        safetyStatus = 'Caution';
        safetyReason = 'Long distance increases total inhaled particulate dose near roadways.';
      }

      if (usAqi !== null && usAqi > 150) {
        safetyStatus = 'High Exposure Risk';
        safetyReason = `At ${usAqi} US AQI, heavy breathing elevates inhaled PM2.5; enclosed transit is safer.`;
      } else if (usAqi !== null && usAqi > 100) {
        safetyStatus = 'Caution';
        safetyReason = `At ${usAqi} US AQI, keep pace moderate, avoid main arteries, or wear an N95.`;
      }
    } else if (mode.id === 'two_wheeler') {
      if (usAqi !== null && usAqi > 150) {
        safetyStatus = 'High Exposure Risk';
        safetyReason = 'Direct tailpipe exposure in traffic; wear a sealed N95 mask under helmet.';
      } else if (windSpeedKmh !== null && windSpeedKmh > 35) {
        safetyStatus = 'Caution';
        safetyReason = 'Strong crosswinds reduce two-wheeler stability.';
      }
    } else if (mode.id === 'public_transit') {
      safetyStatus = 'Ideal';
      safetyReason = 'Lowest emissions among enclosed modes with reduced direct traffic exhaust inhalation.';
    } else if (mode.id === 'carpool') {
      safetyStatus = 'Ideal';
      safetyReason = 'Cuts per-person car emissions ~60% while keeping cabin air recirculated on smog days.';
    } else if (mode.id === 'solo_car') {
      safetyStatus = 'Caution';
      safetyReason =
        usAqi !== null && usAqi > 150
          ? 'Highest per-person CO₂/NOₓ footprint; switch cabin HVAC to recirculation during smog.'
          : 'Highest per-person CO₂ and NOₓ footprint; swap to transit or carpool when practical.';
    }

    if (tempC !== null && tempC < 4 && mode.weatherSensitive && safetyStatus === 'Ideal') {
      safetyStatus = 'Caution';
      safetyReason = `Cold ambient temperature (${tempC}°C) requires thermal gear for exposed travel.`;
    }

    return {
      id: mode.id,
      label: mode.label,
      emissionsKg,
      savedVsSoloCarKg,
      safetyStatus,
      safetyReason,
      assumptionNote: mode.assumptionNote,
    };
  });
}

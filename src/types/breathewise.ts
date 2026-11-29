export interface LocationInfo {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface HourlyDataPoint {
  time: string;
  label: string;
  isForecast: boolean;
  usAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  ozone: number | null;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  precipProb: number | null;
}

export interface DailyForecastPoint {
  date: string;
  label: string;
  weatherCode?: number | null;
  tempMax: number | null;
  tempMin: number | null;
  precipProbMax: number | null;
  windSpeedMax: number | null;
  uvIndexMax: number | null;
  aqiMax: number | null;
  aqiAvg: number | null;
}

export interface EnvironmentalSnapshot {
  location: LocationInfo;
  fetchedAt: string;
  isDemo: boolean;
  isModelBased: boolean;
  dataSource: string;
  coverageNote: string;
  current: {
    time: string | null;
    usAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    ozone: number | null;
    so2: number | null;
    co: number | null;
    dust: number | null;
    uvIndex: number | null;
    temperature: number | null;
    apparentTemperature: number | null;
    humidity: number | null;
    windSpeed: number | null;
    windDirection: number | null;
    weatherCode: number | null;
  };
  hourly: HourlyDataPoint[];
  daily: DailyForecastPoint[];
}

export type AgeGroup = 'child_teen' | 'young_adult' | 'adult' | 'senior';
export type CommuteType = 'solo_car' | 'two_wheeler' | 'public_transit' | 'carpool' | 'cycling' | 'walking' | 'remote';
export type HomeType = 'apartment' | 'independent_house' | 'shared_studio' | 'high_rise';
export type PurifierAvailability = 'none' | 'single_room_hepa' | 'multi_room_hepa';
export type BudgetTier = 'low' | 'moderate' | 'flexible';
export type ChatLanguage = 'en' | 'te' | 'hi' | 'ml';

export interface UserProfile {
  name: string;
  onboardingCompleted: boolean;
  city: string;
  latitude: number;
  longitude: number;
  ageGroup: AgeGroup;
  occupation: string;
  commuteType: CommuteType;
  exerciseRoutine: string;
  householdChildren: number;
  householdAdults: number;
  householdElderly: number;
  hasRespiratorySensitivity: boolean;
  respiratoryNotes: string;
  homeType: HomeType;
  purifierAvailability: PurifierAvailability;
  budget: BudgetTier;
  preferredLanguage: ChatLanguage;
}

export interface AlertPreferences {
  warningAqiThreshold: number;
  criticalAqiThreshold: number;
  pm25Threshold: number;
  inAppAlertsEnabled: boolean;
  browserNotificationsEnabled: boolean;
}

export interface AlertEvent {
  id: string;
  level: 'warning' | 'critical';
  title: string;
  message: string;
  action: string;
  aqi: number | null;
  pm25: number | null;
  city: string;
  timestamp: string;
}

export interface OverviewRecommendation {
  title: string;
  category: 'outdoor' | 'indoor' | 'mobility' | 'health';
  detail: string;
  reason: string;
  householdBenefit: string;
  environmentalBenefit: string;
  limitation: string;
}

export interface RoutineBlock {
  period: 'Morning' | 'Afternoon' | 'Evening';
  timeWindow: string;
  headline: string;
  precautionLevel: 'Low Risk' | 'Moderate Caution' | 'High Precaution' | 'Stay Indoors';
  actions: string[];
  whyRecommended: string;
  householdNote: string;
  householdBenefit: string;
  environmentalBenefit: string;
  limitationNote: string;
}

export interface DailyPlanResult {
  generatedAt: string;
  summary: string;
  keyDataPointsUsed: string[];
  routines: RoutineBlock[];
}

export interface IndoorGuidanceResult {
  generatedAt: string;
  ventilationWindow: string;
  ventilationVerdict: 'Open Windows' | 'Brief Cross-Ventilation' | 'Keep Sealed & Filter';
  purifierPlan: string;
  cookingAndSmokeTips: string[];
  budgetAlternatives: string[];
  plantLimitationNote: string;
  householdBenefit: string;
  environmentalBenefit: string;
  limitationNote: string;
}

export interface MobilityAdviceResult {
  generatedAt: string;
  recommendedMode: string;
  runnerUpMode: string;
  currentModeComparison: string;
  exposureWarning: string;
  reasoning: string;
  weatherImpact: string;
  householdBenefit: string;
  environmentalBenefit: string;
  limitationNote: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: ChatLanguage;
  timestamp: string;
  usedDeepThinking?: boolean;
  contextLabel?: string;
}

export type EcoActionType =
  | 'public_transit'
  | 'carpool'
  | 'cycling'
  | 'walking'
  | 'indoor_filtration'
  | 'clean_cooking';

export interface LoggedImpactActivity {
  id: string;
  type: EcoActionType;
  label: string;
  distanceKm: number;
  estimatedCo2SavedKg: number;
  points: number;
  timestamp: string;
  notes?: string;
}

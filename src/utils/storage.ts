import type {
  AlertPreferences,
  ChatMessage,
  LocationInfo,
  LoggedImpactActivity,
  UserProfile,
} from '../types/breathewise';

const KEYS = {
  PROFILE: 'breathewise_profile_v1',
  ALERTS: 'breathewise_alerts_v1',
  ACTIVITIES: 'breathewise_activities_v1',
  CHAT: 'breathewise_chat_v1',
  CHECKLIST: 'breathewise_indoor_checklist_v1',
  DEMO: 'breathewise_demo_mode_v1',
  LOCATION: 'breathewise_location_v1',
  CHALLENGES: 'breathewise_joined_challenges_v1',
};

export const DEFAULT_LOCATION: LocationInfo = {
  name: 'Hyderabad',
  admin1: 'Telangana',
  country: 'India',
  latitude: 17.385,
  longitude: 78.4867,
  timezone: 'Asia/Kolkata',
};

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  onboardingCompleted: false,
  city: DEFAULT_LOCATION.name,
  latitude: DEFAULT_LOCATION.latitude,
  longitude: DEFAULT_LOCATION.longitude,
  ageGroup: 'adult',
  occupation: 'Software / Office Professional',
  commuteType: 'public_transit',
  exerciseRoutine: 'Morning walk or light jog (30 mins)',
  householdChildren: 1,
  householdAdults: 2,
  householdElderly: 1,
  hasRespiratorySensitivity: false,
  respiratoryNotes: '',
  homeType: 'apartment',
  purifierAvailability: 'single_room_hepa',
  budget: 'moderate',
  preferredLanguage: 'en',
};

export const DEFAULT_ALERT_PREFS: AlertPreferences = {
  warningAqiThreshold: 101,
  criticalAqiThreshold: 151,
  pm25Threshold: 35,
  inAppAlertsEnabled: true,
  browserNotificationsEnabled: false,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadProfile(): UserProfile {
  return { ...DEFAULT_PROFILE, ...readJson<Partial<UserProfile>>(KEYS.PROFILE, {}) };
}

export function saveProfile(profile: UserProfile): void {
  writeJson(KEYS.PROFILE, profile);
}

export function loadAlertPrefs(): AlertPreferences {
  return { ...DEFAULT_ALERT_PREFS, ...readJson<Partial<AlertPreferences>>(KEYS.ALERTS, {}) };
}

export function saveAlertPrefs(prefs: AlertPreferences): void {
  writeJson(KEYS.ALERTS, prefs);
}

export function loadActivities(): LoggedImpactActivity[] {
  return readJson<LoggedImpactActivity[]>(KEYS.ACTIVITIES, []);
}

export function saveActivities(activities: LoggedImpactActivity[]): void {
  writeJson(KEYS.ACTIVITIES, activities);
}

export function loadChatHistory(): ChatMessage[] {
  return readJson<ChatMessage[]>(KEYS.CHAT, []);
}

export function saveChatHistory(messages: ChatMessage[]): void {
  writeJson(KEYS.CHAT, messages);
}

export function loadChecklist(): Record<string, boolean> {
  return readJson<Record<string, boolean>>(KEYS.CHECKLIST, {});
}

export function saveChecklist(state: Record<string, boolean>): void {
  writeJson(KEYS.CHECKLIST, state);
}

export function loadDemoMode(): boolean {
  return readJson<boolean>(KEYS.DEMO, false);
}

export function saveDemoMode(enabled: boolean): void {
  writeJson(KEYS.DEMO, enabled);
}

export function loadSavedLocation(): LocationInfo {
  return readJson<LocationInfo>(KEYS.LOCATION, DEFAULT_LOCATION);
}

export function saveSavedLocation(loc: LocationInfo): void {
  writeJson(KEYS.LOCATION, loc);
}

export function loadJoinedChallenges(): string[] {
  return readJson<string[]>(KEYS.CHALLENGES, []);
}

export function saveJoinedChallenges(ids: string[]): void {
  writeJson(KEYS.CHALLENGES, ids);
}

export function clearAllSavedData(): void {
  Object.values(KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}

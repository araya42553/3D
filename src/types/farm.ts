export type ZoneId = 'A' | 'B' | 'C' | 'D';

export type PlantSpecies =
  | 'sunflower'
  | 'marigold'
  | 'rose'
  | 'tulip'
  | 'monstera'
  | 'fern'
  | 'snake_plant'
  | 'boxwood'
  | 'tomato'
  | 'lettuce'
  | 'chili'
  | 'basil'
  | 'mango'
  | 'lemon'
  | 'orange'
  | 'guava';

export type ControlMode = 'auto' | 'manual';

export type ActiveTab =
  | 'garden'
  | 'dashboard'
  | 'controls'
  | 'zones'
  | 'schedule'
  | 'reports'
  | 'iot';

export type CameraPreset =
  | 'isometric'
  | 'top'
  | 'overview'
  | 'tank'
  | 'zoneA'
  | 'zoneB'
  | 'zoneC'
  | 'zoneD';

export type PumpStatus = 'off' | 'running' | 'dry_protect' | 'emergency_stop';

export interface Plant {
  id: string;
  zoneId: ZoneId;
  name: string;
  species: PlantSpecies;
  scientificName: string;
  description: string;
  moisture: number; // 0 - 100
  idealMin: number;
  idealMax: number;
  waterNeedLabel: string;
  slotIndex: number; // 0..3 inside the zone raised bed
  totalWaterReceivedL: number;
  lastWateredAt: string;
}

export interface ZoneConfig {
  id: ZoneId;
  name: string;
  category: string;
  description: string;
  accentColor: string;
  targetMin: number; // auto start threshold
  targetMax: number; // auto stop threshold
  wateringDurationSec: number;
  valveOpen: boolean;
  manualTimerSec: number; // remaining seconds for manual/schedule timer
  waterUsedTodayL: number;
  flowRateLpm: number; // liters per minute when active
}

export interface ScheduleItem {
  id: string;
  label: string;
  time: string; // HH:MM
  days: number[]; // 0=Sun .. 6=Sat
  zoneIds: ZoneId[];
  durationSec: number;
  enabled: boolean;
  lastTriggeredKey?: string;
}

export type LogEventType =
  | 'auto_start'
  | 'auto_stop'
  | 'manual_start'
  | 'manual_stop'
  | 'schedule_start'
  | 'emergency_stop'
  | 'dry_protect'
  | 'tank_refill'
  | 'system_reset';

export interface WateringLog {
  id: string;
  timestamp: string; // ISO string or readable time
  simTime: string;
  type: LogEventType;
  zoneId: ZoneId | 'ALL';
  message: string;
  durationSec?: number;
  waterLiters?: number;
  moistureBefore?: number;
  moistureAfter?: number;
}

export interface DailyStat {
  dateLabel: string;
  waterUsedL: number;
  avgMoistureA: number;
  avgMoistureB: number;
  avgMoistureC: number;
  avgMoistureD: number;
  pumpRuns: number;
  efficiencyPct: number;
}

export interface TelemetryPoint {
  timeLabel: string;
  A: number;
  B: number;
  C: number;
  D: number;
  avg: number;
  tankPct: number;
}

export interface EnvironmentState {
  temperatureC: number;
  airHumidityPct: number;
  evaporationMultiplier: number; // 0.5 - 3.0
  lightLabel: string;
}

export interface WaterTankState {
  capacityL: number;
  currentL: number;
  lowThresholdPct: number; // dry-run protection cutoff
}

export type SelectedEntity =
  | { kind: 'plant'; id: string }
  | { kind: 'zone'; id: ZoneId }
  | { kind: 'tank' }
  | { kind: 'pump' }
  | { kind: 'control_box' }
  | { kind: 'sprinkler'; zoneId: ZoneId }
  | null;

export interface FarmState {
  mode: ControlMode;
  emergencyStop: boolean;
  pumpOn: boolean;
  pumpManualRequest: boolean;
  pumpStatus: PumpStatus;
  simRunning: boolean;
  simSpeed: number; // 1, 2, 5
  simMinutesOfDay: number; // 0..1439
  simDayOfWeek: number; // 0..6
  tank: WaterTankState;
  environment: EnvironmentState;
  zones: Record<ZoneId, ZoneConfig>;
  plants: Plant[];
  schedules: ScheduleItem[];
  logs: WateringLog[];
  dailyStats: DailyStat[];
  telemetryHistory: TelemetryPoint[];
  waterUsedTodayTotalL: number;
  pumpTotalRunsToday: number;
  pumpActiveSecondsToday: number;
  showMoistureLabels: boolean;
  lastSavedAt: string;
}

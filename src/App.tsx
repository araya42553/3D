import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveTab,
  FarmState,
  LogEventType,
  ScheduleItem,
  SelectedEntity,
  WateringLog,
  ZoneConfig,
  ZoneId,
} from './types/farm';
import { createInitialFarmState, loadFarmState, STORAGE_KEY } from './data/initialState';
import {
  formatSimTime,
  formatSimTimeShort,
  getOverallAvgMoisture,
  THAI_DAYS_FULL,
} from './utils/moisture';
import { Sidebar } from './components/Sidebar';
import { SmartGarden3D } from './components/scene/SmartGarden3D';
import { DashboardView } from './components/DashboardView';
import { ControlsView } from './components/ControlsView';
import { ZonesView } from './components/ZonesView';
import { ScheduleView } from './components/ScheduleView';
import { ReportsView } from './components/ReportsView';
import { IoTBlueprintView } from './components/IoTBlueprintView';
import { Clock, Menu, OctagonAlert } from 'lucide-react';

const TAB_TITLES: Record<ActiveTab, { title: string; subtitle: string }> = {
  garden: {
    title: 'สวนจำลอง 3 มิติ (Interactive 3D)',
    subtitle: 'คลิกเลือกต้นไม้ แปลงปลูก ถังเก็บน้ำ หรือปั๊มน้ำเพื่อดูข้อมูลและควบคุมแบบเรียลไทม์',
  },
  dashboard: {
    title: 'แดชบอร์ดภาพรวมแบบเรียลไทม์',
    subtitle: 'ติดตามความชื้นในดิน ปริมาณน้ำในถัง อุณหภูมิอากาศ และสถิติการรดน้ำ',
  },
  controls: {
    title: 'ควบคุมปั๊มน้ำและระบบอัตโนมัติ',
    subtitle: 'สลับโหมด Automatic / Manual ตั้งเวลารดน้ำ และทดสอบระบบป้องกันน้ำแห้ง',
  },
  zones: {
    title: 'จัดการโซนสวน (Zone A–D)',
    subtitle: 'กำหนดค่าความชื้นเป้าหมาย ระยะเวลารดน้ำ และทดสอบเซนเซอร์รายต้น',
  },
  schedule: {
    title: 'ตั้งเวลารดน้ำอัตโนมัติ',
    subtitle: 'จัดการตารางเวลารดน้ำประจำวัน เลือกโซนและระยะเวลาได้อย่างอิสระ',
  },
  reports: {
    title: 'รายงานและสถิติการใช้น้ำ',
    subtitle: 'วิเคราะห์แนวโน้มความชื้น ประสิทธิภาพการใช้น้ำ และส่งออกไฟล์ CSV',
  },
  iot: {
    title: 'สถาปัตยกรรม IoT และฮาร์ดแวร์',
    subtitle: 'โครงสร้างรองรับ ESP32 / ESP32-C3, DHT22, Soil Moisture Sensor และ MQTT',
  },
};

function createLog(
  type: LogEventType,
  zoneId: ZoneId | 'ALL',
  message: string,
  simMinutes: number,
  extra?: Partial<Pick<WateringLog, 'durationSec' | 'waterLiters' | 'moistureBefore' | 'moistureAfter'>>,
): WateringLog {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    simTime: formatSimTime(simMinutes),
    type,
    zoneId,
    message,
    ...extra,
  };
}

export default function App() {
  const [state, setState] = useState<FarmState>(() => loadFarmState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('garden');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedEntity>(null);
  const telemetryTickRef = useRef(0);
  const dryAlertLoggedRef = useRef(false);

  // Persist to localStorage (throttled)
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, lastSavedAt: new Date().toISOString() }));
      } catch {
        // Ignore storage quota errors
      }
    }, 1200);
    return () => window.clearTimeout(id);
  }, [state]);

  // Core Real-time Simulation Engine (500ms tick)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => {
        if (!prev.simRunning) return prev;

        const dtReal = 0.5;
        const dtSim = dtReal * prev.simSpeed; // seconds of watering/evap sim time
        const nextMinutes = prev.simMinutesOfDay + 0.12 * prev.simSpeed;
        const dayRoll = nextMinutes >= 1440;
        const wrappedMinutes = dayRoll ? nextMinutes - 1440 : nextMinutes;
        const nextDay = dayRoll ? (prev.simDayOfWeek + 1) % 7 : prev.simDayOfWeek;
        const simTimeLabel = formatSimTime(wrappedMinutes);
        const simHHMM = formatSimTimeShort(wrappedMinutes);

        let logs = prev.logs;
        const pushLog = (entry: WateringLog) => {
          logs = [entry, ...logs].slice(0, 60);
        };

        // Deep-ish clones for mutated collections
        const zones: Record<ZoneId, ZoneConfig> = {
          A: { ...prev.zones.A },
          B: { ...prev.zones.B },
          C: { ...prev.zones.C },
          D: { ...prev.zones.D },
        };
        let plants = prev.plants.map((p) => ({ ...p }));
        let schedules = prev.schedules;
        let tankCurrent = prev.tank.currentL;
        let waterUsedTodayTotalL = prev.waterUsedTodayTotalL;
        let pumpTotalRunsToday = prev.pumpTotalRunsToday;
        let pumpActiveSecondsToday = prev.pumpActiveSecondsToday;
        let pumpManualRequest = prev.pumpManualRequest;

        const tankPct = (tankCurrent / Math.max(1, prev.tank.capacityL)) * 100;
        const isTankLow = tankPct <= prev.tank.lowThresholdPct;

        // Check Schedules
        const schKey = `${nextDay}-${simHHMM}`;
        let schedulesChanged = false;
        const nextSchedules = schedules.map((sch) => {
          if (sch.enabled && sch.days.includes(nextDay) && sch.time === simHHMM && sch.lastTriggeredKey !== schKey) {
            schedulesChanged = true;
            if (!prev.emergencyStop && !isTankLow) {
              sch.zoneIds.forEach((zid) => {
                zones[zid].valveOpen = true;
                zones[zid].manualTimerSec = sch.durationSec;
              });
              pumpManualRequest = true;
              pushLog(
                createLog(
                  'schedule_start',
                  sch.zoneIds.length === 1 ? sch.zoneIds[0] : 'ALL',
                  `เริ่มทำงานตามตาราง "${sch.label}" (${sch.zoneIds.map((z) => `Zone ${z}`).join(', ')}) เวลา ${sch.durationSec} วินาที`,
                  wrappedMinutes,
                  { durationSec: sch.durationSec },
                ),
              );
            }
            return { ...sch, lastTriggeredKey: schKey };
          }
          return sch;
        });
        if (schedulesChanged) schedules = nextSchedules;

        // Advance manual/schedule timers
        (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
          if (zones[zid].manualTimerSec > 0) {
            zones[zid].manualTimerSec = Math.max(0, zones[zid].manualTimerSec - dtSim);
            if (zones[zid].manualTimerSec === 0) {
              zones[zid].valveOpen = false;
              pushLog(
                createLog(
                  'manual_stop',
                  zid,
                  `ครบกำหนดเวลาการรดน้ำ Zone ${zid} (${zones[zid].name}) ปิดวาล์วอัตโนมัติ`,
                  wrappedMinutes,
                ),
              );
            }
          }
        });

        // Evaporation calculation based on DHT22 temperature & humidity
        const tempFactor = Math.max(0.5, (prev.environment.temperatureC - 14) / 15);
        const humFactor = Math.max(0.45, (105 - prev.environment.airHumidityPct) / 45);
        const evapPerTick = 0.055 * tempFactor * humFactor * prev.environment.evaporationMultiplier * dtSim;

        // Automatic mode threshold control
        if (prev.mode === 'auto' && !prev.emergencyStop) {
          (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
            const zPlants = plants.filter((p) => p.zoneId === zid);
            const zAvg = zPlants.reduce((a, p) => a + p.moisture, 0) / Math.max(1, zPlants.length);

            if (!zones[zid].valveOpen && zAvg < zones[zid].targetMin && !isTankLow) {
              zones[zid].valveOpen = true;
              pushLog(
                createLog(
                  'auto_start',
                  zid,
                  `ความชื้นเฉลี่ย Zone ${zid} (${zones[zid].name}) ลดเหลือ ${zAvg.toFixed(1)}% ต่ำกว่าเกณฑ์ ${zones[zid].targetMin}% เปิดรดน้ำอัตโนมัติ`,
                  wrappedMinutes,
                  { moistureBefore: zAvg },
                ),
              );
            } else if (zones[zid].valveOpen && zones[zid].manualTimerSec <= 0 && zAvg >= zones[zid].targetMax) {
              zones[zid].valveOpen = false;
              pushLog(
                createLog(
                  'auto_stop',
                  zid,
                  `Zone ${zid} (${zones[zid].name}) มีความชื้นถึงเป้าหมาย ${zAvg.toFixed(1)}% หยุดรดน้ำอัตโนมัติ`,
                  wrappedMinutes,
                  { moistureAfter: zAvg },
                ),
              );
            }
          });
        }

        // Determine Pump State with safety locks
        const anyValveOpen = (['A', 'B', 'C', 'D'] as ZoneId[]).some((z) => zones[z].valveOpen);
        let pumpOn = false;
        let pumpStatus: FarmState['pumpStatus'] = 'off';

        if (prev.emergencyStop) {
          pumpOn = false;
          pumpStatus = 'emergency_stop';
        } else if (isTankLow) {
          pumpOn = false;
          pumpStatus = 'dry_protect';
          if (!dryAlertLoggedRef.current) {
            dryAlertLoggedRef.current = true;
            pushLog(
              createLog(
                'dry_protect',
                'ALL',
                `ระดับน้ำในถังต่ำ (${tankPct.toFixed(0)}%) ระบบป้องกันปั๊มน้ำแห้งหยุดจ่ายน้ำอัตโนมัติ`,
                wrappedMinutes,
              ),
            );
          }
        } else {
          dryAlertLoggedRef.current = false;
          const shouldRun = prev.mode === 'auto' ? anyValveOpen || pumpManualRequest : pumpManualRequest && anyValveOpen;
          if (shouldRun) {
            pumpOn = true;
            pumpStatus = 'running';
            if (!prev.pumpOn) pumpTotalRunsToday += 1;
            pumpActiveSecondsToday += dtSim;
          } else {
            pumpOn = false;
            pumpStatus = 'off';
          }
        }

        // Apply evaporation & watering to plants + draw water from tank
        const activeZones = (['A', 'B', 'C', 'D'] as ZoneId[]).filter((z) => pumpOn && zones[z].valveOpen);
        plants = plants.map((p) => {
          let m = p.moisture - evapPerTick * (p.zoneId === 'C' ? 1.15 : p.zoneId === 'A' ? 1.08 : 0.92);
          let received = p.totalWaterReceivedL;
          let lastW = p.lastWateredAt;

          if (pumpOn && zones[p.zoneId].valveOpen) {
            const gain = 1.65 * dtSim;
            m += gain;
            const litersForPlant = (zones[p.zoneId].flowRateLpm / 60) * dtSim * 0.4;
            received += litersForPlant;
            lastW = simTimeLabel;
          }

          return {
            ...p,
            moisture: Math.max(0, Math.min(100, m)),
            totalWaterReceivedL: received,
            lastWateredAt: lastW,
          };
        });

        // Subtract water from tank per active zone
        if (pumpOn && activeZones.length > 0) {
          activeZones.forEach((zid) => {
            const used = (zones[zid].flowRateLpm / 60) * dtSim * 1.6;
            const actualUsed = Math.min(tankCurrent, used);
            tankCurrent = Math.max(0, tankCurrent - actualUsed);
            zones[zid].waterUsedTodayL += actualUsed;
            waterUsedTodayTotalL += actualUsed;
          });
        }

        // Update subtle ambient temp/humidity drift based on time of day
        const hour = wrappedMinutes / 60;
        const sunCurve = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
        const lightLabel =
          hour < 6 || hour >= 19
            ? 'กลางคืน'
            : hour < 9
              ? 'แสงแดดอ่อนยามเช้า'
              : hour < 15
                ? 'แสงแดดกลางวัน'
                : 'แสงแดดอ่อนยามเย็น';

        // Periodically append telemetry history point for Chart.js
        telemetryTickRef.current += 1;
        let telemetryHistory = prev.telemetryHistory;
        let dailyStats = prev.dailyStats;
        if (telemetryTickRef.current >= 8) {
          telemetryTickRef.current = 0;
          const zA = plants.filter((p) => p.zoneId === 'A').reduce((a, p) => a + p.moisture, 0) / 4;
          const zB = plants.filter((p) => p.zoneId === 'B').reduce((a, p) => a + p.moisture, 0) / 4;
          const zC = plants.filter((p) => p.zoneId === 'C').reduce((a, p) => a + p.moisture, 0) / 4;
          const zD = plants.filter((p) => p.zoneId === 'D').reduce((a, p) => a + p.moisture, 0) / 4;
          const avgAll = (zA + zB + zC + zD) / 4;
          telemetryHistory = [
            ...telemetryHistory.slice(-11),
            {
              timeLabel: simHHMM,
              A: Number(zA.toFixed(1)),
              B: Number(zB.toFixed(1)),
              C: Number(zC.toFixed(1)),
              D: Number(zD.toFixed(1)),
              avg: Number(avgAll.toFixed(1)),
              tankPct: Number(((tankCurrent / prev.tank.capacityL) * 100).toFixed(1)),
            },
          ];

          dailyStats = dailyStats.map((d, idx) =>
            idx === dailyStats.length - 1
              ? {
                  ...d,
                  waterUsedL: waterUsedTodayTotalL,
                  avgMoistureA: Number(zA.toFixed(1)),
                  avgMoistureB: Number(zB.toFixed(1)),
                  avgMoistureC: Number(zC.toFixed(1)),
                  avgMoistureD: Number(zD.toFixed(1)),
                  pumpRuns: pumpTotalRunsToday,
                }
              : d,
          );
        }

        // Suppress unused warning cleanly (note: removed bogus prop reference above in next edit if needed)
        void sunCurve;

        return {
          ...prev,
          simMinutesOfDay: wrappedMinutes,
          simDayOfWeek: nextDay,
          pumpOn,
          pumpStatus,
          pumpManualRequest,
          pumpTotalRunsToday,
          pumpActiveSecondsToday,
          waterUsedTodayTotalL,
          tank: { ...prev.tank, currentL: tankCurrent },
          environment: { ...prev.environment, lightLabel },
          zones,
          plants,
          schedules,
          logs,
          dailyStats,
          telemetryHistory,
        };
      });
    }, 500);

    return () => window.clearInterval(timer);
  }, []);

  // Action Handlers
  const handleSetMode = useCallback((mode: 'auto' | 'manual') => {
    setState((prev) => ({
      ...prev,
      mode,
      pumpManualRequest: mode === 'manual' ? prev.pumpOn : false,
      logs: [
        createLog(
          mode === 'auto' ? 'auto_start' : 'manual_start',
          'ALL',
          `เปลี่ยนโหมดการทำงานเป็น ${mode === 'auto' ? 'อัตโนมัติ (Automatic Mode)' : 'ควบคุมเอง (Manual Mode)'}`,
          prev.simMinutesOfDay,
        ),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleToggleMode = useCallback(() => {
    setState((prev) => {
      const next = prev.mode === 'auto' ? 'manual' : 'auto';
      return {
        ...prev,
        mode: next,
        pumpManualRequest: next === 'manual' ? prev.pumpOn : false,
        logs: [
          createLog(
            next === 'auto' ? 'auto_start' : 'manual_start',
            'ALL',
            `สลับโหมดเป็น ${next === 'auto' ? 'Automatic Mode' : 'Manual Mode'}`,
            prev.simMinutesOfDay,
          ),
          ...prev.logs,
        ].slice(0, 60),
      };
    });
  }, []);

  const handleTogglePump = useCallback(() => {
    setState((prev) => {
      if (prev.emergencyStop) return prev;
      const tankPct = (prev.tank.currentL / prev.tank.capacityL) * 100;
      if (!prev.pumpOn && tankPct <= prev.tank.lowThresholdPct) {
        return {
          ...prev,
          pumpStatus: 'dry_protect',
          logs: [
            createLog('dry_protect', 'ALL', 'ไม่สามารถเปิดปั๊มได้ เนื่องจากระดับน้ำในถังต่ำกว่าเกณฑ์ความปลอดภัย', prev.simMinutesOfDay),
            ...prev.logs,
          ].slice(0, 60),
        };
      }
      const nextOn = !prev.pumpOn;
      const zones = { ...prev.zones };
      if (nextOn && !(['A', 'B', 'C', 'D'] as ZoneId[]).some((z) => zones[z].valveOpen)) {
        zones.A = { ...zones.A, valveOpen: true };
      }
      return {
        ...prev,
        mode: 'manual',
        pumpManualRequest: nextOn,
        pumpOn: nextOn,
        pumpStatus: nextOn ? 'running' : 'off',
        pumpTotalRunsToday: nextOn ? prev.pumpTotalRunsToday + 1 : prev.pumpTotalRunsToday,
        zones,
        logs: [
          createLog(
            nextOn ? 'manual_start' : 'manual_stop',
            'ALL',
            nextOn ? 'เปิดปั๊มน้ำหลักด้วยตนเอง (Manual)' : 'ปิดปั๊มน้ำหลักด้วยตนเอง (Manual)',
            prev.simMinutesOfDay,
          ),
          ...prev.logs,
        ].slice(0, 60),
      };
    });
  }, []);

  const handleToggleZoneValve = useCallback((zoneId: ZoneId) => {
    setState((prev) => {
      if (prev.emergencyStop) return prev;
      const nextOpen = !prev.zones[zoneId].valveOpen;
      const zones = {
        ...prev.zones,
        [zoneId]: {
          ...prev.zones[zoneId],
          valveOpen: nextOpen,
          manualTimerSec: nextOpen ? prev.zones[zoneId].manualTimerSec : 0,
        },
      };
      const anyOpen = (['A', 'B', 'C', 'D'] as ZoneId[]).some((z) => zones[z].valveOpen);
      return {
        ...prev,
        zones,
        pumpManualRequest: anyOpen ? true : false,
        logs: [
          createLog(
            nextOpen ? 'manual_start' : 'manual_stop',
            zoneId,
            `${nextOpen ? 'เปิด' : 'ปิด'}วาล์วสปริงเกอร์ Zone ${zoneId} (${prev.zones[zoneId].name})`,
            prev.simMinutesOfDay,
          ),
          ...prev.logs,
        ].slice(0, 60),
      };
    });
  }, []);

  const handleStartTimedZone = useCallback((zoneId: ZoneId, durationSec: number) => {
    setState((prev) => {
      if (prev.emergencyStop) return prev;
      const zones = {
        ...prev.zones,
        [zoneId]: {
          ...prev.zones[zoneId],
          valveOpen: true,
          manualTimerSec: durationSec,
        },
      };
      return {
        ...prev,
        zones,
        pumpManualRequest: true,
        logs: [
          createLog(
            'manual_start',
            zoneId,
            `สั่งรดน้ำ Zone ${zoneId} (${prev.zones[zoneId].name}) แบบตั้งเวลา ${durationSec} วินาที`,
            prev.simMinutesOfDay,
            { durationSec },
          ),
          ...prev.logs,
        ].slice(0, 60),
      };
    });
  }, []);

  const handleEmergencyStop = useCallback(() => {
    setState((prev) => ({
      ...prev,
      emergencyStop: true,
      pumpOn: false,
      pumpManualRequest: false,
      pumpStatus: 'emergency_stop',
      zones: {
        A: { ...prev.zones.A, valveOpen: false, manualTimerSec: 0 },
        B: { ...prev.zones.B, valveOpen: false, manualTimerSec: 0 },
        C: { ...prev.zones.C, valveOpen: false, manualTimerSec: 0 },
        D: { ...prev.zones.D, valveOpen: false, manualTimerSec: 0 },
      },
      logs: [
        createLog('emergency_stop', 'ALL', 'กดปุ่มหยุดระบบฉุกเฉิน! ปั๊มน้ำและวาล์วทุกโซนถูกตัดการทำงานทันที', prev.simMinutesOfDay),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleClearEmergencyStop = useCallback(() => {
    setState((prev) => ({
      ...prev,
      emergencyStop: false,
      pumpStatus: 'off',
      logs: [
        createLog('system_reset', 'ALL', 'ปลดล็อกโหมดหยุดฉุกเฉิน ระบบกลับสู่สถานะพร้อมทำงาน', prev.simMinutesOfDay),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleRefillTank = useCallback(() => {
    dryAlertLoggedRef.current = false;
    setState((prev) => ({
      ...prev,
      tank: { ...prev.tank, currentL: prev.tank.capacityL },
      pumpStatus: prev.emergencyStop ? 'emergency_stop' : prev.pumpOn ? 'running' : 'off',
      logs: [
        createLog('tank_refill', 'ALL', `เติมน้ำเข้าถังเก็บเต็มความจุ ${prev.tank.capacityL} ลิตร`, prev.simMinutesOfDay),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleDrainTankForTest = useCallback(() => {
    setState((prev) => ({
      ...prev,
      tank: { ...prev.tank, currentL: prev.tank.capacityL * 0.08 },
    }));
  }, []);

  const handleSetPlantMoisture = useCallback((plantId: string, moisture: number) => {
    setState((prev) => ({
      ...prev,
      plants: prev.plants.map((p) => (p.id === plantId ? { ...p, moisture } : p)),
    }));
  }, []);

  const handleSimulateDryZone = useCallback((zoneId: ZoneId) => {
    setState((prev) => ({
      ...prev,
      plants: prev.plants.map((p) =>
        p.zoneId === zoneId ? { ...p, moisture: Math.max(12, Math.min(28, 18 + p.slotIndex * 3)) } : p,
      ),
      logs: [
        createLog('dry_protect', zoneId, `จำลองสภาพดินแห้งใน Zone ${zoneId} (${prev.zones[zoneId].name}) เพื่อทดสอบระบบ`, prev.simMinutesOfDay),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleSimulateAllDry = useCallback(() => {
    setState((prev) => ({
      ...prev,
      plants: prev.plants.map((p, i) => ({ ...p, moisture: 18 + (i % 4) * 3 })),
      logs: [
        createLog('dry_protect', 'ALL', 'จำลองสภาพดินแห้งทั่วทั้ง 4 โซนเพื่อทดสอบระบบรดน้ำอัตโนมัติ', prev.simMinutesOfDay),
        ...prev.logs,
      ].slice(0, 60),
    }));
  }, []);

  const handleUpdateZone = useCallback((zoneId: ZoneId, patch: Partial<ZoneConfig>) => {
    setState((prev) => ({
      ...prev,
      zones: {
        ...prev.zones,
        [zoneId]: { ...prev.zones[zoneId], ...patch },
      },
    }));
  }, []);

  const handleAddSchedule = useCallback((item: Omit<ScheduleItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      schedules: [...prev.schedules, { ...item, id: `sch-${Date.now()}` }],
    }));
  }, []);

  const handleToggleSchedule = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    }));
  }, []);

  const handleDeleteSchedule = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((s) => s.id !== id),
    }));
  }, []);

  const handleRunScheduleNow = useCallback((sch: ScheduleItem) => {
    setState((prev) => {
      if (prev.emergencyStop) return prev;
      const zones = { ...prev.zones };
      sch.zoneIds.forEach((zid) => {
        zones[zid] = { ...zones[zid], valveOpen: true, manualTimerSec: sch.durationSec };
      });
      return {
        ...prev,
        zones,
        pumpManualRequest: true,
        logs: [
          createLog(
            'schedule_start',
            sch.zoneIds.length === 1 ? sch.zoneIds[0] : 'ALL',
            `ทดสอบทำงานตามตาราง "${sch.label}" ทันที (${sch.zoneIds.map((z) => `Zone ${z}`).join(', ')}) เวลา ${sch.durationSec} วินาที`,
            prev.simMinutesOfDay,
            { durationSec: sch.durationSec },
          ),
          ...prev.logs,
        ].slice(0, 60),
      };
    });
  }, []);

  const handleResetSystem = useCallback(() => {
    dryAlertLoggedRef.current = false;
    localStorage.removeItem(STORAGE_KEY);
    setSelected(null);
    setState(createInitialFarmState());
  }, []);

  const avgMoisture = getOverallAvgMoisture(state);
  const tankPct = (state.tank.currentL / Math.max(1, state.tank.capacityL)) * 100;
  const pageInfo = TAB_TITLES[activeTab];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#f3f7f4] text-[#13251b]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pumpStatus={state.pumpStatus}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-emerald-950/8 bg-white/95 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="เปิดเมนู"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-emerald-950 sm:text-lg">
                {pageInfo.title}
              </h2>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{pageInfo.subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-xs text-slate-600">
            <div className="hidden items-center gap-1.5 whitespace-nowrap md:flex">
              <Clock className="h-3.5 w-3.5 text-emerald-700" />
              <span>{THAI_DAYS_FULL[state.simDayOfWeek]}</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatSimTime(state.simMinutesOfDay)}
              </span>
            </div>
            <span className="hidden text-slate-300 md:inline">|</span>
            <div className="hidden items-center gap-2 whitespace-nowrap xl:flex">
              <span>เฉลี่ยดิน <strong className="font-mono-num text-emerald-800">{avgMoisture.toFixed(0)}%</strong></span>
              <span aria-hidden="true">·</span>
              <span>ถังน้ำ <strong className="font-mono-num text-sky-700">{tankPct.toFixed(0)}%</strong></span>
            </div>
            {state.emergencyStop && (
              <button
                type="button"
                onClick={handleClearEmergencyStop}
                className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <OctagonAlert className="h-3.5 w-3.5" />
                <span>ปลดล็อก E-STOP</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`flex-1 ${
            activeTab === 'garden'
              ? 'overflow-hidden p-2.5 sm:p-4'
              : 'thin-scroll overflow-y-auto p-4 sm:p-6'
          }`}
        >
          {activeTab === 'garden' && (
            <div className="h-full w-full">
              <SmartGarden3D
                state={state}
                selected={selected}
                onSelect={setSelected}
                onToggleMode={handleToggleMode}
                onTogglePump={handleTogglePump}
                onToggleZoneValve={handleToggleZoneValve}
                onEmergencyStop={handleEmergencyStop}
                onClearEmergencyStop={handleClearEmergencyStop}
                onRefillTank={handleRefillTank}
                onSetPlantMoisture={handleSetPlantMoisture}
                onSimulateDryZone={handleSimulateDryZone}
                onToggleLabels={() => setState((prev) => ({ ...prev, showMoistureLabels: !prev.showMoistureLabels }))}
                onToggleSimRunning={() => setState((prev) => ({ ...prev, simRunning: !prev.simRunning }))}
              />
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setActiveTab}
              onTogglePump={handleTogglePump}
              onRefillTank={handleRefillTank}
            />
          )}

          {activeTab === 'controls' && (
            <ControlsView
              state={state}
              onSetMode={handleSetMode}
              onTogglePump={handleTogglePump}
              onToggleZoneValve={handleToggleZoneValve}
              onStartTimedZone={handleStartTimedZone}
              onEmergencyStop={handleEmergencyStop}
              onClearEmergencyStop={handleClearEmergencyStop}
              onRefillTank={handleRefillTank}
              onDrainTankForTest={handleDrainTankForTest}
              onUpdateEnv={(patch) =>
                setState((prev) => ({ ...prev, environment: { ...prev.environment, ...patch } }))
              }
              onSetSimSpeed={(simSpeed) => setState((prev) => ({ ...prev, simSpeed }))}
              onToggleSimRunning={() => setState((prev) => ({ ...prev, simRunning: !prev.simRunning }))}
              onSetLowTankThreshold={(lowThresholdPct) =>
                setState((prev) => ({ ...prev, tank: { ...prev.tank, lowThresholdPct } }))
              }
              onSimulateAllDry={handleSimulateAllDry}
              onResetSystem={handleResetSystem}
            />
          )}

          {activeTab === 'zones' && (
            <ZonesView
              state={state}
              onUpdateZone={handleUpdateZone}
              onToggleZoneValve={handleToggleZoneValve}
              onSetPlantMoisture={handleSetPlantMoisture}
              onSimulateDryZone={handleSimulateDryZone}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              state={state}
              onAddSchedule={handleAddSchedule}
              onToggleSchedule={handleToggleSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onRunScheduleNow={handleRunScheduleNow}
            />
          )}

          {activeTab === 'reports' && <ReportsView state={state} />}

          {activeTab === 'iot' && <IoTBlueprintView state={state} />}
        </main>
      </div>
    </div>
  );
}

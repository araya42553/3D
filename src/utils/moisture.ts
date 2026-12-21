import { FarmState, LogEventType, ZoneId } from '../types/farm';

export type MoistureLevelKey = 'dry' | 'low' | 'optimal' | 'high';

export interface MoistureMeta {
  key: MoistureLevelKey;
  label: string;
  actionHint: string;
  color: string;
  bgSoft: string;
  textColor: string;
  borderColor: string;
  threeHex: number;
}

export function getMoistureMeta(value: number): MoistureMeta {
  if (value <= 30) {
    return {
      key: 'dry',
      label: 'ดินแห้ง ต้องรดน้ำ',
      actionHint: 'ควรเปิดน้ำทันที',
      color: '#dc2626',
      bgSoft: '#fef2f2',
      textColor: '#b91c1c',
      borderColor: '#fecaca',
      threeHex: 0xdc2626,
    };
  }
  if (value <= 50) {
    return {
      key: 'low',
      label: 'ความชื้นต่ำ',
      actionHint: 'เฝ้าระวัง / ใกล้ถึงเกณฑ์',
      color: '#d97706',
      bgSoft: '#fffbeb',
      textColor: '#b45309',
      borderColor: '#fde68a',
      threeHex: 0xd97706,
    };
  }
  if (value <= 80) {
    return {
      key: 'optimal',
      label: 'ความชื้นเหมาะสม',
      actionHint: 'สภาพดินสมบูรณ์ดี',
      color: '#16a34a',
      bgSoft: '#f0fdf4',
      textColor: '#15803d',
      borderColor: '#bbf7d0',
      threeHex: 0x16a34a,
    };
  }
  return {
    key: 'high',
    label: 'ความชื้นสูง',
    actionHint: 'ดินชุ่มน้ำมาก หยุดรดน้ำชั่วคราว',
    color: '#0284c7',
    bgSoft: '#f0f9ff',
    textColor: '#0369a1',
    borderColor: '#bae6fd',
    threeHex: 0x0284c7,
  };
}

export function formatSimTime(minutesOfDay: number): string {
  const clamped = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} น.`;
}

export function formatSimTimeShort(minutesOfDay: number): string {
  const clamped = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const THAI_DAYS_FULL = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

export function getLogTypeLabel(type: LogEventType): string {
  switch (type) {
    case 'auto_start':
      return 'อัตโนมัติ: เริ่มรดน้ำ';
    case 'auto_stop':
      return 'อัตโนมัติ: หยุดรดน้ำ';
    case 'manual_start':
      return 'กำหนดเอง: เปิดน้ำ';
    case 'manual_stop':
      return 'กำหนดเอง: ปิดน้ำ';
    case 'schedule_start':
      return 'ตามตารางเวลา';
    case 'emergency_stop':
      return 'หยุดฉุกเฉิน';
    case 'dry_protect':
      return 'ป้องกันน้ำแห้ง';
    case 'tank_refill':
      return 'เติมน้ำในถัง';
    case 'system_reset':
      return 'รีเซ็ตระบบ';
  }
}

export function getLogTypeColor(type: LogEventType): string {
  switch (type) {
    case 'auto_start':
    case 'schedule_start':
      return '#15803d';
    case 'auto_stop':
    case 'manual_stop':
      return '#475569';
    case 'manual_start':
    case 'tank_refill':
      return '#0284c7';
    case 'emergency_stop':
      return '#dc2626';
    case 'dry_protect':
      return '#d97706';
    case 'system_reset':
      return '#64748b';
  }
}

export function getZoneAvgMoisture(state: FarmState, zoneId: ZoneId): number {
  const zPlants = state.plants.filter((p) => p.zoneId === zoneId);
  if (zPlants.length === 0) return 0;
  const sum = zPlants.reduce((acc, p) => acc + p.moisture, 0);
  return sum / zPlants.length;
}

export function getOverallAvgMoisture(state: FarmState): number {
  if (state.plants.length === 0) return 0;
  return state.plants.reduce((acc, p) => acc + p.moisture, 0) / state.plants.length;
}

export function getWateringPlantCount(state: FarmState): number {
  if (!state.pumpOn) return 0;
  return state.plants.filter((p) => state.zones[p.zoneId]?.valveOpen).length;
}

export function exportLogsAndReportCSV(state: FarmState): void {
  const header = [
    'ประเภทข้อมูล',
    'วันที่/เวลาจำลอง',
    'โซน',
    'รายละเอียดเหตุการณ์',
    'ปริมาณน้ำ (ลิตร)',
    'ระยะเวลา (วินาที)',
    'ความชื้นก่อนรด (%)',
    'ความชื้นหลังรด (%)',
  ];

  const rows: string[][] = [header];

  state.logs.forEach((log) => {
    rows.push([
      getLogTypeLabel(log.type),
      log.simTime,
      log.zoneId === 'ALL' ? 'ทุกโซน' : `Zone ${log.zoneId} (${state.zones[log.zoneId].name})`,
      log.message.replace(/"/g, '""'),
      log.waterLiters !== undefined ? log.waterLiters.toFixed(2) : '',
      log.durationSec !== undefined ? String(Math.round(log.durationSec)) : '',
      log.moistureBefore !== undefined ? log.moistureBefore.toFixed(1) : '',
      log.moistureAfter !== undefined ? log.moistureAfter.toFixed(1) : '',
    ]);
  });

  rows.push([]);
  rows.push(['สรุปรายงานความชื้นปัจจุบันรายต้น']);
  rows.push(['รหัสต้นไม้', 'ชื่อต้นไม้', 'โซน', 'ความชื้นปัจจุบัน (%)', 'สถานะ', 'ปริมาณน้ำสะสม (ลิตร)']);

  state.plants.forEach((plant) => {
    const meta = getMoistureMeta(plant.moisture);
    rows.push([
      plant.id,
      plant.name,
      `Zone ${plant.zoneId} - ${state.zones[plant.zoneId].name}`,
      plant.moisture.toFixed(1),
      meta.label,
      plant.totalWaterReceivedL.toFixed(2),
    ]);
  });

  rows.push([]);
  rows.push(['สถิติย้อนหลัง 7 วัน']);
  rows.push(['วันที่', 'ใช้น้ำรวม (ลิตร)', 'Zone A (%)', 'Zone B (%)', 'Zone C (%)', 'Zone D (%)', 'จำนวนครั้งเปิดปั๊ม', 'ประสิทธิภาพ (%)']);
  state.dailyStats.forEach((d) => {
    rows.push([
      d.dateLabel,
      d.waterUsedL.toFixed(1),
      d.avgMoistureA.toFixed(1),
      d.avgMoistureB.toFixed(1),
      d.avgMoistureC.toFixed(1),
      d.avgMoistureD.toFixed(1),
      String(d.pumpRuns),
      d.efficiencyPct.toFixed(1),
    ]);
  });

  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell ?? '')}"`).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const nowStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `smart-watering-report-${nowStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

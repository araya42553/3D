import { useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import { ActiveTab, FarmState, ZoneId } from '../types/farm';
import {
  getLogTypeColor,
  getLogTypeLabel,
  getMoistureMeta,
  getOverallAvgMoisture,
  getWateringPlantCount,
  getZoneAvgMoisture,
} from '../utils/moisture';
import {
  ArrowRight,
  Droplets,
  Gauge,
  Power,
  Sprout,
  Thermometer,
  Waves,
} from 'lucide-react';

Chart.register(...registerables);

interface DashboardViewProps {
  state: FarmState;
  onNavigate: (tab: ActiveTab) => void;
  onTogglePump: () => void;
  onRefillTank: () => void;
}

function RadialGauge({
  value,
  max = 100,
  color,
  label,
  sublabel,
}: {
  value: number;
  max?: number;
  color: string;
  label: string;
  sublabel: string;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const r = 46;
  const circumference = Math.PI * r; // semicircle
  const dashOffset = circumference * (1 - pct);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 72" className="h-24 w-40">
        <path
          d="M 14 60 A 46 46 0 0 1 106 60"
          fill="none"
          stroke="#e2ebe5"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M 14 60 A 46 46 0 0 1 106 60"
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
        <text
          x="60"
          y="54"
          textAnchor="middle"
          className="font-mono-num fill-slate-900 text-[20px] font-bold"
        >
          {Math.round(value)}%
        </text>
      </svg>
      <div className="text-xs font-semibold text-slate-800">{label}</div>
      <div className="text-[11px] text-slate-500">{sublabel}</div>
    </div>
  );
}

export function DashboardView({
  state,
  onNavigate,
  onTogglePump,
  onRefillTank,
}: DashboardViewProps) {
  const moistureChartRef = useRef<HTMLCanvasElement | null>(null);
  const waterChartRef = useRef<HTMLCanvasElement | null>(null);
  const moistureInstanceRef = useRef<Chart | null>(null);
  const waterInstanceRef = useRef<Chart | null>(null);

  const avgMoisture = getOverallAvgMoisture(state);
  const avgMeta = getMoistureMeta(avgMoisture);
  const wateringCount = getWateringPlantCount(state);
  const tankPct = (state.tank.currentL / Math.max(1, state.tank.capacityL)) * 100;

  // Build / Update Soil Moisture Real-time Trend Chart
  useEffect(() => {
    const canvas = moistureChartRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const labels = state.telemetryHistory.map((pt) => pt.timeLabel);
    const datasets = [
      {
        label: 'Zone A (ไม้ดอก)',
        data: state.telemetryHistory.map((pt) => pt.A),
        borderColor: '#d97706',
        backgroundColor: 'rgba(217,119,6,0.08)',
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2.5,
      },
      {
        label: 'Zone B (ไม้ประดับ)',
        data: state.telemetryHistory.map((pt) => pt.B),
        borderColor: '#15803d',
        backgroundColor: 'rgba(21,128,61,0.08)',
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2.5,
      },
      {
        label: 'Zone C (ผักสวนครัว)',
        data: state.telemetryHistory.map((pt) => pt.C),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2,132,199,0.08)',
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2.5,
      },
      {
        label: 'Zone D (ไม้ผล)',
        data: state.telemetryHistory.map((pt) => pt.D),
        borderColor: '#65a30d',
        backgroundColor: 'rgba(101,163,13,0.08)',
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2.5,
      },
    ];

    if (moistureInstanceRef.current) {
      moistureInstanceRef.current.data.labels = labels;
      moistureInstanceRef.current.data.datasets.forEach((ds, i) => {
        ds.data = datasets[i].data;
      });
      moistureInstanceRef.current.update('none');
      return;
    }

    moistureInstanceRef.current = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              font: { family: 'Noto Sans Thai, sans-serif', size: 11 },
            },
          },
        },
        scales: {
          y: {
            min: 0,
            max: 100,
            grid: { color: 'rgba(15,45,30,0.06)' },
            ticks: {
              callback: (v) => `${v}%`,
              font: { family: 'IBM Plex Mono, monospace', size: 11 },
            },
          },
          x: {
            grid: { display: false },
            ticks: { font: { family: 'IBM Plex Mono, monospace', size: 11 } },
          },
        },
      },
    });
  }, [state.telemetryHistory]);

  // Build / Update Daily Water Usage Bar Chart
  useEffect(() => {
    const canvas = waterChartRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const labels = state.dailyStats.map((d) => d.dateLabel);
    const data = state.dailyStats.map((d) => Number(d.waterUsedL.toFixed(1)));

    if (waterInstanceRef.current) {
      waterInstanceRef.current.data.labels = labels;
      waterInstanceRef.current.data.datasets[0].data = data;
      waterInstanceRef.current.update('none');
      return;
    }

    waterInstanceRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'ปริมาณการใช้น้ำ (ลิตร)',
            data,
            backgroundColor: labels.map((_, i) =>
              i === labels.length - 1 ? '#0284c7' : '#7dd3fc',
            ),
            borderRadius: 6,
            maxBarThickness: 38,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(15,45,30,0.06)' },
            ticks: {
              callback: (v) => `${v}L`,
              font: { family: 'IBM Plex Mono, monospace', size: 11 },
            },
          },
          x: {
            grid: { display: false },
            ticks: { font: { family: 'Noto Sans Thai, sans-serif', size: 11 } },
          },
        },
      },
    });
  }, [state.dailyStats]);

  useEffect(() => {
    return () => {
      moistureInstanceRef.current?.destroy();
      moistureInstanceRef.current = null;
      waterInstanceRef.current?.destroy();
      waterInstanceRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-5">
      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>จำนวนต้นไม้ทั้งหมด</span>
            <Sprout className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {state.plants.length}
            </span>
            <span className="text-xs text-slate-500">ต้น · 4 โซน</span>
          </div>
          <p className="mt-2 text-xs text-emerald-700">
            กำลังได้รับน้ำ <strong className="font-mono-num">{wateringCount}</strong> ต้น
          </p>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ความชื้นในดินเฉลี่ย</span>
            <Gauge className="h-4 w-4" style={{ color: avgMeta.color }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {avgMoisture.toFixed(1)}%
            </span>
          </div>
          <p className="mt-2 text-xs font-medium" style={{ color: avgMeta.textColor }}>
            {avgMeta.label}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>อุณหภูมิและความชื้นอากาศ</span>
            <Thermometer className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {state.environment.temperatureC.toFixed(1)}°C
            </span>
            <span className="font-mono-num text-sm font-medium text-sky-700">
              {Math.round(state.environment.airHumidityPct)}% RH
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">เซนเซอร์ DHT22 (จำลอง) · {state.environment.lightLabel}</p>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ปริมาณการใช้น้ำรายวัน</span>
            <Droplets className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {state.waterUsedTodayTotalL.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">ลิตร</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            เปิดปั๊มวันนี้ <strong className="font-mono-num text-slate-800">{state.pumpTotalRunsToday}</strong> ครั้ง
          </p>
        </div>
      </div>

      {/* Gauges + Pump Status + Zone Summary Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Gauges Card */}
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">มาตรวัดหลักแบบเรียลไทม์</h3>
            <Waves className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <RadialGauge
              value={avgMoisture}
              color={avgMeta.color}
              label="ความชื้นดินเฉลี่ย"
              sublabel={avgMeta.label}
            />
            <RadialGauge
              value={tankPct}
              color={tankPct <= state.tank.lowThresholdPct ? '#dc2626' : '#0284c7'}
              label="น้ำในถังเก็บ"
              sublabel={`${state.tank.currentL.toFixed(0)} / ${state.tank.capacityL} L`}
            />
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              เกณฑ์ตัดปั๊มป้องกันน้ำแห้ง: <strong className="font-mono-num text-slate-700">{state.tank.lowThresholdPct}%</strong>
            </span>
            <button
              type="button"
              onClick={onRefillTank}
              className="whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100"
            >
              เติมน้ำถังเต็ม
            </button>
          </div>
        </div>

        {/* Pump & Mode Control Summary */}
        <div className="flex flex-col justify-between rounded-xl border border-emerald-950/8 bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">สถานะปั๊มน้ำและระบบควบคุม</h3>
              <Power className={`h-4 w-4 ${state.pumpOn ? 'text-emerald-600' : 'text-slate-400'}`} />
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="text-xs text-slate-500">สถานะปั๊มน้ำปัจจุบัน</div>
              <div
                className={`mt-1 text-xl font-bold ${
                  state.pumpStatus === 'emergency_stop'
                    ? 'text-red-600'
                    : state.pumpStatus === 'dry_protect'
                      ? 'text-amber-600'
                      : state.pumpOn
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                }`}
              >
                {state.pumpStatus === 'emergency_stop'
                  ? 'หยุดฉุกเฉิน (Emergency Stop)'
                  : state.pumpStatus === 'dry_protect'
                    ? 'ล็อกป้องกันปั๊มน้ำแห้ง'
                    : state.pumpOn
                      ? 'กำลังสูบน้ำจ่ายตามโซน'
                      : 'ปิดพักการทำงาน'}
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                <span>โหมด: <strong>{state.mode === 'auto' ? 'อัตโนมัติ (Auto)' : 'กำหนดเอง (Manual)'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>เวลาทำงานรวม <strong className="font-mono-num">{Math.round(state.pumpActiveSecondsToday)}</strong> วิ.</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onTogglePump}
              className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                state.pumpOn
                  ? 'bg-slate-700 hover:bg-slate-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {state.pumpOn ? 'ปิดปั๊มน้ำ' : 'เปิดปั๊มน้ำ'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('garden')}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
            >
              <span>ดูสวน 3 มิติ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Zones Moisture Bars */}
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">ความชื้นแยกรายโซน (Zone A–D)</h3>
            <button
              type="button"
              onClick={() => onNavigate('zones')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              จัดการโซน
            </button>
          </div>
          <div className="mt-4 space-y-3.5">
            {(['A', 'B', 'C', 'D'] as ZoneId[]).map((zid) => {
              const z = state.zones[zid];
              const avg = getZoneAvgMoisture(state, zid);
              const meta = getMoistureMeta(avg);
              const flowing = state.pumpOn && z.valveOpen;
              return (
                <div key={zid}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      Zone {zid}: {z.name}
                      {flowing && <span className="ml-1.5 text-[11px] font-semibold text-sky-600">· กำลังรดน้ำ</span>}
                    </span>
                    <span className="font-mono-num font-semibold" style={{ color: meta.textColor }}>
                      {avg.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${avg}%`, backgroundColor: meta.color }}
                    />
                  </div>
                  <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
                    <span>เป้าหมาย {z.targetMin}–{z.targetMax}%</span>
                    <span className="font-mono-num">{z.waterUsedTodayL.toFixed(1)} L</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5 xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">แนวโน้มความชื้นในดินแบบเรียลไทม์</h3>
              <p className="text-xs text-slate-500">ข้อมูลเซนเซอร์จำลองจากแปลง Zone A, B, C และ D</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <canvas ref={moistureChartRef} />
          </div>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">ปริมาณการใช้น้ำรายวัน (7 วัน)</h3>
              <p className="text-xs text-slate-500">หน่วย: ลิตรต่อวัน</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <canvas ref={waterChartRef} />
          </div>
        </div>
      </div>

      {/* Recent Watering History */}
      <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">ประวัติการรดน้ำและการทำงานล่าสุด</h3>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            ดูรายงานทั้งหมด
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="py-2 pr-3 font-medium">เวลาจำลอง</th>
                <th className="py-2 pr-3 font-medium">ประเภทเหตุการณ์</th>
                <th className="py-2 pr-3 font-medium">โซน</th>
                <th className="py-2 pr-3 font-medium">รายละเอียด</th>
                <th className="py-2 text-right font-medium">ปริมาณน้ำ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.logs.slice(0, 6).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="font-mono-num whitespace-nowrap py-2.5 pr-3 text-slate-600">
                    {log.simTime}
                  </td>
                  <td
                    className="whitespace-nowrap py-2.5 pr-3 font-semibold"
                    style={{ color: getLogTypeColor(log.type) }}
                  >
                    {getLogTypeLabel(log.type)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-slate-700">
                    {log.zoneId === 'ALL' ? 'ทุกโซน' : `Zone ${log.zoneId}`}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{log.message}</td>
                  <td className="font-mono-num whitespace-nowrap py-2.5 text-right text-slate-700">
                    {log.waterLiters !== undefined ? `${log.waterLiters.toFixed(1)} L` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

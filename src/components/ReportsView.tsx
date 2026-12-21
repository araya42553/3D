import { useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import { FarmState, ZoneId } from '../types/farm';
import {
  exportLogsAndReportCSV,
  getLogTypeColor,
  getLogTypeLabel,
  getMoistureMeta,
  getZoneAvgMoisture,
} from '../utils/moisture';
import { Download } from 'lucide-react';

Chart.register(...registerables);

interface ReportsViewProps {
  state: FarmState;
}

export function ReportsView({ state }: ReportsViewProps) {
  const trendRef = useRef<HTMLCanvasElement | null>(null);
  const zonePieRef = useRef<HTMLCanvasElement | null>(null);
  const usageRef = useRef<HTMLCanvasElement | null>(null);

  const avgEff =
    state.dailyStats.reduce((a, d) => a + d.efficiencyPct, 0) / Math.max(1, state.dailyStats.length);
  const total7DayWater = state.dailyStats.reduce((a, d) => a + d.waterUsedL, 0);
  const total7DayRuns = state.dailyStats.reduce((a, d) => a + d.pumpRuns, 0);

  useEffect(() => {
    const charts: Chart[] = [];

    if (trendRef.current) {
      charts.push(
        new Chart(trendRef.current, {
          type: 'line',
          data: {
            labels: state.dailyStats.map((d) => d.dateLabel),
            datasets: [
              {
                label: 'Zone A (ไม้ดอก)',
                data: state.dailyStats.map((d) => d.avgMoistureA),
                borderColor: '#d97706',
                tension: 0.35,
                borderWidth: 2,
              },
              {
                label: 'Zone B (ไม้ประดับ)',
                data: state.dailyStats.map((d) => d.avgMoistureB),
                borderColor: '#15803d',
                tension: 0.35,
                borderWidth: 2,
              },
              {
                label: 'Zone C (ผักสวนครัว)',
                data: state.dailyStats.map((d) => d.avgMoistureC),
                borderColor: '#0284c7',
                tension: 0.35,
                borderWidth: 2,
              },
              {
                label: 'Zone D (ไม้ผล)',
                data: state.dailyStats.map((d) => d.avgMoistureD),
                borderColor: '#65a30d',
                tension: 0.35,
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: {
                  usePointStyle: true,
                  boxWidth: 10,
                  font: { family: 'Noto Sans Thai, sans-serif', size: 11 },
                },
              },
            },
            scales: {
              y: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` } },
              x: { grid: { display: false } },
            },
          },
        }),
      );
    }

    if (zonePieRef.current) {
      charts.push(
        new Chart(zonePieRef.current, {
          type: 'doughnut',
          data: {
            labels: (['A', 'B', 'C', 'D'] as ZoneId[]).map((z) => `Zone ${z}: ${state.zones[z].name}`),
            datasets: [
              {
                data: (['A', 'B', 'C', 'D'] as ZoneId[]).map((z) =>
                  Number(state.zones[z].waterUsedTodayL.toFixed(1)),
                ),
                backgroundColor: ['#d97706', '#15803d', '#0284c7', '#65a30d'],
                borderWidth: 2,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: {
                  boxWidth: 10,
                  font: { family: 'Noto Sans Thai, sans-serif', size: 11 },
                },
              },
            },
          },
        }),
      );
    }

    if (usageRef.current) {
      charts.push(
        new Chart(usageRef.current, {
          type: 'bar',
          data: {
            labels: state.dailyStats.map((d) => d.dateLabel),
            datasets: [
              {
                label: 'ปริมาณน้ำ (ลิตร)',
                data: state.dailyStats.map((d) => Number(d.waterUsedL.toFixed(1))),
                backgroundColor: '#0ea5e9',
                borderRadius: 6,
                maxBarThickness: 36,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, ticks: { callback: (v) => `${v}L` } },
              x: { grid: { display: false } },
            },
          },
        }),
      );
    }

    return () => {
      charts.forEach((c) => c.destroy());
    };
  }, [state.dailyStats, state.zones]);

  return (
    <div className="space-y-5">
      {/* Header Summary + Export CSV */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-950/8 bg-white p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">รายงานประสิทธิภาพการใช้น้ำและสถิติ</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            สรุปข้อมูลย้อนหลัง 7 วัน จากการทำงานในโหมดจำลอง รองรับส่งออกเป็นไฟล์ CSV สำหรับเปิดใน Excel
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportLogsAndReportCSV(state)}
          className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <Download className="h-4 w-4" />
          <span>ส่งออกข้อมูล CSV</span>
        </button>
      </div>

      {/* Efficiency KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="text-xs text-slate-500">ปริมาณน้ำใช้รวม 7 วัน</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-sky-700">
            {total7DayWater.toFixed(1)} L
          </div>
          <div className="mt-1 text-xs text-slate-500">เฉลี่ย {(total7DayWater / 7).toFixed(1)} ลิตร/วัน</div>
        </div>
        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="text-xs text-slate-500">ประสิทธิภาพการใช้น้ำเฉลี่ย</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-emerald-700">
            {avgEff.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500">ประเมินจากการรักษาความชื้นในเกณฑ์เหมาะสม</div>
        </div>
        <div className="rounded-xl border border-emerald-950/8 bg-white p-4">
          <div className="text-xs text-slate-500">จำนวนครั้งเปิดปั๊มรวม 7 วัน</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
            {total7DayRuns} ครั้ง
          </div>
          <div className="mt-1 text-xs text-slate-500">วันนี้ {state.pumpTotalRunsToday} ครั้ง</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5 xl:col-span-2">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">กราฟความชื้นในดินรายวันแยกตามโซน</h4>
          <div className="h-64 w-full">
            <canvas ref={trendRef} />
          </div>
        </div>
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">สัดส่วนการใช้น้ำวันนี้แยกตามโซน</h4>
          <div className="h-64 w-full">
            <canvas ref={zonePieRef} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">กราฟปริมาณน้ำที่ใช้ (ลิตร/วัน)</h4>
          <div className="h-56 w-full">
            <canvas ref={usageRef} />
          </div>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">รายงานการรดน้ำแยกตามโซน (วันนี้)</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 pr-2 font-medium">โซน</th>
                  <th className="py-2 pr-2 font-medium">ความชื้นเฉลี่ย</th>
                  <th className="py-2 pr-2 font-medium">เป้าหมาย</th>
                  <th className="py-2 text-right font-medium">ใช้น้ำ (L)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(['A', 'B', 'C', 'D'] as ZoneId[]).map((zid) => {
                  const z = state.zones[zid];
                  const avg = getZoneAvgMoisture(state, zid);
                  const meta = getMoistureMeta(avg);
                  return (
                    <tr key={zid}>
                      <td className="py-2.5 pr-2 font-medium text-slate-800">
                        Zone {zid}: {z.name}
                      </td>
                      <td className="py-2.5 pr-2">
                        <span className="font-mono-num font-semibold" style={{ color: meta.textColor }}>
                          {avg.toFixed(1)}%
                        </span>{' '}
                        <span className="text-[10px] text-slate-400">({meta.label})</span>
                      </td>
                      <td className="font-mono-num py-2.5 pr-2 text-slate-600">
                        {z.targetMin}–{z.targetMax}%
                      </td>
                      <td className="font-mono-num py-2.5 text-right font-semibold text-sky-700">
                        {z.waterUsedTodayL.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Full Pump Activation History */}
      <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
        <h4 className="mb-3 text-sm font-semibold text-slate-900">ประวัติการเปิดปั๊มน้ำและเหตุการณ์ทั้งหมด ({state.logs.length} รายการ)</h4>
        <div className="max-h-96 overflow-auto thin-scroll">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">เวลาจำลอง</th>
                <th className="py-2 pr-3 font-medium">ประเภท</th>
                <th className="py-2 pr-3 font-medium">โซน</th>
                <th className="py-2 pr-3 font-medium">รายละเอียด</th>
                <th className="py-2 text-right font-medium">น้ำ (L)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="font-mono-num whitespace-nowrap py-2 pr-3 text-slate-600">
                    {log.simTime}
                  </td>
                  <td
                    className="whitespace-nowrap py-2 pr-3 font-semibold"
                    style={{ color: getLogTypeColor(log.type) }}
                  >
                    {getLogTypeLabel(log.type)}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-slate-700">
                    {log.zoneId === 'ALL' ? 'ทุกโซน' : `Zone ${log.zoneId}`}
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{log.message}</td>
                  <td className="font-mono-num whitespace-nowrap py-2 text-right text-slate-700">
                    {log.waterLiters !== undefined ? log.waterLiters.toFixed(1) : '—'}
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

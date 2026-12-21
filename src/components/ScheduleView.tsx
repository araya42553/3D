import { useState } from 'react';
import { FarmState, ScheduleItem, ZoneId } from '../types/farm';
import { formatSimTime, THAI_DAYS_SHORT } from '../utils/moisture';
import { CalendarClock, Play, Plus, Trash2 } from 'lucide-react';

interface ScheduleViewProps {
  state: FarmState;
  onAddSchedule: (item: Omit<ScheduleItem, 'id'>) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
  onRunScheduleNow: (item: ScheduleItem) => void;
}

export function ScheduleView({
  state,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onRunScheduleNow,
}: ScheduleViewProps) {
  const [label, setLabel] = useState('');
  const [time, setTime] = useState('07:30');
  const [durationSec, setDurationSec] = useState(30);
  const [zoneIds, setZoneIds] = useState<ZoneId[]>(['A', 'C']);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleDay = (d: number) => {
    setDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b),
    );
  };

  const toggleZone = (z: ZoneId) => {
    setZoneIds((prev) =>
      prev.includes(z) ? prev.filter((x) => x !== z) : [...prev, z].sort(),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (zoneIds.length === 0) {
      setErrorMsg('กรุณาเลือกอย่างน้อย 1 โซน');
      return;
    }
    if (days.length === 0) {
      setErrorMsg('กรุณาเลือกอย่างน้อย 1 วัน');
      return;
    }
    setErrorMsg('');
    onAddSchedule({
      label: label.trim() || `รดน้ำรอบ ${time} น.`,
      time,
      days,
      zoneIds,
      durationSec,
      enabled: true,
    });
    setLabel('');
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      {/* Schedule List */}
      <div className="space-y-4 xl:col-span-2">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">ตารางการรดน้ำอัตโนมัติ</h3>
              <p className="text-xs text-slate-500">
                เวลาจำลองปัจจุบัน:{' '}
                <strong className="font-mono-num text-emerald-800">
                  {formatSimTime(state.simMinutesOfDay)}
                </strong>{' '}
                · กด "ทดสอบทันที" เพื่อดูการทำงานตามตารางได้โดยไม่ต้องรอเวลาจริง
              </p>
            </div>
            <CalendarClock className="h-5 w-5 text-emerald-700" />
          </div>

          {state.schedules.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              ยังไม่มีตารางเวลารดน้ำ กรุณาเพิ่มตารางใหม่ทางด้านขวา
            </div>
          ) : (
            <div className="space-y-3">
              {state.schedules.map((sch) => (
                <div
                  key={sch.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
                    sch.enabled
                      ? 'border-emerald-950/10 bg-[#fbfdfc]'
                      : 'border-slate-200/70 bg-slate-50/70 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="font-mono-num text-2xl font-bold text-emerald-900">
                      {sch.time}
                      <span className="ml-1 text-xs font-medium text-slate-500">น.</span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{sch.label}</div>
                      <div className="mt-1 text-xs text-slate-600">
                        โซน:{' '}
                        <strong>
                          {sch.zoneIds.map((z) => `Zone ${z}`).join(', ')}
                        </strong>{' '}
                        · ระยะเวลา <strong className="font-mono-num">{sch.durationSec}</strong> วินาที
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] text-slate-500">
                        {THAI_DAYS_SHORT.map((dLabel, idx) => (
                          <span
                            key={dLabel}
                            className={`rounded px-1.5 py-0.5 ${
                              sch.days.includes(idx)
                                ? 'bg-emerald-100 font-semibold text-emerald-800'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {dLabel}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRunScheduleNow(sch)}
                      className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>ทดสอบทันที</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSchedule(sch.id)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        sch.enabled
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-300 text-slate-700 hover:bg-slate-400'
                      }`}
                    >
                      {sch.enabled ? 'เปิดใช้' : 'ปิดอยู่'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSchedule(sch.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="ลบตารางรดน้ำ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Schedule Form */}
      <form
        onSubmit={handleSubmit}
        className="h-fit rounded-xl border border-emerald-950/8 bg-white p-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <Plus className="h-4 w-4 text-emerald-700" />
          <h3 className="text-base font-semibold text-slate-900">เพิ่มตารางรดน้ำใหม่</h3>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-700">ชื่อตารางเวลา</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="เช่น รดน้ำช่วงสายแปลงผัก"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">เวลาเริ่ม (น.)</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="font-mono-num w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">ระยะเวลา (วินาที)</label>
              <input
                type="number"
                min={5}
                max={300}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(5, Math.min(300, Number(e.target.value))))}
                className="font-mono-num w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-medium text-slate-700">เลือกโซนที่ต้องการรดน้ำ</label>
            <div className="grid grid-cols-2 gap-2">
              {(['A', 'B', 'C', 'D'] as ZoneId[]).map((z) => {
                const active = zoneIds.includes(z);
                return (
                  <button
                    key={z}
                    type="button"
                    onClick={() => toggleZone(z)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Zone {z}: {state.zones[z].name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-medium text-slate-700">วันในสัปดาห์</label>
            <div className="flex flex-wrap gap-1.5">
              {THAI_DAYS_SHORT.map((dLabel, idx) => {
                const active = days.includes(idx);
                return (
                  <button
                    key={dLabel}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {dLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}

          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            บันทึกตารางเวลารดน้ำ
          </button>
        </div>
      </form>
    </div>
  );
}

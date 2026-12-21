import { FarmState, ZoneId } from '../types/farm';
import { getMoistureMeta, getZoneAvgMoisture } from '../utils/moisture';
import {
  Droplets,
  OctagonAlert,
  Pause,
  Play,
  Power,
  RotateCcw,
  ShieldAlert,
  Timer,
  Waves,
} from 'lucide-react';

interface ControlsViewProps {
  state: FarmState;
  onSetMode: (mode: 'auto' | 'manual') => void;
  onTogglePump: () => void;
  onToggleZoneValve: (zoneId: ZoneId) => void;
  onStartTimedZone: (zoneId: ZoneId, durationSec: number) => void;
  onEmergencyStop: () => void;
  onClearEmergencyStop: () => void;
  onRefillTank: () => void;
  onDrainTankForTest: () => void;
  onUpdateEnv: (patch: Partial<FarmState['environment']>) => void;
  onSetSimSpeed: (speed: number) => void;
  onToggleSimRunning: () => void;
  onSetLowTankThreshold: (pct: number) => void;
  onSimulateAllDry: () => void;
  onResetSystem: () => void;
}

export function ControlsView({
  state,
  onSetMode,
  onTogglePump,
  onToggleZoneValve,
  onStartTimedZone,
  onEmergencyStop,
  onClearEmergencyStop,
  onRefillTank,
  onDrainTankForTest,
  onUpdateEnv,
  onSetSimSpeed,
  onToggleSimRunning,
  onSetLowTankThreshold,
  onSimulateAllDry,
  onResetSystem,
}: ControlsViewProps) {
  const tankPct = (state.tank.currentL / Math.max(1, state.tank.capacityL)) * 100;

  return (
    <div className="space-y-5">
      {/* Mode Selector + Emergency Stop Banner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">โหมดการทำงานของระบบรดน้ำ</h3>
              <p className="mt-1 text-xs text-slate-500">
                เลือกควบคุมอัตโนมัติตามค่าเซนเซอร์ความชื้นในดิน หรือสั่งงานปั๊มและวาล์วด้วยตนเอง
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onSetMode('auto')}
                className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  state.mode === 'auto'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Automatic Mode
              </button>
              <button
                type="button"
                onClick={() => onSetMode('manual')}
                className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  state.mode === 'manual'
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Manual Mode
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={onTogglePump}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white transition-colors ${
                state.pumpOn
                  ? 'bg-slate-800 hover:bg-slate-900'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              <Power className="h-4 w-4" />
              <span>{state.pumpOn ? 'ปิดปั๊มน้ำหลัก' : 'เปิดปั๊มน้ำหลัก'}</span>
            </button>

            <button
              type="button"
              onClick={onRefillTank}
              className="flex items-center justify-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-900 hover:bg-sky-100"
            >
              <Waves className="h-4 w-4 text-sky-700" />
              <span>เติมน้ำถังเต็ม</span>
            </button>

            <button
              type="button"
              onClick={onSimulateAllDry}
              className="flex items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Droplets className="h-4 w-4 text-amber-700" />
              <span>จำลองดินแห้งทุกโซน</span>
            </button>
          </div>
        </div>

        {/* Emergency Stop Card */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-5 ${
            state.emergencyStop
              ? 'border-red-300 bg-red-50'
              : 'border-emerald-950/8 bg-white'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-red-700">
              <OctagonAlert className="h-5 w-5" />
              <h3 className="text-base font-semibold">หยุดระบบฉุกเฉิน</h3>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              ตัดการทำงานของปั๊มน้ำและปิดวาล์วทุกโซนทันที เพื่อความปลอดภัยเมื่อพบท่อรั่วหรือน้ำล้น
            </p>
          </div>
          <div className="mt-4">
            {state.emergencyStop ? (
              <button
                type="button"
                onClick={onClearEmergencyStop}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                ปลดล็อกและคืนค่าพร้อมทำงาน
              </button>
            ) : (
              <button
                type="button"
                onClick={onEmergencyStop}
                className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
              >
                หยุดฉุกเฉิน (E-STOP)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Individual Zone Sprinkler & Timed Watering Control */}
      <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">ควบคุมสปริงเกอร์และตั้งเวลารดน้ำรายโซน</h3>
            <p className="text-xs text-slate-500">เปิด/ปิดวาล์วแยกอิสระ หรือสั่งรดน้ำแบบนับถอยหลัง</p>
          </div>
          <span className="text-xs text-slate-500">
            กำลังเปิดวาล์ว{' '}
            <strong className="font-mono-num text-emerald-800">
              {(['A', 'B', 'C', 'D'] as ZoneId[]).filter((z) => state.zones[z].valveOpen).length}/4
            </strong>{' '}
            โซน
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(['A', 'B', 'C', 'D'] as ZoneId[]).map((zid) => {
            const z = state.zones[zid];
            const avg = getZoneAvgMoisture(state, zid);
            const meta = getMoistureMeta(avg);
            const flowing = state.pumpOn && z.valveOpen;

            return (
              <div
                key={zid}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#fbfdfc] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Zone {zid}: {z.name}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: flowing ? '#0284c7' : z.valveOpen ? '#16a34a' : '#cbd5e1' }}
                    />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-mono-num text-2xl font-bold" style={{ color: meta.textColor }}>
                      {avg.toFixed(1)}%
                    </span>
                    <span className="text-[11px] text-slate-500">
                      เป้า {z.targetMin}–{z.targetMax}%
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium" style={{ color: meta.textColor }}>
                    {meta.label}
                  </div>
                  {z.manualTimerSec > 0 && (
                    <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-sky-700">
                      <Timer className="h-3.5 w-3.5" />
                      <span>เหลือเวลารดน้ำ {Math.ceil(z.manualTimerSec)} วินาที</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => onToggleZoneValve(zid)}
                    className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                      z.valveOpen
                        ? 'bg-sky-600 hover:bg-sky-700'
                        : 'bg-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {z.valveOpen ? 'ปิดสปริงเกอร์' : 'เปิดสปริงเกอร์'}
                  </button>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[15, 30, 60].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onStartTimedZone(zid, sec)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                      >
                        {sec} วิ.
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dry-Run Protection & Environment Simulation Sliders */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-slate-900">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-semibold">ระบบป้องกันปั๊มน้ำแห้ง (Dry-Run Protection)</h3>
          </div>
          <p className="text-xs text-slate-500">
            หากปริมาณน้ำในถังต่ำกว่าเกณฑ์ที่ตั้งไว้ ระบบจะหยุดปั๊มน้ำโดยอัตโนมัติเพื่อป้องกันมอเตอร์ไหม้
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700">ระดับน้ำในถังปัจจุบัน</span>
                <span className="font-mono-num font-semibold text-sky-700">
                  {state.tank.currentL.toFixed(1)} / {state.tank.capacityL} L ({tankPct.toFixed(0)}%)
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${tankPct}%`,
                    backgroundColor: tankPct <= state.tank.lowThresholdPct ? '#dc2626' : '#0284c7',
                  }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700">เกณฑ์ตัดปั๊มเมื่อน้ำต่ำ</span>
                <span className="font-mono-num font-semibold text-amber-700">{state.tank.lowThresholdPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={40}
                value={state.tank.lowThresholdPct}
                onChange={(e) => onSetLowTankThreshold(Number(e.target.value))}
                className="farm-slider farm-slider-water w-full"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onDrainTankForTest}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                ทดสอบน้ำในถังต่ำ (8%)
              </button>
              <button
                type="button"
                onClick={onRefillTank}
                className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100"
              >
                เติมน้ำเต็มถัง (100%)
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">จำลองสภาพอากาศและความเร็วเวลา</h3>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={onToggleSimRunning}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-white"
              >
                {state.simRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{state.simRunning ? 'พัก' : 'เดิน'}</span>
              </button>
              {[1, 2, 5].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onSetSimSpeed(sp)}
                  className={`rounded-md px-2 py-1 font-mono-num text-[11px] font-semibold ${
                    state.simSpeed === sp ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-medium text-slate-700">อุณหภูมิอากาศ (DHT22)</span>
                <span className="font-mono-num font-semibold text-amber-700">
                  {state.environment.temperatureC.toFixed(1)}°C
                </span>
              </div>
              <input
                type="range"
                min={18}
                max={42}
                step={0.5}
                value={state.environment.temperatureC}
                onChange={(e) => onUpdateEnv({ temperatureC: Number(e.target.value) })}
                className="farm-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-medium text-slate-700">ความชื้นสัมพัทธ์ในอากาศ</span>
                <span className="font-mono-num font-semibold text-sky-700">
                  {Math.round(state.environment.airHumidityPct)}% RH
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={95}
                value={Math.round(state.environment.airHumidityPct)}
                onChange={(e) => onUpdateEnv({ airHumidityPct: Number(e.target.value) })}
                className="farm-slider farm-slider-water w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-medium text-slate-700">อัตราการระเหยน้ำในดิน</span>
                <span className="font-mono-num font-semibold text-emerald-700">
                  {state.environment.evaporationMultiplier.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={state.environment.evaporationMultiplier}
                onChange={(e) => onUpdateEnv({ evaporationMultiplier: Number(e.target.value) })}
                className="farm-slider w-full"
              />
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onResetSystem}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>รีเซ็ตข้อมูลตัวอย่างทั้งหมด</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { FarmState, ZoneConfig, ZoneId } from '../types/farm';
import { getMoistureMeta, getZoneAvgMoisture } from '../utils/moisture';
import { Droplets, Power, Sprout } from 'lucide-react';

interface ZonesViewProps {
  state: FarmState;
  onUpdateZone: (zoneId: ZoneId, patch: Partial<ZoneConfig>) => void;
  onToggleZoneValve: (zoneId: ZoneId) => void;
  onSetPlantMoisture: (plantId: string, moisture: number) => void;
  onSimulateDryZone: (zoneId: ZoneId) => void;
}

export function ZonesView({
  state,
  onUpdateZone,
  onToggleZoneValve,
  onSetPlantMoisture,
  onSimulateDryZone,
}: ZonesViewProps) {
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      {(['A', 'B', 'C', 'D'] as ZoneId[]).map((zid) => {
        const zone = state.zones[zid];
        const zPlants = state.plants.filter((p) => p.zoneId === zid);
        const avg = getZoneAvgMoisture(state, zid);
        const meta = getMoistureMeta(avg);
        const flowing = state.pumpOn && zone.valveOpen;

        return (
          <div
            key={zid}
            className="flex flex-col rounded-xl border border-emerald-950/8 bg-white p-5"
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-xs"
                    style={{ backgroundColor: zone.accentColor }}
                  />
                  <h3 className="text-base font-semibold text-slate-900">
                    Zone {zid}: {zone.name}
                  </h3>
                  <span className="text-xs text-slate-400">· {zone.category}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{zone.description}</p>
              </div>
              <div className="text-right">
                <div className="font-mono-num text-2xl font-bold" style={{ color: meta.textColor }}>
                  {avg.toFixed(1)}%
                </div>
                <div className="text-[11px] font-medium" style={{ color: meta.textColor }}>
                  {flowing ? 'กำลังรดน้ำอยู่' : meta.label}
                </div>
              </div>
            </div>

            {/* Settings */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-600">เริ่มรดเมื่อต่ำกว่า</span>
                  <span className="font-mono-num font-semibold text-amber-700">{zone.targetMin}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={65}
                  value={zone.targetMin}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdateZone(zid, {
                      targetMin: v,
                      targetMax: Math.max(v + 10, zone.targetMax),
                    });
                  }}
                  className="farm-slider w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-600">หยุดรดเมื่อถึง</span>
                  <span className="font-mono-num font-semibold text-emerald-700">{zone.targetMax}%</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={95}
                  value={zone.targetMax}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdateZone(zid, {
                      targetMax: v,
                      targetMin: Math.min(zone.targetMin, v - 10),
                    });
                  }}
                  className="farm-slider w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-600">ระยะเวลารด/รอบ</span>
                  <span className="font-mono-num font-semibold text-sky-700">{zone.wateringDurationSec} วิ.</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  value={zone.wateringDurationSec}
                  onChange={(e) => onUpdateZone(zid, { wateringDurationSec: Number(e.target.value) })}
                  className="farm-slider farm-slider-water w-full"
                />
              </div>
            </div>

            {/* Plants in Zone */}
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Sprout className="h-3.5 w-3.5 text-emerald-700" />
                  ต้นไม้ในโซน ({zPlants.length} ต้น) — ปรับค่าความชื้นเพื่อทดสอบได้
                </span>
                <span className="font-mono-num">ใช้น้ำวันนี้ {zone.waterUsedTodayL.toFixed(1)} L</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {zPlants.map((plant) => {
                  const pMeta = getMoistureMeta(plant.moisture);
                  return (
                    <div
                      key={plant.id}
                      className="rounded-lg border border-slate-200/80 bg-[#fbfdfc] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-800">{plant.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {plant.id} · ความต้องการน้ำ: {plant.waterNeedLabel}
                          </div>
                        </div>
                        <span
                          className="font-mono-num text-sm font-bold"
                          style={{ color: pMeta.textColor }}
                        >
                          {Math.round(plant.moisture)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(plant.moisture)}
                        onChange={(e) => onSetPlantMoisture(plant.id, Number(e.target.value))}
                        className="farm-slider mt-2 w-full"
                      />
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span style={{ color: pMeta.textColor }}>{pMeta.label}</span>
                        <span className="font-mono-num text-slate-400">
                          {plant.totalWaterReceivedL.toFixed(1)} L
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Zone Actions */}
            <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => onToggleZoneValve(zid)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                  zone.valveOpen ? 'bg-sky-600 hover:bg-sky-700' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>{zone.valveOpen ? 'ปิดวาล์วรดน้ำโซนนี้' : 'เปิดวาล์วรดน้ำโซนนี้'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSimulateDryZone(zid)}
                className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                <Droplets className="h-3.5 w-3.5" />
                <span>จำลองดินแห้ง</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

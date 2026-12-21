import { useState } from 'react';
import { FarmState, ZoneId } from '../types/farm';
import { getOverallAvgMoisture, getZoneAvgMoisture } from '../utils/moisture';
import { Check, Copy, Cpu, Radio, WifiOff } from 'lucide-react';

interface IoTBlueprintViewProps {
  state: FarmState;
}

const PIN_MAP = [
  { device: 'Soil Moisture Sensor (Zone A)', pin: 'GPIO 34 (ADC1_CH6)', type: 'Analog Input', note: 'เซนเซอร์แบบ Capacitive ลดการกัดกร่อน' },
  { device: 'Soil Moisture Sensor (Zone B)', pin: 'GPIO 35 (ADC1_CH7)', type: 'Analog Input', note: 'ต่อไฟเลี้ยง 3.3V หรือ 5V ตามรุ่นโมดูล' },
  { device: 'Soil Moisture Sensor (Zone C)', pin: 'GPIO 32 (ADC1_CH4)', type: 'Analog Input', note: 'อ่านค่าดิบ 0–4095 แปลงเป็น 0–100%' },
  { device: 'Soil Moisture Sensor (Zone D)', pin: 'GPIO 33 (ADC1_CH5)', type: 'Analog Input', note: 'ควรสอบเทียบค่าแห้ง/เปียกก่อนใช้งานจริง' },
  { device: 'DHT22 Temp & Humidity', pin: 'GPIO 4', type: 'Digital 1-Wire', note: 'ต่อ Pull-up Resistor 10kΩ' },
  { device: 'Water Tank Float / Ultrasonic', pin: 'GPIO 18 / 19', type: 'Digital / Echo', note: 'ใช้ตัดปั๊มป้องกันน้ำแห้ง (Dry-Run)' },
  { device: 'Relay Ch.1 — ปั๊มน้ำหลัก (12V)', pin: 'GPIO 25', type: 'Digital Output', note: 'ขับผ่าน Relay Module + Diode กันไฟย้อน' },
  { device: 'Relay Ch.2–4 — Solenoid Valve', pin: 'GPIO 26, 27, 14', type: 'Digital Output', note: 'แยกควบคุมการจ่ายน้ำเฉพาะโซน' },
];

export function IoTBlueprintView({ state }: IoTBlueprintViewProps) {
  const [copied, setCopied] = useState(false);

  const livePayload = JSON.stringify(
    {
      device_id: 'esp32-smart-farm-01',
      mode: 'SIMULATION_ONLY',
      hardware_connected: false,
      timestamp: new Date().toISOString(),
      environment: {
        temperature_c: Number(state.environment.temperatureC.toFixed(1)),
        humidity_pct: Math.round(state.environment.airHumidityPct),
      },
      tank: {
        level_pct: Number(((state.tank.currentL / state.tank.capacityL) * 100).toFixed(1)),
        volume_liters: Number(state.tank.currentL.toFixed(1)),
        low_cutoff_pct: state.tank.lowThresholdPct,
      },
      pump: {
        active: state.pumpOn,
        status: state.pumpStatus,
        control_mode: state.mode,
      },
      avg_soil_moisture_pct: Number(getOverallAvgMoisture(state).toFixed(1)),
      zones: (['A', 'B', 'C', 'D'] as ZoneId[]).reduce(
        (acc, z) => {
          acc[z] = {
            name: state.zones[z].name,
            moisture_pct: Number(getZoneAvgMoisture(state, z).toFixed(1)),
            valve_open: state.zones[z].valveOpen,
            target_min: state.zones[z].targetMin,
            target_max: state.zones[z].targetMax,
          };
          return acc;
        },
        {} as Record<string, unknown>,
      ),
    },
    null,
    2,
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(livePayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback omitted
    }
  };

  return (
    <div className="space-y-5">
      {/* Clear Separation Notice */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <h3 className="text-sm font-semibold text-amber-950">
              สถานะการเชื่อมต่อฮาร์ดแวร์จริง: ยังไม่ได้เชื่อมต่อ (Simulation Mode Only)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              เว็บแอปพลิเคชันนี้ทำงานใน<strong>โหมดจำลองเพื่อการศึกษา</strong>อย่างสมบูรณ์ ข้อมูลเซนเซอร์และสถานะปั๊มทั้งหมดถูกจำลองภายในเบราว์เซอร์
              ไม่ได้ส่งคำสั่งไปยังอุปกรณ์ฮาร์ดแวร์จริงจนกว่าจะเชื่อมต่อกับบอร์ด ESP32 / ESP32-C3 ผ่าน MQTT Broker หรือ REST API ในอนาคต
            </p>
          </div>
        </div>
      </div>

      {/* Block Architecture SVG Diagram */}
      <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Cpu className="h-4 w-4 text-emerald-700" />
          <h3 className="text-base font-semibold text-slate-900">แผนผังสถาปัตยกรรมระบบ IoT สำหรับต่อยอดฮาร์ดแวร์จริง</h3>
        </div>
        <div className="overflow-x-auto">
          <svg viewBox="0 0 860 220" className="w-full min-w-[680px]">
            <defs>
              <marker id="arrowG" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#15803d" />
              </marker>
            </defs>
            {/* Sensors Box */}
            <rect x="20" y="30" width="180" height="160" rx="12" fill="#f0fdf4" stroke="#86efac" strokeWidth="1.5" />
            <text x="110" y="58" textAnchor="middle" fontSize="13" fontWeight="700" fill="#14532d">ชุดเซนเซอร์ (Input)</text>
            <text x="110" y="88" textAnchor="middle" fontSize="11" fill="#166534">Soil Moisture × 4 โซน</text>
            <text x="110" y="114" textAnchor="middle" fontSize="11" fill="#166534">DHT22 (Temp / RH)</text>
            <text x="110" y="140" textAnchor="middle" fontSize="11" fill="#166534">ลูกลอย / Ultrasonic ถังน้ำ</text>
            <text x="110" y="166" textAnchor="middle" fontSize="10" fill="#64748b">Analog & Digital Signals</text>

            {/* Arrow 1 */}
            <path d="M 200 110 L 250 110" stroke="#15803d" strokeWidth="2.5" markerEnd="url(#arrowG)" />

            {/* ESP32 Box */}
            <rect x="255" y="42" width="165" height="136" rx="12" fill="#eff6ff" stroke="#60a5fa" strokeWidth="1.8" />
            <text x="337" y="74" textAnchor="middle" fontSize="14" fontWeight="700" fill="#1e3a8a">ESP32 / ESP32-C3</text>
            <text x="337" y="100" textAnchor="middle" fontSize="11" fill="#1d4ed8">อ่านค่าความชื้น + ตัดสินใจ</text>
            <text x="337" y="122" textAnchor="middle" fontSize="11" fill="#1d4ed8">Wi-Fi · MQTT Client</text>
            <text x="337" y="148" textAnchor="middle" fontSize="10" fill="#475569">Auto / Manual Logic</text>

            {/* Arrow 2 -> Actuators */}
            <path d="M 420 82 L 480 65" stroke="#0284c7" strokeWidth="2.2" />
            {/* Arrow 3 -> Cloud/Web */}
            <path d="M 420 138 L 480 155" stroke="#0284c7" strokeWidth="2.2" strokeDasharray="5 4" />

            {/* Actuators Box */}
            <rect x="485" y="18" width="175" height="86" rx="12" fill="#fffbeb" stroke="#fcd34d" strokeWidth="1.5" />
            <text x="572" y="44" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#78350f">โมดูล Relay & อุปกรณ์ขับ</text>
            <text x="572" y="68" textAnchor="middle" fontSize="11" fill="#92400e">Water Pump 12V</text>
            <text x="572" y="88" textAnchor="middle" fontSize="11" fill="#92400e">Solenoid Valve Zone A–D</text>

            {/* MQTT Box */}
            <rect x="485" y="118" width="175" height="86" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
            <text x="572" y="146" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#0f172a">MQTT Broker</text>
            <text x="572" y="168" textAnchor="middle" fontSize="10.5" fill="#475569">smartfarm/telemetry</text>
            <text x="572" y="186" textAnchor="middle" fontSize="10.5" fill="#475569">smartfarm/control</text>

            {/* Web App Box */}
            <path d="M 660 161 L 700 161" stroke="#0284c7" strokeWidth="2.2" strokeDasharray="5 4" />
            <rect x="702" y="112" width="138" height="96" rx="12" fill="#ecfdf5" stroke="#34d399" strokeWidth="1.5" />
            <text x="771" y="146" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#065f46">เว็บแอป 3D นี้</text>
            <text x="771" y="169" textAnchor="middle" fontSize="10.5" fill="#047857">Dashboard & 3D</text>
            <text x="771" y="188" textAnchor="middle" fontSize="10" fill="#64748b">(ปัจจุบัน: จำลองข้อมูล)</text>
          </svg>
        </div>
      </div>

      {/* Pinout Table + Live MQTT Payload */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">ตารางการต่อขา ESP32 (ตัวอย่างโครงงานจริง)</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 pr-2 font-medium">อุปกรณ์</th>
                  <th className="py-2 pr-2 font-medium">Pin</th>
                  <th className="py-2 font-medium">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PIN_MAP.map((row) => (
                  <tr key={row.device}>
                    <td className="py-2 pr-2 font-medium text-slate-800">{row.device}</td>
                    <td className="font-mono-num whitespace-nowrap py-2 pr-2 text-sky-700">
                      {row.pin}
                    </td>
                    <td className="py-2 text-slate-500">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-950/8 bg-white p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-sky-600" />
              <h4 className="text-sm font-semibold text-slate-900">ตัวอย่างข้อมูล MQTT JSON (อัปเดตตามค่าจำลอง)</h4>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
            </button>
          </div>
          <pre className="thin-scroll max-h-80 overflow-auto rounded-lg bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-emerald-200">
            {livePayload}
          </pre>
        </div>
      </div>
    </div>
  );
}

import { ActiveTab } from '../types/farm';
import {
  BarChart3,
  Box,
  CalendarClock,
  Cpu,
  LayoutDashboard,
  SlidersHorizontal,
  Sprout,
  X,
} from 'lucide-react';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pumpStatus: 'off' | 'running' | 'dry_protect' | 'emergency_stop';
}

const NAV_ITEMS: { id: ActiveTab; label: string; sub: string; icon: typeof LayoutDashboard }[] = [
  { id: 'garden', label: 'สวนจำลอง 3 มิติ', sub: 'Interactive 3D', icon: Box },
  { id: 'dashboard', label: 'แดชบอร์ดภาพรวม', sub: 'Real-time Data', icon: LayoutDashboard },
  { id: 'controls', label: 'ควบคุมปั๊มและระบบ', sub: 'Auto / Manual', icon: SlidersHorizontal },
  { id: 'zones', label: 'จัดการโซนสวน', sub: 'Zone A–D', icon: Sprout },
  { id: 'schedule', label: 'ตั้งเวลารดน้ำ', sub: 'Schedule', icon: CalendarClock },
  { id: 'reports', label: 'รายงานและสถิติ', sub: 'CSV & Charts', icon: BarChart3 },
  { id: 'iot', label: 'สถาปัตยกรรม IoT', sub: 'ESP32 / MQTT', icon: Cpu },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  pumpStatus,
}: SidebarProps) {
  const statusText =
    pumpStatus === 'emergency_stop'
      ? 'หยุดฉุกเฉิน'
      : pumpStatus === 'dry_protect'
        ? 'ป้องกันน้ำแห้ง'
        : pumpStatus === 'running'
          ? 'ปั๊มกำลังทำงาน'
          : 'พร้อมทำงาน';

  const statusColor =
    pumpStatus === 'emergency_stop'
      ? 'text-red-700'
      : pumpStatus === 'dry_protect'
        ? 'text-amber-700'
        : pumpStatus === 'running'
          ? 'text-emerald-700'
          : 'text-slate-600';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-emerald-950/10 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-emerald-950/8 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-bold tracking-tight text-emerald-950">
                Smart Garden 3D
              </h1>
              <p className="truncate text-[11px] text-slate-500">ระบบรดน้ำต้นไม้อัตโนมัติ</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="ปิดเมนู"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="thin-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-sm ${active ? 'font-semibold' : 'font-medium'}`}>
                    {item.label}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Footer: Simulation Transparency + Author Attribution */}
        <div className="space-y-3 border-t border-emerald-950/8 p-4 text-xs">
          <div className="rounded-lg border border-emerald-900/10 bg-[#f5f9f6] p-2.5">
            <div className="text-[11px] font-medium text-slate-500">โหมดการทำงาน</div>
            <div className="mt-0.5 font-semibold text-emerald-900">โหมดจำลอง (Simulation)</div>
            <div className="mt-1 text-[11px] text-slate-500">
              ฮาร์ดแวร์จริง: <span className="font-medium text-slate-700">ยังไม่เชื่อมต่อ</span>
            </div>
            <div className={`mt-1 text-[11px] font-semibold ${statusColor}`}>
              สถานะ: {statusText}
            </div>
          </div>

          <div className="px-1 pt-0.5 text-[11px] leading-relaxed text-slate-500">
            <div className="font-semibold text-slate-800">ผู้จัดทำโครงงาน</div>
            <div className="text-emerald-900 font-medium">นางสาวอารยา เจริญศิลป์</div>
            <div>ชั้น ม.4/12 · เลขที่ 1</div>
          </div>
        </div>
      </aside>
    </>
  );
}

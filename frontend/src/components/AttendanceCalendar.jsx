import { useMemo, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toDateKey(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AttendanceCalendar({ sessions = [], leaves = [] }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const sessionsByDay = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      const key = toDateKey(s.date);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(s);
    }
    return map;
  }, [sessions]);

  const leaveByDay = useMemo(() => {
    const map = new Map();
    for (const lv of leaves) {
      if (lv.status === "rejected") continue;
      const start = new Date(lv.startDate);
      const end = new Date(lv.endDate);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
      const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      while (cur <= last) {
        const key = toDateKey(cur);
        if (key && !map.has(key)) {
          map.set(key, lv);
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
    return map;
  }, [leaves]);

  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOffset; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, key });
  }

  const selectedSessions = sessionsByDay.get(selectedKey) || [];
  const selectedLeave = leaveByDay.get(selectedKey) || null;

  return (
    <div className="rounded-3xl bg-[#0a1326]/90 border border-blue-500/30 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <CalendarIcon size={19} className="text-blue-400" />
          Attendance Calendar
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 flex items-center justify-center"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm font-medium min-w-[130px] text-center">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 flex items-center justify-center"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Absent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Mixed / Open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Sick Leave
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 py-1"
          >
            {w}
          </div>
        ))}

        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-11 sm:h-12" />;
          }
          const daySessions = sessionsByDay.get(cell.key) || [];
          const dayLeave = leaveByDay.get(cell.key);
          const isSelected = selectedKey === cell.key;

          const presentCount = daySessions.filter(
            (s) => s.myRecord?.attendanceStatus === "present"
          ).length;
          const absentCount = daySessions.filter(
            (s) => s.myRecord?.attendanceStatus === "absent"
          ).length;

          let dotClass = "";
          let cellBg = "bg-[#060d1c] border-slate-800/80";
          if (daySessions.length > 0) {
            if (presentCount === daySessions.length) {
              dotClass = "bg-emerald-400";
              cellBg = "bg-emerald-950/30 border-emerald-500/40";
            } else if (absentCount === daySessions.length || presentCount === 0) {
              dotClass = absentCount > 0 ? "bg-rose-400" : "bg-amber-400";
              cellBg =
                absentCount > 0
                  ? "bg-rose-950/30 border-rose-500/40"
                  : "bg-amber-950/20 border-amber-500/30";
            } else {
              dotClass = "bg-amber-400";
              cellBg = "bg-amber-950/25 border-amber-500/40";
            }
          } else if (dayLeave) {
            dotClass = "bg-sky-400";
            cellBg = "bg-sky-950/25 border-sky-500/40";
          }

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelectedKey(cell.key)}
              className={`h-11 sm:h-12 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${cellBg} ${
                isSelected ? "ring-2 ring-blue-400" : "hover:border-slate-600"
              }`}
            >
              <span className="text-xs font-semibold">{cell.day}</span>
              {dotClass && (
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Day Details */}
      <div className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 space-y-2">
        <p className="text-xs font-semibold text-slate-300">
          {selectedKey
            ? new Date(`${selectedKey}T00:00:00`).toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "short",
                year: "numeric",
              })
            : "Select a date"}
        </p>

        {selectedLeave && (
          <div className="text-xs rounded-lg bg-sky-500/15 border border-sky-500/30 px-3 py-2 text-sky-200">
            Sick Leave ({selectedLeave.status}) — {selectedLeave.reason}
          </div>
        )}

        {selectedSessions.length === 0 ? (
          <p className="text-xs text-slate-500">No classes recorded on this date.</p>
        ) : (
          <div className="space-y-1.5">
            {selectedSessions.map((s) => {
              const st = s.myRecord?.attendanceStatus || "not marked";
              return (
                <div
                  key={s._id}
                  className="flex items-center justify-between text-xs bg-slate-900/70 rounded-lg px-3 py-2"
                >
                  <span>
                    <strong className="text-white">{s.subject}</strong>{" "}
                    <span className="text-slate-400">({s.className})</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      st === "present"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : st === "absent"
                          ? "bg-red-500/15 text-red-300"
                          : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {st}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

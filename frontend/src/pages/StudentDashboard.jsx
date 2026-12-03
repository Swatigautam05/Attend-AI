import { useCallback, useEffect, useState } from "react";
import { CalendarDays, LogOut } from "lucide-react";
import FaceRegistration from "../components/FaceRegistration";
import api from "../services/api";
import { getStoredUser } from "../utils/auth";

export default function StudentDashboard() {
  const user = getStoredUser();
  const [sessions, setSessions] = useState([]);

  const logout = () => {
    localStorage.removeItem("attendai_token");
    localStorage.removeItem("attendai_user");
    window.location.href = "/";
  };

  const fetchMyAttendance = useCallback(async () => {
    try {
      const { data } = await api.get("/attendance/sessions");
      setSessions(data.sessions || []);
    } catch {
      // ignore initial error
    }
  }, []);

  useEffect(() => {
    fetchMyAttendance();
  }, [fetchMyAttendance]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-bold">Welcome, {user?.name}!</h1>
            <p className="text-slate-400 mt-1">
              Student Dashboard{" "}
              {user?.rollNumber ? `• Roll No: ${user.rollNumber}` : ""}
            </p>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium transition"
          >
            <LogOut size={16} />
            Logout
          </button>
        </header>

        <FaceRegistration />

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <CalendarDays className="text-blue-400" size={20} />
            My Attendance History & Open Classes
          </h2>

          {sessions.length === 0 ? (
            <p className="text-sm text-slate-400">
              No attendance sessions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {sessions.map((s) => {
                const status = s.myRecord?.attendanceStatus || "not marked";
                return (
                  <div
                    key={s._id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <p className="font-medium">
                        {s.subject}{" "}
                        <span className="text-xs text-slate-400">
                          ({s.className})
                        </span>
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(s.date).toLocaleString()} • Session{" "}
                        {s.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {s.myRecord?.method && (
                        <span className="text-xs text-slate-400">
                          {s.myRecord.method}
                        </span>
                      )}
                      <span
                        className={`text-xs px-3 py-1 rounded-full font-medium ${
                          status === "present"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : status === "absent"
                            ? "bg-red-500/15 text-red-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

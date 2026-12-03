import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  LayoutDashboard,
  Stethoscope,
  User,
} from "lucide-react";
import AttendanceCalendar from "../components/AttendanceCalendar";
import ErpProfileView from "../components/ErpProfileView";
import FaceRegistration from "../components/FaceRegistration";
import NotesSection from "../components/NotesSection";
import PortalShell from "../components/PortalShell";
import ProfileAvatar from "../components/ProfileAvatar";
import SickLeaveSection from "../components/SickLeaveSection";
import api from "../services/api";
import { getStoredUser } from "../utils/auth";

const EXAM_CRITERIA_PERCENT = 75;

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function groupMarksBySubject(marks) {
  const map = new Map();
  for (const m of marks) {
    const key = `${m.subjectCode}__${m.subjectName}`;
    if (!map.has(key)) {
      map.set(key, {
        subjectName: m.subjectName,
        subjectCode: m.subjectCode,
        exams: [],
      });
    }
    map.get(key).exams.push(m);
  }
  return Array.from(map.values());
}

export default function StudentDashboard() {
  const [user, setUser] = useState(() => getStoredUser());
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sessions, setSessions] = useState([]);
  const [notes, setNotes] = useState([]);
  const [marks, setMarks] = useState([]);
  const [leaves, setLeaves] = useState([]);

  const logout = () => {
    localStorage.removeItem("attendai_token");
    localStorage.removeItem("attendai_user");
    window.location.href = "/";
  };

  const fetchDashboardData = useCallback(async () => {
    const [sessionsRes, notesRes, marksRes, leavesRes] = await Promise.allSettled([
      api.get("/attendance/sessions"),
      api.get("/notes"),
      api.get("/marks"),
      api.get("/leaves"),
    ]);
    if (sessionsRes.status === "fulfilled") {
      setSessions(sessionsRes.value.data.sessions || []);
    }
    if (notesRes.status === "fulfilled") {
      setNotes(notesRes.value.data.notes || []);
    }
    if (marksRes.status === "fulfilled") {
      setMarks(marksRes.value.data.marks || []);
    }
    if (leavesRes.status === "fulfilled") {
      setLeaves(leavesRes.value.data.leaves || []);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const totalSessions = sessions.length;
  const presentSessions = sessions.filter(
    (s) => s.myRecord?.attendanceStatus === "present"
  ).length;
  const attendancePercentage =
    totalSessions > 0 ? Math.round((presentSessions / totalSessions) * 100) : 0;

  const isDanger = attendancePercentage < EXAM_CRITERIA_PERCENT;
  const shortageFor75 =
    isDanger && totalSessions > 0
      ? Math.max(0, Math.ceil(0.75 * totalSessions) - presentSessions)
      : 0;
  const classesNeededFor75 =
    isDanger && totalSessions > 0
      ? Math.max(0, 3 * totalSessions - 4 * presentSessions)
      : 0;

  const firstName = String(user?.name || "Student").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const groupedSubjects = groupMarksBySubject(marks);

  const notifications = [];
  if (isDanger) {
    notifications.push({
      type: "danger",
      text: `Attendance is ${attendancePercentage}% — below the 75% exam eligibility criteria.`,
    });
  }
  if (notes.length > 0) {
    notifications.push({
      type: "info",
      text: `${notes.length} class note(s) available in Class Notes.`,
    });
  }

  const navGroups = [
    {
      label: "Dashboard",
      items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
    },
    {
      label: "Personal",
      items: [{ id: "profile", label: "My Profile", icon: User }],
    },
    {
      label: "Academics",
      items: [
        { id: "classes", label: "My Classes & Calendar", icon: CalendarDays },
        { id: "notes", label: "Class Notes", icon: BookOpen },
        { id: "leave", label: "Sick Leave (> 3 Days)", icon: Stethoscope },
      ],
    },
  ];

  return (
    <PortalShell
      user={user}
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={logout}
      notifications={notifications}
    >
      {activeTab === "dashboard" && (
        <div className="space-y-5">
          {/* Greeting */}
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {todayLabel}
              {user?.semester ? ` · ${user.semester}` : ""}
              {user?.department ? `, ${user.department}` : ""}
            </p>
          </div>

          {/* Identity Pill Card */}
          <div className="rounded-2xl bg-[#0a1326]/90 border border-slate-800 px-4 py-3.5 flex items-center gap-4">
            <ProfileAvatar user={user} onUserUpdated={setUser} />
            <div className="min-w-0">
              <p className="font-semibold text-base truncate">{user?.name}</p>
              <p className="text-xs text-slate-400 truncate">
                {user?.rollNumber ? `Roll ${user.rollNumber}` : "Roll N/A"}
                {user?.department ? ` · ${user.department}` : ""}
              </p>
            </div>
          </div>

          {/* Caught Up / Status Banner */}
          <div className="rounded-2xl bg-emerald-950/25 border border-emerald-500/30 px-4 py-4 flex items-center gap-3.5">
            <CheckCircle2 size={24} className="text-emerald-400 shrink-0" />
            <div>
              <p className="font-semibold text-sm text-white">
                You&apos;re all caught up
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                New notes ({notes.length}) and attendance updates from your
                classes will show up here.
              </p>
            </div>
          </div>

          {/* This Semester Card */}
          <section className="rounded-3xl bg-[#0a1326]/90 border border-blue-500/35 p-5 sm:p-6 space-y-4">
            <h2 className="text-xl font-bold">This semester</h2>

            {/* ATTENDANCE Sub-Card */}
            <div
              className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                isDanger
                  ? "bg-[#060d1c] border-red-500/50"
                  : "bg-[#060d1c] border-slate-800"
              }`}
            >
              <p className="text-[11px] font-semibold tracking-widest uppercase text-slate-400">
                Attendance
              </p>

              <div className="flex items-baseline gap-3">
                <span
                  className={`text-4xl font-bold ${
                    isDanger ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {attendancePercentage}%
                </span>
                <span className="text-sm text-slate-400">
                  {presentSessions} of {totalSessions} periods
                </span>
              </div>

              {/* Progress Bar with 75% Marker */}
              <div className="relative h-2.5 w-full rounded-full bg-slate-800 overflow-visible">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isDanger ? "bg-rose-400" : "bg-emerald-400"
                  }`}
                  style={{ width: `${Math.min(100, attendancePercentage)}%` }}
                />
                <div
                  title="75% Exam Criteria"
                  className="absolute -top-1 -bottom-1 w-0.5 bg-white/80"
                  style={{ left: "75%" }}
                />
              </div>

              <div className="space-y-1 pt-0.5">
                {isDanger ? (
                  <div className="text-xs text-rose-400 font-medium space-y-0.5">
                    <p className="flex items-center gap-1.5">
                      <AlertTriangle size={13} className="shrink-0" />
                      Danger: Below 75% exam criteria.
                    </p>
                    {totalSessions > 0 && (
                      <p className="text-rose-300/90">
                        Short by <strong>{shortageFor75}</strong> class(es) for
                        75% — attend the next{" "}
                        <strong>{classesNeededFor75}</strong> consecutive
                        class(es) to recover.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-400 font-medium">
                    Safe: Meeting the 75% exam eligibility criteria.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab("classes")}
                  className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-2"
                >
                  See them in My Classes
                </button>
              </div>
            </div>

            {/* CA AND PCA MARKS Sub-Card */}
            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 sm:p-5 space-y-4">
              <p className="text-[11px] font-semibold tracking-widest uppercase text-slate-400">
                CA and PCA Marks
              </p>

              {groupedSubjects.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No subject marks published yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80 space-y-3">
                  {groupedSubjects.map((subj) => (
                    <div
                      key={`${subj.subjectCode}-${subj.subjectName}`}
                      className="pt-3 first:pt-0 space-y-2"
                    >
                      <div>
                        <p className="font-semibold text-sm text-white">
                          {subj.subjectName}
                        </p>
                        <p className="text-xs text-slate-400">
                          {subj.subjectCode}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {subj.exams.map((ex) => (
                          <span
                            key={ex._id}
                            className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                          >
                            <span className="text-slate-400">{ex.examType}</span>
                            <span className="font-bold text-white">
                              {ex.marksObtained}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              /{ex.maxMarks}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === "profile" && (
        <ErpProfileView
          user={user}
          onUserUpdated={setUser}
          attendancePercentage={attendancePercentage}
        />
      )}

      {activeTab === "classes" && (
        <div className="space-y-6">
          {isDanger && totalSessions > 0 && (
            <div className="rounded-2xl bg-red-950/35 border border-red-500/50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AlertTriangle size={20} className="text-red-400 shrink-0" />
                <div className="text-xs sm:text-sm">
                  <p className="font-semibold text-red-300">
                    Short by {shortageFor75} class(es) for 75% Exam Criteria (
                    {attendancePercentage}%)
                  </p>
                  <p className="text-red-200/80">
                    Attend the next {classesNeededFor75} consecutive class(es)
                    to reach 75%.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("leave")}
                className="text-xs bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg font-medium"
              >
                Apply Sick Leave (&gt;3d)
              </button>
            </div>
          )}

          <AttendanceCalendar sessions={sessions} leaves={leaves} />

          <FaceRegistration />

          <div className="rounded-3xl bg-[#0a1326]/90 border border-blue-500/30 p-6 space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <CalendarDays className="text-blue-400" size={20} />
              My Attendance History &amp; Open Classes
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
      )}

      {activeTab === "notes" && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">Class Notes</h1>
          <NotesSection role="student" notes={notes} />
        </div>
      )}

      {activeTab === "leave" && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">Sick Leave Application</h1>
          <SickLeaveSection
            role="student"
            leaves={leaves}
            onLeaveCreated={(created) => setLeaves((prev) => [created, ...prev])}
          />
        </div>
      )}
    </PortalShell>
  );
}

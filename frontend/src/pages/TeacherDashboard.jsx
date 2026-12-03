import { useCallback, useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  BellRing,
  BookOpen,
  Camera,
  Check,
  Images,
  LayoutDashboard,
  Lock,
  Plus,
  Stethoscope,
  User,
  X,
} from "lucide-react";
import ErpProfileView from "../components/ErpProfileView";
import FaceScanner from "../components/FaceScanner";
import MarksManager from "../components/MarksManager";
import MultiPhotoAttendance from "../components/MultiPhotoAttendance";
import NotesSection from "../components/NotesSection";
import PortalShell from "../components/PortalShell";
import ProfileAvatar from "../components/ProfileAvatar";
import SickLeaveSection from "../components/SickLeaveSection";
import api from "../services/api";
import { getStoredUser } from "../utils/auth";

export default function TeacherDashboard() {
  const [user, setUser] = useState(() => getStoredUser());
  const [activeTab, setActiveTab] = useState("dashboard");

  const [sessions, setSessions] = useState([]);
  const [notes, setNotes] = useState([]);
  const [marks, setMarks] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [students, setStudents] = useState([]);
  const [subject, setSubject] = useState("");
  const [className, setClassName] = useState("");
  const [department, setDepartment] = useState("");
  const [semester, setSemester] = useState("");
  const [captureMode, setCaptureMode] = useState("multi-photo");
  const [analyzingBatch, setAnalyzingBatch] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchAnalysisResult, setBatchAnalysisResult] = useState(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [error, setError] = useState("");

  const logout = () => {
    localStorage.removeItem("attendai_token");
    localStorage.removeItem("attendai_user");
    window.location.href = "/";
  };

  const fetchSessions = useCallback(async () => {
    try {
      const { data } = await api.get("/attendance/sessions");
      const list = data.sessions || [];
      setSessions(list);
      if (!selectedSessionId && list.length > 0) {
        const openFirst = list.find((s) => s.status === "open") || list[0];
        setSelectedSessionId(openFirst._id);
      }
    } catch {
      setError("Unable to load attendance sessions");
    }
  }, [selectedSessionId]);

  const fetchSessionDetail = useCallback(async (sessionId) => {
    if (!sessionId) return;
    try {
      const { data } = await api.get(`/attendance/sessions/${sessionId}`);
      setSessionDetail(data.session);
      setStudents(data.students || []);
    } catch {
      setError("Unable to load session details");
    }
  }, []);

  const fetchExtras = useCallback(async () => {
    const [notesRes, marksRes, leavesRes] = await Promise.allSettled([
      api.get("/notes"),
      api.get("/marks"),
      api.get("/leaves"),
    ]);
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
    fetchSessions();
    fetchExtras();
  }, [fetchSessions, fetchExtras]);

  useEffect(() => {
    if (selectedSessionId) {
      fetchSessionDetail(selectedSessionId);
    }
  }, [selectedSessionId, fetchSessionDetail]);

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/attendance/sessions", {
        subject,
        className,
        department: department.trim() || undefined,
        semester: semester.trim() || undefined,
      });
      setSubject("");
      setClassName("");
      setDepartment("");
      setSemester("");
      setBatchAnalysisResult(null);
      await fetchSessions();
      setSelectedSessionId(data.session._id);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create session");
    }
  };

  const handleAnalyzePhotos = async (stagedPhotos) => {
    if (!selectedSessionId) return;
    setError("");
    setSaveMessage("");
    setAnalyzingBatch(true);
    try {
      const { data } = await api.post(
        `/attendance/sessions/${selectedSessionId}/recognize-batch`,
        {
          photos: stagedPhotos.map((p) => p.dataUrl),
        }
      );
      setBatchAnalysisResult(data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to analyze classroom photographs"
      );
    } finally {
      setAnalyzingBatch(false);
    }
  };

  const handleConfirmBatchAttendance = async (decisions) => {
    if (!selectedSessionId) return false;
    setError("");
    setSaveMessage("");
    setSavingBatch(true);
    try {
      const { data } = await api.post(
        `/attendance/sessions/${selectedSessionId}/confirm-attendance`,
        { decisions }
      );
      setSaveMessage(
        `Saved ${data.savedCount} new and updated ${data.updatedCount} attendance record(s). Total present: ${data.totalPresentCount}.`
      );
      setBatchAnalysisResult(null);
      await fetchSessionDetail(selectedSessionId);
      await fetchSessions();
      return true;
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to save confirmed attendance"
      );
      return false;
    } finally {
      setSavingBatch(false);
    }
  };

  const handleCloseSession = async (sessionId) => {
    try {
      await api.patch(`/attendance/sessions/${sessionId}/close`);
      await fetchSessions();
      await fetchSessionDetail(sessionId);
    } catch {
      setError("Failed to close session");
    }
  };

  const handleManualCorrection = async (studentId, attendanceStatus) => {
    if (!selectedSessionId) return;
    try {
      await api.patch(
        `/attendance/sessions/${selectedSessionId}/records/${studentId}`,
        { attendanceStatus }
      );
      await fetchSessionDetail(selectedSessionId);
      await fetchSessions();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update attendance");
    }
  };

  const activeSession = sessionDetail;
  const recordByStudent = new Map(
    (activeSession?.records || []).map((r) => [
      r.student?._id || r.student,
      r,
    ])
  );
  const presentCount = (activeSession?.records || []).filter(
    (r) => r.attendanceStatus === "present"
  ).length;
  const openSessionsCount = sessions.filter((s) => s.status === "open").length;
  const enrolledCount = students.filter((s) => s.isFaceRegistered).length;
  const sessionRate =
    students.length > 0 ? Math.round((presentCount / students.length) * 100) : 0;

  const navGroups = [
    {
      label: "Dashboard",
      items: [
        { id: "dashboard", label: "Attendance & Scanner", icon: LayoutDashboard },
      ],
    },
    {
      label: "Personal",
      items: [{ id: "profile", label: "My Profile", icon: User }],
    },
    {
      label: "Academics",
      items: [
        { id: "marks", label: "Enter Subject Marks", icon: Award },
        { id: "notes", label: "Upload Notes", icon: BookOpen },
        { id: "leaves", label: "Sick Leave Requests", icon: Stethoscope },
      ],
    },
  ];

  const pendingLeaves = leaves.filter((l) => l.status === "pending");

  const notifications = [
    ...pendingLeaves.map((l) => ({
      type: "danger",
      text: `Sick Leave (${l.daysCount} days) from ${l.student?.name || "Student"} — click to review.`,
      onClick: () => setActiveTab("leaves"),
    })),
    {
      type: "info",
      text: `${openSessionsCount} open attendance session(s) active.`,
      onClick: () => setActiveTab("dashboard"),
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
        <div className="space-y-6">
          {/* Teacher Header Identity */}
          <div className="rounded-2xl bg-[#0a1326]/90 border border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ProfileAvatar user={user} onUserUpdated={setUser} />
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold">
                  Welcome, {user?.name}!
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  Teacher Dashboard — AI Face Attendance &amp; Session Management
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-center">
                <p className="font-bold text-base text-white">
                  {sessions.length}
                </p>
                <p className="text-slate-400">Sessions</p>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-center">
                <p className="font-bold text-base text-emerald-400">
                  {openSessionsCount}
                </p>
                <p className="text-slate-400">Open</p>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-center">
                <p className="font-bold text-base text-blue-400">
                  {enrolledCount}/{students.length}
                </p>
                <p className="text-slate-400">Enrolled</p>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-center">
                <p className="font-bold text-base text-amber-300">
                  {sessionRate}%
                </p>
                <p className="text-slate-400">Rate</p>
              </div>
            </div>
          </div>

          {pendingLeaves.length > 0 && (
            <div className="rounded-2xl bg-amber-950/35 border border-amber-500/40 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm text-amber-200">
                <BellRing size={18} className="text-amber-400 shrink-0" />
                <span>
                  <strong>{pendingLeaves.length}</strong> pending sick leave
                  request(s) (&gt; 3 days) awaiting your review.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("leaves")}
                className="text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-3.5 py-1.5 rounded-lg transition"
              >
                Review Requests
              </button>
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl p-3">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateSession}
              className="bg-[#0a1326]/90 border border-blue-500/30 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Plus size={18} className="text-blue-400" />
                Start New Class Session
              </h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Computer Vision"
                  className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Class / Section
                </label>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. BTech CSE-A"
                  className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. CSE"
                    className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Semester
                  </label>
                  <input
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 py-2.5 rounded-xl text-sm font-semibold transition"
              >
                Create &amp; Open Session
              </button>
            </form>

            <div className="lg:col-span-2 bg-[#0a1326]/90 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <BarChart3 size={18} className="text-blue-400" />
                Your Class Sessions
              </h2>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No sessions yet. Create one to start scanning attendance.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
                  {sessions.map((s) => (
                    <div
                      key={s._id}
                      onClick={() => setSelectedSessionId(s._id)}
                      className={`cursor-pointer rounded-xl border p-4 transition ${
                        selectedSessionId === s._id
                          ? "border-blue-500 bg-blue-500/10"
                          : "border-slate-800 bg-slate-950 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">
                          {s.subject}
                        </span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            s.status === "open"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-700 text-slate-300"
                          }`}
                        >
                          {s.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {s.className} • {new Date(s.date).toLocaleDateString()}
                      </p>
                      {s.status === "open" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseSession(s._id);
                          }}
                          className="mt-3 inline-flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200"
                        >
                          <Lock size={12} />
                          Close Session
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCaptureMode("multi-photo")}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition ${
                captureMode === "multi-photo"
                  ? "bg-blue-600/20 border-blue-500 text-blue-300"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              <Images size={16} />
              Multi-Photo Classroom
            </button>
            <button
              type="button"
              onClick={() => setCaptureMode("live-scanner")}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition ${
                captureMode === "live-scanner"
                  ? "bg-blue-600/20 border-blue-500 text-blue-300"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              <Camera size={16} />
              Live Video Scanner
            </button>
          </div>

          {captureMode === "multi-photo" ? (
            <MultiPhotoAttendance
              sessions={sessions}
              selectedSession={activeSession}
              onSelectSession={(id) => {
                setSelectedSessionId(id);
                setBatchAnalysisResult(null);
                setSaveMessage("");
              }}
              onAnalyzePhotos={handleAnalyzePhotos}
              onConfirmAttendance={handleConfirmBatchAttendance}
              analyzing={analyzingBatch}
              savingAttendance={savingBatch}
              batchResult={batchAnalysisResult}
              saveConfirmationMessage={saveMessage}
            />
          ) : (
            <FaceScanner
              session={activeSession}
              initialPresentCount={presentCount}
              onAttendanceMarked={() => fetchSessionDetail(selectedSessionId)}
            />
          )}

          {activeSession && (
            <div className="bg-[#0a1326]/90 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    Attendance Roster &amp; Manual Correction
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeSession.subject} ({activeSession.className}) —{" "}
                    {presentCount}/{students.length} Present ({sessionRate}%)
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-4">Student</th>
                      <th className="py-2.5 pr-4">Roll No</th>
                      <th className="py-2.5 pr-4">Face Profile</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5">Manual Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {students.map((stu) => {
                      const rec = recordByStudent.get(stu._id);
                      const status = rec?.attendanceStatus || "not-detected";
                      return (
                        <tr key={stu._id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium">{stu.name}</div>
                            <div className="text-xs text-slate-400">
                              {stu.email}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-slate-300">
                            {stu.rollNumber || "—"}
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            {stu.isFaceRegistered ? (
                              <span className="text-emerald-400">Enrolled</span>
                            ) : (
                              <span className="text-slate-500">
                                Not enrolled
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                                status === "present"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : status === "absent"
                                    ? "bg-red-500/15 text-red-300"
                                    : "bg-slate-800 text-slate-300"
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-400">
                            {rec?.method || "—"}
                            {rec?.confidence
                              ? ` (${Math.round(rec.confidence * 100)}%)`
                              : ""}
                          </td>
                          <td className="py-3 flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleManualCorrection(stu._id, "present")
                              }
                              className="inline-flex items-center gap-1 text-xs bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 px-2.5 py-1 rounded-lg"
                            >
                              <Check size={13} />
                              Present
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleManualCorrection(stu._id, "absent")
                              }
                              className="inline-flex items-center gap-1 text-xs bg-red-600/20 hover:bg-red-600/40 text-red-300 px-2.5 py-1 rounded-lg"
                            >
                              <X size={13} />
                              Absent
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "marks" && (
        <MarksManager
          marks={marks}
          students={students}
          onMarkCreated={(created) => setMarks((prev) => [created, ...prev])}
          onMarkDeleted={(deletedId) =>
            setMarks((prev) => prev.filter((m) => m._id !== deletedId))
          }
        />
      )}

      {activeTab === "notes" && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">Upload &amp; Manage Notes</h1>
          <NotesSection
            role="teacher"
            notes={notes}
            onNoteCreated={(created) => setNotes((prev) => [created, ...prev])}
            onNoteDeleted={(deletedId) =>
              setNotes((prev) => prev.filter((n) => n._id !== deletedId))
            }
          />
        </div>
      )}

      {activeTab === "profile" && (
        <ErpProfileView user={user} onUserUpdated={setUser} />
      )}

      {activeTab === "leaves" && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">Sick Leave Requests</h1>
          <SickLeaveSection
            role="teacher"
            leaves={leaves}
            onLeaveUpdated={(updated) =>
              setLeaves((prev) =>
                prev.map((l) => (l._id === updated._id ? updated : l))
              )
            }
          />
        </div>
      )}
    </PortalShell>
  );
}

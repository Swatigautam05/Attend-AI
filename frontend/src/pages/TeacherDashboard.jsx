import { useCallback, useEffect, useState } from "react";
import { Camera, Check, Images, Lock, LogOut, Plus, X } from "lucide-react";
import FaceScanner from "../components/FaceScanner";
import MultiPhotoAttendance from "../components/MultiPhotoAttendance";
import api from "../services/api";
import { getStoredUser } from "../utils/auth";

export default function TeacherDashboard() {
  const user = getStoredUser();

  const [sessions, setSessions] = useState([]);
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

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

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

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-bold">Welcome, {user?.name}!</h1>
            <p className="text-slate-400 mt-1">
              Teacher Dashboard — AI Face Attendance & Session Management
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

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl p-3">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateSession}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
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
                className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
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
                className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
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
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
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
                  placeholder="e.g. 6"
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              Create & Open Session
            </button>
          </form>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold">Your Class Sessions</h2>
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
                      <span className="font-semibold text-sm">{s.subject}</span>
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
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  Attendance Roster & Manual Correction
                </h2>
                <p className="text-xs text-slate-400">
                  {activeSession.subject} ({activeSession.className}) —{" "}
                  {presentCount} Present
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
                            <span className="text-slate-500">Not enrolled</span>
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
    </div>
  );
}

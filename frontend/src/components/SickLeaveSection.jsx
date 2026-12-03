import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  FileText,
  Paperclip,
  Send,
  Stethoscope,
  X,
} from "lucide-react";
import api from "../services/api";

export default function SickLeaveSection({
  role,
  leaves = [],
  onLeaveCreated,
  onLeaveUpdated,
}) {
  const isTeacher = role === "teacher";
  const fileRef = useRef(null);

  const [teachers, setTeachers] = useState([]);
  const [teacherId, setTeacherId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [remarkById, setRemarkById] = useState({});

  useEffect(() => {
    if (!isTeacher) {
      api
        .get("/leaves/teachers")
        .then(({ data }) => setTeachers(data.teachers || []))
        .catch(() => {});
    }
  }, [isTeacher]);

  let daysCount = 0;
  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e >= s) {
      daysCount = Math.floor((e - s) / (1000 * 60 * 60 * 24)) + 1;
    }
  }

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Medical document must be under 5 MB.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        attachmentName: file.name,
        attachmentData: reader.result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (daysCount <= 3) {
      setError(
        "Sick leave application is required only for more than 3 days (4 or more days)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post("/leaves", {
        startDate,
        endDate,
        reason,
        teacherId: teacherId || undefined,
        attachmentName: attachment?.attachmentName || null,
        attachmentData: attachment?.attachmentData || null,
      });
      setStartDate("");
      setEndDate("");
      setReason("");
      setTeacherId("");
      setAttachment(null);
      setSuccess(data.message || "Sick leave submitted!");
      onLeaveCreated?.(data.leave);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit sick leave");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (leaveId, status) => {
    setError("");
    try {
      const { data } = await api.patch(`/leaves/${leaveId}`, {
        status,
        teacherRemark: remarkById[leaveId] || "",
      });
      onLeaveUpdated?.(data.leave);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update leave request");
    }
  };

  return (
    <div className="space-y-6">
      {!isTeacher && (
        <form
          onSubmit={handleApplyLeave}
          className="rounded-3xl bg-[#0a1326]/90 border border-blue-500/35 p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Stethoscope size={19} className="text-blue-400" />
              Apply for Sick Leave (&gt; 3 Days)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              For medical leave exceeding 3 days (4+ days). Your teacher will be
              notified on the portal and by email.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                From Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                To Date
              </label>
              <input
                type="date"
                required
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Notify Teacher
              </label>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
              >
                <option value="">All Teachers</option>
                {teachers.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.department || t.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {daysCount > 0 && (
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${
                daysCount > 3
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : "bg-red-500/15 border-red-500/40 text-red-300"
              }`}
            >
              <Clock size={13} />
              {daysCount} day(s) selected —{" "}
              {daysCount > 3
                ? "Eligible for sick leave application"
                : "Must be more than 3 days (4+ days)"}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Medical Reason / Details
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe your medical condition and recovery period..."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            onChange={handleFilePick}
            className="hidden"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-lg text-slate-200"
            >
              <Paperclip size={13} />
              {attachment
                ? attachment.attachmentName
                : "Attach Medical Certificate (optional)"}
            </button>
            {attachment && (
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-xs text-slate-400 hover:text-red-400"
              >
                Remove
              </button>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
              {error}
            </p>
          )}
          {success && (
            <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (daysCount > 0 && daysCount <= 3)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
          >
            <Send size={15} />
            {submitting ? "Submitting..." : "Submit Sick Leave"}
          </button>
        </form>
      )}

      {/* Leave Requests List */}
      <div className="rounded-3xl bg-[#0a1326]/90 border border-slate-800 p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-semibold">
          {isTeacher ? "Student Sick Leave Requests" : "My Sick Leave Applications"}
        </h3>

        {isTeacher && error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
            {error}
          </p>
        )}

        {leaves.length === 0 ? (
          <p className="text-sm text-slate-400">No sick leave requests yet.</p>
        ) : (
          <div className="space-y-3">
            {leaves.map((lv) => (
              <div
                key={lv._id}
                className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    {isTeacher && (
                      <p className="font-semibold text-sm text-white">
                        {lv.student?.name}{" "}
                        <span className="text-xs text-slate-400 font-normal">
                          ({lv.student?.rollNumber || lv.student?.email})
                        </span>
                      </p>
                    )}
                    <p className="text-xs text-blue-300 font-medium">
                      {new Date(lv.startDate).toLocaleDateString()} →{" "}
                      {new Date(lv.endDate).toLocaleDateString()} ({lv.daysCount}{" "}
                      days)
                    </p>
                  </div>

                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold uppercase ${
                      lv.status === "approved"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : lv.status === "rejected"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {lv.status}
                  </span>
                </div>

                <p className="text-xs text-slate-300">{lv.reason}</p>

                {lv.attachmentData && (
                  <a
                    href={lv.attachmentData}
                    download={lv.attachmentName || "medical-certificate"}
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg"
                  >
                    <FileText size={12} />
                    {lv.attachmentName || "Download Medical Certificate"}
                  </a>
                )}

                {lv.teacherRemark && (
                  <p className="text-xs text-slate-400">
                    Teacher remark: <span className="text-slate-200">{lv.teacherRemark}</span>
                  </p>
                )}

                {isTeacher && lv.status === "pending" && (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={remarkById[lv._id] || ""}
                      onChange={(e) =>
                        setRemarkById((prev) => ({
                          ...prev,
                          [lv._id]: e.target.value,
                        }))
                      }
                      placeholder="Optional remark..."
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleReview(lv._id, "approved")}
                      className="inline-flex items-center gap-1 text-xs bg-emerald-600/25 hover:bg-emerald-600/45 text-emerald-300 px-3 py-1.5 rounded-lg font-medium"
                    >
                      <Check size={13} /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(lv._id, "rejected")}
                      className="inline-flex items-center gap-1 text-xs bg-red-600/25 hover:bg-red-600/45 text-red-300 px-3 py-1.5 rounded-lg font-medium"
                    >
                      <X size={13} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

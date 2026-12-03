import { useState } from "react";
import { Award, Plus, Trash2 } from "lucide-react";
import api from "../services/api";

export default function MarksManager({
  marks = [],
  students = [],
  onMarkCreated,
  onMarkDeleted,
}) {
  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [examType, setExamType] = useState("CA1");
  const [marksObtained, setMarksObtained] = useState("");
  const [maxMarks, setMaxMarks] = useState("25");
  const [semester, setSemester] = useState("5th Semester");
  const [studentId, setStudentId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const { data } = await api.post("/marks", {
        subjectName,
        subjectCode,
        examType,
        marksObtained: Number(marksObtained),
        maxMarks: Number(maxMarks),
        semester,
        studentId: studentId || null,
      });
      setSubjectName("");
      setSubjectCode("");
      setMarksObtained("");
      setSuccess("Subject marks saved!");
      setTimeout(() => setSuccess(""), 2500);
      onMarkCreated?.(data.mark);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save marks");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/marks/${id}`);
      onMarkDeleted?.(id);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete mark entry");
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#0a1326] border border-blue-500/30 p-6 space-y-4"
      >
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Award size={19} className="text-blue-400" />
          Enter Subject Marks (CA / PCA)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Subject Name
            </label>
            <input
              type="text"
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g. Artificial Intelligence"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Subject Code
            </label>
            <input
              type="text"
              required
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="e.g. PECIT501B"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Exam Type
            </label>
            <select
              value={examType}
              onChange={(e) => setExamType(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            >
              <option value="CA1">CA1</option>
              <option value="CA2">CA2</option>
              <option value="CA3">CA3</option>
              <option value="CA4">CA4</option>
              <option value="PCA1">PCA1</option>
              <option value="PCA2">PCA2</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Marks Obtained
            </label>
            <input
              type="number"
              required
              min="0"
              value={marksObtained}
              onChange={(e) => setMarksObtained(e.target.value)}
              placeholder="e.g. 19"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Max Marks
            </label>
            <input
              type="number"
              required
              min="1"
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Student (optional — blank for all)
            </label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
            >
              <option value="">All Students (Class Sample)</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.rollNumber || "N/A"})
                </option>
              ))}
            </select>
          </div>
        </div>

        <input
          type="text"
          value={semester}
          onChange={(e) => setSemester(e.target.value)}
          placeholder="Semester (e.g. 5th Semester)"
          className="w-full sm:w-64 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm outline-none focus:border-blue-500"
        />

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
            {error}
          </p>
        )}
        {success && <p className="text-xs text-emerald-400">{success}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
        >
          <Plus size={16} />
          {saving ? "Saving..." : "Save Subject Marks"}
        </button>
      </form>

      <div className="rounded-2xl bg-[#0a1326] border border-slate-800 p-6 space-y-4">
        <h3 className="text-base font-semibold">Published Subject Marks</h3>
        {marks.length === 0 ? (
          <p className="text-sm text-slate-400">No marks entered yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {marks.map((m) => (
              <div
                key={m._id}
                className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-sm">{m.subjectName}</p>
                  <p className="text-xs text-slate-400">
                    {m.subjectCode} • {m.semester}
                  </p>
                  {m.student && (
                    <p className="text-[11px] text-blue-400 mt-0.5">
                      Student: {m.student.name}
                    </p>
                  )}
                  <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs">
                    <span className="text-slate-400">{m.examType}</span>
                    <span className="font-bold text-white">
                      {m.marksObtained}/{m.maxMarks}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(m._id)}
                  title="Delete mark"
                  className="text-slate-500 hover:text-red-400 p-1"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

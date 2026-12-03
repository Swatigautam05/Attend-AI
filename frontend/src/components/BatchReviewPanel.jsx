import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HelpCircle,
  Save,
  UserCheck,
  UserMinus,
  UserX,
  X,
} from "lucide-react";

function FaceCropThumbnail({ photoDataUrl, box }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!photoDataUrl || !box || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const padX = Math.round(box.width * 0.2);
      const padY = Math.round(box.height * 0.2);
      const sx = Math.max(0, box.x - padX);
      const sy = Math.max(0, box.y - padY);
      const sw = Math.min(img.width - sx, box.width + padX * 2);
      const sh = Math.min(img.height - sy, box.height + padY * 2);
      if (sw <= 0 || sh <= 0) return;

      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, sx, sy, sw, sh, 0, 0, 64, 64);
    };
    img.src = photoDataUrl;
  }, [photoDataUrl, box]);

  return (
    <canvas
      ref={canvasRef}
      width={64}
      height={64}
      className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-700 shrink-0 object-cover"
    />
  );
}

function StatusActionButtons({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onChange("present")}
        className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
          value === "present"
            ? "bg-emerald-600 border-emerald-500 text-white"
            : "bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-500/60"
        }`}
      >
        <Check size={12} />
        Present
      </button>
      <button
        type="button"
        onClick={() => onChange("absent")}
        className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
          value === "absent"
            ? "bg-red-600 border-red-500 text-white"
            : "bg-slate-900 border-slate-700 text-slate-300 hover:border-red-500/60"
        }`}
      >
        <X size={12} />
        Absent
      </button>
      <button
        type="button"
        onClick={() => onChange("unmarked")}
        className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
          value === "unmarked"
            ? "bg-slate-700 border-slate-500 text-white"
            : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
        }`}
      >
        Skip
      </button>
    </div>
  );
}

export default function BatchReviewPanel({
  batchResult,
  stagedPhotos = [],
  onConfirmSave,
  saving = false,
}) {
  const merged = batchResult?.merged;

  const alreadyRecordedMap = useMemo(() => {
    return new Map(
      (batchResult?.alreadyRecorded || []).map((r) => [r.studentId, r])
    );
  }, [batchResult]);

  const [decisions, setDecisions] = useState({});
  const [confirmedChecked, setConfirmedChecked] = useState(false);

  useEffect(() => {
    if (!merged) return;
    const initial = {};

    (merged.recognized || []).forEach((stu) => {
      const existing = alreadyRecordedMap.get(stu.studentId);
      initial[stu.studentId] = {
        attendanceStatus: existing ? existing.attendanceStatus : "present",
        method: existing ? existing.method : "face-recognition",
        confidence: stu.confidence,
      };
    });

    (merged.uncertain || []).forEach((stu) => {
      const existing = alreadyRecordedMap.get(stu.studentId);
      initial[stu.studentId] = {
        attendanceStatus: existing ? existing.attendanceStatus : "unmarked",
        method: "manual",
        confidence: stu.confidence,
      };
    });

    (merged.notDetected || []).forEach((stu) => {
      const existing = alreadyRecordedMap.get(stu.studentId);
      initial[stu.studentId] = {
        attendanceStatus: existing ? existing.attendanceStatus : "unmarked",
        method: "manual",
        confidence: null,
      };
    });

    setDecisions(initial);
    setConfirmedChecked(false);
  }, [merged, alreadyRecordedMap]);

  if (!merged) return null;

  const updateDecision = (studentId, nextStatus) => {
    setDecisions((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        attendanceStatus: nextStatus,
        method: "manual",
      },
    }));
  };

  const values = Object.values(decisions);
  const presentTotal = values.filter(
    (d) => d.attendanceStatus === "present"
  ).length;
  const absentTotal = values.filter(
    (d) => d.attendanceStatus === "absent"
  ).length;
  const unmarkedTotal = values.filter(
    (d) => d.attendanceStatus === "unmarked"
  ).length;

  const handleConfirm = () => {
    if (!confirmedChecked) return;
    const payload = Object.entries(decisions)
      .filter(([, d]) => ["present", "absent"].includes(d.attendanceStatus))
      .map(([studentId, d]) => ({
        studentId,
        attendanceStatus: d.attendanceStatus,
        method: d.method || "manual",
        confidence: typeof d.confidence === "number" ? d.confidence : null,
      }));
    onConfirmSave(payload);
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <CheckCircle2 size={19} className="text-blue-400" />
            Review & Confirm Class Attendance
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Verify recognized students, resolve any uncertain matches, and
            confirm before saving. Undetected students are never marked absent
            automatically.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="bg-emerald-500/15 text-emerald-300 px-2.5 py-1 rounded-full font-medium">
            {presentTotal} Present
          </span>
          <span className="bg-red-500/15 text-red-300 px-2.5 py-1 rounded-full font-medium">
            {absentTotal} Absent
          </span>
          <span className="bg-slate-800 text-slate-300 px-2.5 py-1 rounded-full font-medium">
            {unmarkedTotal} Unmarked
          </span>
        </div>
      </div>

      {/* 1. Recognized Students */}
      <section className="space-y-2.5">
        <h4 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
          <UserCheck size={16} />
          Recognized Students ({merged.recognized.length})
        </h4>
        {merged.recognized.length === 0 ? (
          <p className="text-xs text-slate-500">
            No students were confidently matched in this batch.
          </p>
        ) : (
          <div className="space-y-2">
            {merged.recognized.map((stu) => {
              const existing = alreadyRecordedMap.get(stu.studentId);
              const val = decisions[stu.studentId]?.attendanceStatus || "present";
              return (
                <div
                  key={stu.studentId}
                  className="bg-slate-900 border border-emerald-500/25 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <FaceCropThumbnail
                      photoDataUrl={stagedPhotos[stu.bestPhotoIndex]?.dataUrl}
                      box={stu.bestBox}
                    />
                    <div>
                      <div className="font-medium text-sm text-white flex flex-wrap items-center gap-2">
                        <span>{stu.name}</span>
                        <span className="text-xs text-slate-400">
                          ({stu.rollNumber})
                        </span>
                        {existing && (
                          <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full">
                            Already recorded ({existing.attendanceStatus})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Best match: {Math.round(stu.confidence * 100)}% in Photo #
                        {stu.bestPhotoIndex + 1}
                        {stu.matchCount > 1
                          ? ` • Seen in ${stu.matchCount} photos`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <StatusActionButtons
                    value={val}
                    onChange={(next) => updateDecision(stu.studentId, next)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Uncertain / Conflicting Students */}
      <section className="space-y-2.5">
        <h4 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
          <AlertTriangle size={16} />
          Uncertain & Conflicting Matches ({merged.uncertain.length})
        </h4>
        {merged.uncertain.length === 0 ? (
          <p className="text-xs text-slate-500">
            No conflicting or ambiguous student matches.
          </p>
        ) : (
          <div className="space-y-2">
            {merged.uncertain.map((stu) => {
              const val = decisions[stu.studentId]?.attendanceStatus || "unmarked";
              return (
                <div
                  key={stu.studentId}
                  className="bg-slate-900 border border-amber-500/35 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <FaceCropThumbnail
                      photoDataUrl={stagedPhotos[stu.bestPhotoIndex]?.dataUrl}
                      box={stu.bestBox}
                    />
                    <div>
                      <div className="font-medium text-sm text-white">
                        {stu.name}{" "}
                        <span className="text-xs text-slate-400">
                          ({stu.rollNumber})
                        </span>
                      </div>
                      <p className="text-xs text-amber-300 mt-0.5">
                        {(stu.conflictReasons || []).join(" • ")}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Top similarity: {Math.round((stu.confidence || 0) * 100)}%
                        (Photo #{stu.bestPhotoIndex + 1})
                      </p>
                    </div>
                  </div>
                  <StatusActionButtons
                    value={val}
                    onChange={(next) => updateDecision(stu.studentId, next)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Unknown & Low-Quality Faces */}
      <section className="space-y-2.5">
        <h4 className="text-sm font-semibold text-red-300 flex items-center gap-2">
          <UserX size={16} />
          Unknown & Low-Quality Faces (
          {merged.unknownFaces.length + merged.rejectedFaces.length})
        </h4>
        {merged.unknownFaces.length === 0 && merged.rejectedFaces.length === 0 ? (
          <p className="text-xs text-slate-500">No unknown or rejected faces.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {merged.unknownFaces.map((face, idx) => (
              <div
                key={`unk-${idx}`}
                className="bg-slate-900 border border-red-500/30 rounded-xl p-2.5 flex items-center gap-3 text-xs"
              >
                <FaceCropThumbnail
                  photoDataUrl={stagedPhotos[face.photoIndex]?.dataUrl}
                  box={face.box}
                />
                <div>
                  <p className="font-semibold text-red-300">
                    Unknown Face • Photo #{face.photoIndex + 1}
                  </p>
                  <p className="text-slate-400 mt-0.5">{face.reason}</p>
                </div>
              </div>
            ))}

            {merged.rejectedFaces.map((face, idx) => (
              <div
                key={`rej-${idx}`}
                className="bg-slate-900 border border-slate-700 rounded-xl p-2.5 flex items-center gap-3 text-xs"
              >
                <FaceCropThumbnail
                  photoDataUrl={stagedPhotos[face.photoIndex]?.dataUrl}
                  box={face.box}
                />
                <div>
                  <p className="font-semibold text-slate-200 flex items-center gap-1">
                    <HelpCircle size={13} className="text-amber-400" />
                    Low Quality • Photo #{face.photoIndex + 1}
                  </p>
                  <p className="text-slate-400 mt-0.5">{face.reason}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Not Detected Class Students */}
      <section className="space-y-2.5">
        <h4 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
          <UserMinus size={16} />
          Not Detected in Photos ({merged.notDetected.length})
        </h4>
        {merged.notDetected.length === 0 ? (
          <p className="text-xs text-slate-500">
            All class students were accounted for in the photos.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {merged.notDetected.map((stu) => {
              const val = decisions[stu.studentId]?.attendanceStatus || "unmarked";
              return (
                <div
                  key={stu.studentId}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-medium text-sm text-white">
                      {stu.name}{" "}
                      <span className="text-xs text-slate-400">
                        ({stu.rollNumber})
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {stu.isFaceRegistered
                        ? "Face enrolled • Not detected in photos (remains unmarked unless changed)"
                        : "Face not registered yet"}
                    </p>
                  </div>
                  <StatusActionButtons
                    value={val}
                    onChange={(next) => updateDecision(stu.studentId, next)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Teacher Confirmation Gate */}
      <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={confirmedChecked}
            onChange={(e) => setConfirmedChecked(e.target.checked)}
            className="mt-0.5 accent-emerald-500"
          />
          <span>
            I have reviewed the recognized, uncertain, and undetected students
            and confirm saving {presentTotal} present and {absentTotal} absent
            record(s) for this session.
          </span>
        </label>

        <button
          type="button"
          onClick={handleConfirm}
          disabled={!confirmedChecked || saving || presentTotal + absentTotal === 0}
          className="min-h-[46px] shrink-0 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
        >
          <Save size={17} />
          {saving ? "Saving Attendance..." : "Confirm & Save Attendance"}
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Images,
  RefreshCw,
  ScanSearch,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import BatchReviewPanel from "./BatchReviewPanel";

const MAX_PHOTOS = 12;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Invalid or corrupted image file"));
    img.src = src;
  });
}

async function prepareImagePayload(file) {
  if (!file || (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase()))) {
    throw new Error(
      `Unsupported file "${file?.name || "unknown"}". Use JPEG, PNG, or WebP.`
    );
  }

  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (!targetW || !targetH) {
    throw new Error("Image has zero dimensions");
  }

  if (Math.max(targetW, targetH) > MAX_DIMENSION) {
    const scale = MAX_DIMENSION / Math.max(targetW, targetH);
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processing unavailable");
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
  const approxKb = Math.round((dataUrl.length * 0.75) / 1024);

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    dataUrl,
    width: targetW,
    height: targetH,
    sizeKb: approxKb,
    name: file.name || "classroom-photo.jpg",
  };
}

export default function MultiPhotoAttendance({
  sessions = [],
  selectedSession,
  onSelectSession,
  onAnalyzePhotos,
  onConfirmAttendance,
  analyzing = false,
  savingAttendance = false,
  analysisProgress = null,
  batchResult = null,
  saveConfirmationMessage = "",
}) {
  const galleryInputRef = useRef(null);
  const phoneCameraInputRef = useRef(null);
  const retakeInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [photos, setPhotos] = useState([]);
  const [retakeTargetId, setRetakeTargetId] = useState(null);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [webcamRetakeId, setWebcamRetakeId] = useState(null);
  const [prepProgress, setPrepProgress] = useState(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setWebcamOpen(false);
    setWebcamRetakeId(null);
  }, []);

  useEffect(() => {
    return () => stopWebcam();
  }, [stopWebcam]);

  const handleFilesAdded = async (fileList, sourceLabel) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setError("");
    setInfo("");

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_PHOTOS} photos allowed per attendance batch.`);
      return;
    }

    const batch = files.slice(0, remaining);
    if (files.length > remaining) {
      setInfo(
        `Added first ${remaining} photo(s); batch limit is ${MAX_PHOTOS} photos.`
      );
    }

    const prepared = [];
    const errors = [];

    for (let i = 0; i < batch.length; i += 1) {
      setPrepProgress({
        current: i + 1,
        total: batch.length,
        label: `Preparing photo ${i + 1} of ${batch.length}...`,
      });
      try {
        const item = await prepareImagePayload(batch[i]);
        prepared.push({ ...item, source: sourceLabel });
      } catch (err) {
        errors.push(err.message);
      }
    }

    setPrepProgress(null);

    if (prepared.length > 0) {
      setPhotos((prev) => [...prev, ...prepared]);
    }
    if (errors.length > 0) {
      setError(errors[0]);
    }
  };

  const handleRetakeFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !retakeTargetId) return;

    setError("");
    setPrepProgress({
      current: 1,
      total: 1,
      label: "Updating retaken photo...",
    });
    try {
      const updated = await prepareImagePayload(file);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === retakeTargetId
            ? { ...updated, source: "Retake" }
            : p
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPrepProgress(null);
      setRetakeTargetId(null);
    }
  };

  const openWebcam = async (replacePhotoId = null) => {
    setError("");
    setInfo("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamRetakeId(replacePhotoId);
      setWebcamOpen(true);
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError(
        "Unable to access camera directly. Use 'Take Phone Photo' or 'Upload from Gallery' instead."
      );
    }
  };

  const captureWebcamSnapshot = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setError("Camera feed is still initializing. Try again in a moment.");
      return;
    }

    if (!webcamRetakeId && photos.length >= MAX_PHOTOS) {
      setError(`Maximum ${MAX_PHOTOS} photos reached.`);
      return;
    }

    let w = video.videoWidth || 1280;
    let h = video.videoHeight || 720;
    if (Math.max(w, h) > MAX_DIMENSION) {
      const scale = MAX_DIMENSION / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    const snapshot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      dataUrl,
      width: w,
      height: h,
      sizeKb: Math.round((dataUrl.length * 0.75) / 1024),
      name: `camera-capture-${photos.length + 1}.jpg`,
      source: webcamRetakeId ? "Retake" : "Camera",
    };

    if (webcamRetakeId) {
      setPhotos((prev) =>
        prev.map((p) => (p.id === webcamRetakeId ? snapshot : p))
      );
      stopWebcam();
    } else {
      setPhotos((prev) => [...prev, snapshot]);
      setInfo(`Captured photo #${photos.length + 1}.`);
    }
  };

  const removePhoto = (id) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    setError("");
  };

  const triggerRetake = (id) => {
    if (navigator.mediaDevices?.getUserMedia) {
      openWebcam(id);
      return;
    }
    setRetakeTargetId(id);
    retakeInputRef.current?.click();
  };

  const handleAnalyzeClick = () => {
    setError("");
    setInfo("");
    if (!selectedSession || selectedSession.status !== "open") {
      setError("Please select an open class session first.");
      return;
    }
    if (photos.length === 0) {
      setError("Capture or upload at least 1 classroom photograph.");
      return;
    }
    if (onAnalyzePhotos) {
      onAnalyzePhotos(photos);
    } else {
      setInfo(
        `${photos.length} classroom photo(s) staged and ready for Phase 2 AI analysis.`
      );
    }
  };

  const openSessions = sessions.filter((s) => s.status === "open");
  const activeProgress = analysisProgress || prepProgress;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold flex items-center gap-2">
            <Images className="text-blue-400 shrink-0" size={22} />
            Multi-Photo Classroom Attendance
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Capture multiple angles across the classroom or upload gallery
            photos, preview them, then analyze all faces together.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start sm:self-auto bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs">
          <span className="text-slate-400">Photos Staged:</span>
          <span className="font-bold text-blue-400">
            {photos.length} / {MAX_PHOTOS}
          </span>
        </div>
      </div>

      {/* Session / Class / Subject Quick Selector */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm">
          {selectedSession ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">Selected Session:</span>
              <span className="font-semibold text-white">
                {selectedSession.subject}
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-blue-300 font-medium">
                {selectedSession.className}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                  selectedSession.status === "open"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-slate-700 text-slate-300"
                }`}
              >
                {selectedSession.status.toUpperCase()}
              </span>
            </div>
          ) : (
            <span className="text-amber-300">
              Select or create an open class session above to begin.
            </span>
          )}
        </div>

        {openSessions.length > 0 && onSelectSession && (
          <select
            aria-label="Select active class session"
            value={selectedSession?._id || ""}
            onChange={(e) => onSelectSession(e.target.value)}
            className="w-full sm:w-64 p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs sm:text-sm text-white outline-none focus:border-blue-500"
          >
            {openSessions.map((s) => (
              <option key={s._id} value={s._id}>
                {s.className} — {s.subject}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Hidden inputs for mobile camera capture, gallery multi-upload, and retake */}
      <input
        ref={phoneCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesAdded(e.target.files, "Phone Camera");
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesAdded(e.target.files, "Gallery");
          e.target.value = "";
        }}
      />
      <input
        ref={retakeInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleRetakeFile}
      />

      {/* Action Buttons (touch-friendly on mobile) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => openWebcam(null)}
          disabled={analyzing || photos.length >= MAX_PHOTOS}
          className="min-h-[46px] flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 px-4 py-2.5 rounded-xl text-sm font-semibold transition"
        >
          <Camera size={18} />
          In-App Camera Capture
        </button>

        <button
          type="button"
          onClick={() => phoneCameraInputRef.current?.click()}
          disabled={analyzing || photos.length >= MAX_PHOTOS}
          className="min-h-[46px] flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 px-4 py-2.5 rounded-xl text-sm font-medium transition"
        >
          <ImagePlus size={18} className="text-blue-400" />
          Take Phone Photo
        </button>

        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          disabled={analyzing || photos.length >= MAX_PHOTOS}
          className="min-h-[46px] flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 px-4 py-2.5 rounded-xl text-sm font-medium transition"
        >
          <Upload size={18} className="text-blue-400" />
          Upload Multiple Photos
        </button>
      </div>

      {/* Live In-App Camera Drawer */}
      {webcamOpen && (
        <div className="bg-slate-950 border border-blue-500/40 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-blue-300">
              {webcamRetakeId
                ? "Retake Classroom Photo"
                : "Camera Viewfinder — Snap Multiple Classroom Angles"}
            </span>
            <button
              type="button"
              onClick={stopWebcam}
              className="text-slate-400 hover:text-white p-1"
              aria-label="Close camera"
            >
              <X size={18} />
            </button>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-80 mx-auto">
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={captureWebcamSnapshot}
              className="min-h-[44px] flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              <Camera size={17} />
              {webcamRetakeId ? "Capture Replacement" : "Snap Photo"}
            </button>
            <button
              type="button"
              onClick={stopWebcam}
              className="min-h-[44px] bg-slate-800 hover:bg-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium transition"
            >
              Done Capturing
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {activeProgress && (
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-blue-300">
            <span>{activeProgress.label}</span>
            {activeProgress.total > 0 && (
              <span>
                {Math.round(
                  (activeProgress.current / activeProgress.total) * 100
                )}
                %
              </span>
            )}
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{
                width: activeProgress.total
                  ? `${Math.min(
                      100,
                      Math.round(
                        (activeProgress.current / activeProgress.total) * 100
                      )
                    )}%`
                  : "100%",
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-300 text-sm rounded-xl p-3">
          {error}
        </div>
      )}

      {info && (
        <div className="bg-blue-500/10 border border-blue-500/40 text-blue-200 text-sm rounded-xl p-3 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-blue-400 shrink-0" />
          <span>{info}</span>
        </div>
      )}

      {/* Photo Previews Grid */}
      {photos.length === 0 ? (
        <div className="border-2 border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-500 space-y-2">
          <Images size={36} className="mx-auto opacity-60" />
          <p className="text-sm font-medium text-slate-400">
            No classroom photos added yet
          </p>
          <p className="text-xs">
            Take 2–6 overlapping classroom photos from different angles or upload
            from your gallery for best coverage.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className="group relative bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-black">
                  <img
                    src={photo.dataUrl}
                    alt={`Classroom capture ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 bg-slate-950/85 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">
                    #{index + 1}
                  </span>
                  <span className="absolute top-2 right-2 bg-blue-600/85 text-white text-[10px] px-1.5 py-0.5 rounded">
                    {photo.source}
                  </span>
                </div>

                <div className="p-2 flex items-center justify-between gap-1 text-[11px] text-slate-400">
                  <span className="truncate">
                    {photo.width}×{photo.height} • {photo.sizeKb}KB
                  </span>
                </div>

                <div className="px-2 pb-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerRetake(photo.id)}
                    disabled={analyzing}
                    className="min-h-[34px] flex items-center justify-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs transition"
                  >
                    <RefreshCw size={12} />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => removePhoto(photo.id)}
                    disabled={analyzing}
                    className="min-h-[34px] flex items-center justify-center gap-1 bg-red-500/15 hover:bg-red-500/30 text-red-300 rounded-lg text-xs transition"
                  >
                    <Trash2 size={12} />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setPhotos([]);
                setError("");
                setInfo("");
              }}
              disabled={analyzing}
              className="min-h-[42px] text-xs text-slate-400 hover:text-red-300 transition self-start sm:self-auto"
            >
              Clear All Photos
            </button>

            <button
              type="button"
              onClick={handleAnalyzeClick}
              disabled={
                analyzing ||
                photos.length === 0 ||
                !selectedSession ||
                selectedSession.status !== "open"
              }
              className="min-h-[46px] flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 px-6 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              <ScanSearch size={18} />
              {analyzing
                ? "Analyzing Classroom Photos..."
                : `Analyze ${photos.length} Photo${photos.length === 1 ? "" : "s"}`}
            </button>
          </div>

          {batchResult && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Photo Batch Detection Summary
                </h3>
                <span className="text-xs text-slate-400">
                  Matched against {batchResult.registeredCandidateCount} registered
                  student(s) in class ({batchResult.classStudentCount} total)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
                  <div className="text-slate-400">Unique Recognized</div>
                  <div className="text-base font-bold text-emerald-300">
                    {batchResult.merged?.counts?.recognized ??
                      (batchResult.detections || []).filter(
                        (d) => d.status === "recognized"
                      ).length}
                  </div>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                  <div className="text-slate-400">Uncertain / Conflict</div>
                  <div className="text-base font-bold text-amber-300">
                    {batchResult.merged?.counts?.uncertain ??
                      (batchResult.detections || []).filter(
                        (d) => d.status === "ambiguous"
                      ).length}
                  </div>
                </div>
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                  <div className="text-slate-400">Unknown Faces</div>
                  <div className="text-base font-bold text-red-300">
                    {batchResult.merged?.counts?.unknownFaces ??
                      (batchResult.detections || []).filter(
                        (d) => d.status === "unknown"
                      ).length}
                  </div>
                </div>
                <div className="bg-slate-800 border border-slate-700 rounded-lg p-2.5">
                  <div className="text-slate-400">Not Detected</div>
                  <div className="text-base font-bold text-slate-200">
                    {batchResult.merged?.counts?.notDetected ?? 0}
                  </div>
                </div>
              </div>

              {(batchResult.photoSummaries || []).length > 0 && (
                <div className="space-y-1.5 text-xs text-slate-300">
                  {batchResult.photoSummaries.map((ps) => (
                    <div
                      key={ps.photo_index}
                      className="flex items-center justify-between bg-slate-900 rounded-lg px-3 py-2"
                    >
                      <span>Photo #{ps.photo_index + 1}</span>
                      {ps.error ? (
                        <span className="text-red-400">{ps.error}</span>
                      ) : (
                        <span className="text-slate-400">
                          {ps.faces_detected} face(s) detected ({ps.frame_width}×
                          {ps.frame_height})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {batchResult?.merged && onConfirmAttendance && (
            <BatchReviewPanel
              batchResult={batchResult}
              stagedPhotos={photos}
              saving={savingAttendance}
              onConfirmSave={async (decisions) => {
                const ok = await onConfirmAttendance(decisions);
                if (ok) {
                  setPhotos([]);
                  stopWebcam();
                }
              }}
            />
          )}
        </div>
      )}

      {saveConfirmationMessage && (
        <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm rounded-xl p-3 flex items-center gap-2">
          <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
          <span>{saveConfirmationMessage}</span>
        </div>
      )}
    </div>
  );
}

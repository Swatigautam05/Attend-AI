import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Play,
  ShieldAlert,
  Square,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import api from "../services/api";

export default function FaceScanner({
  session,
  initialPresentCount = 0,
  onAttendanceMarked,
}) {
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanningRef = useRef(false);
  const timerRef = useRef(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [detections, setDetections] = useState([]);
  const [livenessInfo, setLivenessInfo] = useState(null);
  const [attendanceCount, setAttendanceCount] = useState(initialPresentCount);
  const [recentMarked, setRecentMarked] = useState([]);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState(
    "Click Start Scanning to activate camera"
  );

  useEffect(() => {
    setAttendanceCount(initialPresentCount);
  }, [initialPresentCount, session?._id]);

  const clearOverlay = useCallback(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const drawBoundingBoxes = useCallback(
    (items, frameWidth, frameHeight) => {
      const canvas = overlayRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const displayWidth = video.clientWidth || frameWidth || 640;
      const displayHeight = video.clientHeight || frameHeight || 480;
      canvas.width = displayWidth;
      canvas.height = displayHeight;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, displayWidth, displayHeight);

      const scaleX = frameWidth ? displayWidth / frameWidth : 1;
      const scaleY = frameHeight ? displayHeight / frameHeight : 1;

      items.forEach((det) => {
        const x = det.box.x * scaleX;
        const y = det.box.y * scaleY;
        const w = det.box.width * scaleX;
        const h = det.box.height * scaleY;

        let strokeColor = "#ef4444"; // unknown / rejected -> red
        let label = "Unknown Face";

        if (det.status === "recognized") {
          strokeColor = "#22c55e"; // green
          const pct = Math.round((det.confidence || 0) * 100);
          label = `${det.name} (${det.rollNumber || "N/A"}) • ${pct}%`;
        } else if (det.status === "ambiguous") {
          strokeColor = "#f59e0b"; // amber
          label = "Ambiguous Match";
        } else if (det.status === "rejected") {
          strokeColor = "#f59e0b"; // amber
          label = det.livenessPassed === false ? "Liveness Required" : "Low Quality";
        }

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);

        ctx.font = "600 13px Inter, system-ui, sans-serif";
        const textMetrics = ctx.measureText(label);
        const padX = 8;
        const boxHeight = 24;
        const labelY = Math.max(0, y - boxHeight - 2);

        ctx.fillStyle = strokeColor;
        ctx.fillRect(x, labelY, textMetrics.width + padX * 2, boxHeight);

        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, x + padX, labelY + 16);
      });
    },
    []
  );

  const captureFrameBase64 = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;

    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement("canvas");
    }
    const canvas = captureCanvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  }, []);

  const captureBurst = useCallback(async () => {
    const frames = [];
    for (let i = 0; i < 3; i += 1) {
      if (!scanningRef.current) break;
      const frame = captureFrameBase64();
      if (frame) frames.push(frame);
      if (i < 2) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    return frames;
  }, [captureFrameBase64]);

  const stopScanning = useCallback(() => {
    scanningRef.current = false;
    setIsScanning(false);
    setIsProcessing(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearOverlay();
    setDetections([]);
    setStatusMessage("Scanner stopped");
  }, [clearOverlay]);

  useEffect(() => {
    return () => {
      stopScanning();
    };
  }, [stopScanning]);

  const runScanCycle = useCallback(async () => {
    if (!scanningRef.current || !session?._id) return;

    setIsProcessing(true);
    try {
      const frames = await captureBurst();
      if (!scanningRef.current || frames.length === 0) {
        return;
      }

      const { data } = await api.post(
        `/attendance/sessions/${session._id}/recognize`,
        { frames }
      );

      if (!scanningRef.current) return;

      const items = data.detections || [];
      setDetections(items);
      setLivenessInfo(data.liveness || null);
      setAttendanceCount(data.totalPresentCount ?? attendanceCount);
      drawBoundingBoxes(items, data.frameWidth, data.frameHeight);

      if (data.newlyMarked?.length > 0) {
        setRecentMarked((prev) => [...data.newlyMarked, ...prev].slice(0, 8));
        onAttendanceMarked?.();
      }

      if (items.length === 0) {
        setStatusMessage("No faces in view — waiting for students...");
      } else if (data.liveness && !data.liveness.passed) {
        setStatusMessage("Liveness check: ask student to blink or move slightly");
      } else {
        setStatusMessage(`Detected ${items.length} face(s)`);
      }
      setError("");
    } catch (err) {
      const msg =
        err.response?.data?.message || "Recognition request failed";
      setError(msg);
    } finally {
      setIsProcessing(false);
      if (scanningRef.current) {
        timerRef.current = setTimeout(runScanCycle, 1200);
      }
    }
  }, [
    attendanceCount,
    captureBurst,
    drawBoundingBoxes,
    onAttendanceMarked,
    session?._id,
  ]);

  const startScanning = async () => {
    if (!session || session.status !== "open") {
      setError("Select an open attendance session before scanning.");
      return;
    }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      scanningRef.current = true;
      setIsScanning(true);
      setStatusMessage("Camera active — scanning faces...");
      timerRef.current = setTimeout(runScanCycle, 600);
    } catch {
      setError(
        "Unable to access camera. Please allow webcam permissions in your browser."
      );
    }
  };

  const recognizedFaces = detections.filter((d) => d.status === "recognized");
  const unknownFaces = detections.filter((d) => d.status === "unknown");
  const rejectedFaces = detections.filter(
    (d) => d.status === "rejected" || d.status === "ambiguous"
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Camera className="text-blue-400" size={22} />
            Live Face Recognition Scanner
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {session
              ? `Active Session: ${session.subject} (${session.className})`
              : "No open session selected"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 flex items-center gap-2">
            <Users size={18} className="text-emerald-400" />
            <span className="text-xs text-slate-400">Attendance Count</span>
            <span className="text-lg font-bold text-emerald-400">
              {attendanceCount}
            </span>
          </div>

          {!isScanning ? (
            <button
              type="button"
              onClick={startScanning}
              disabled={!session || session.status !== "open"}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 px-4 py-2.5 rounded-xl font-medium transition"
            >
              <Play size={16} />
              Start Scanning
            </button>
          ) : (
            <button
              type="button"
              onClick={stopScanning}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 px-4 py-2.5 rounded-xl font-medium transition"
            >
              <Square size={16} />
              Stop Scanning
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-300 text-sm rounded-xl p-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          <canvas
            ref={overlayRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
          {!isScanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500">
              <Camera size={44} className="mb-2 opacity-60" />
              <p className="text-sm">{statusMessage}</p>
            </div>
          )}
          {isScanning && (
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-slate-950/80 backdrop-blur px-3 py-1.5 rounded-lg text-xs text-slate-200">
              <span>{statusMessage}</span>
              {isProcessing && (
                <span className="text-blue-400 font-medium">Analyzing...</span>
              )}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              Current Frame Detections
            </h3>

            {detections.length === 0 ? (
              <p className="text-xs text-slate-500">
                No faces detected in current frame.
              </p>
            ) : (
              <div className="space-y-2">
                {recognizedFaces.map((face, i) => (
                  <div
                    key={`rec-${i}`}
                    className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <UserCheck size={16} className="text-emerald-400" />
                      <div>
                        <p className="font-semibold text-emerald-200">
                          {face.name}
                        </p>
                        <p className="text-slate-400">
                          Roll: {face.rollNumber || "N/A"}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-emerald-400">
                      {Math.round((face.confidence || 0) * 100)}%
                    </span>
                  </div>
                ))}

                {unknownFaces.map((face, i) => (
                  <div
                    key={`unk-${i}`}
                    className="flex items-center justify-between bg-red-500/10 border border-red-500/30 rounded-lg p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <UserX size={16} className="text-red-400" />
                      <div>
                        <p className="font-semibold text-red-300">
                          Unknown Face
                        </p>
                        <p className="text-slate-400">
                          {face.reason || "Not registered"}
                        </p>
                      </div>
                    </div>
                    <span className="text-red-400 font-medium">Rejected</span>
                  </div>
                ))}

                {rejectedFaces.map((face, i) => (
                  <div
                    key={`rej-${i}`}
                    className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5 text-xs text-amber-200"
                  >
                    <ShieldAlert size={16} className="text-amber-400 shrink-0" />
                    <span>{face.reason || "Liveness/quality check failed"}</span>
                  </div>
                ))}
              </div>
            )}

            {livenessInfo && (
              <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                Liveness:{" "}
                <span
                  className={
                    livenessInfo.passed ? "text-emerald-400" : "text-amber-400"
                  }
                >
                  {livenessInfo.passed ? "Verified" : "Pending"}
                </span>{" "}
                — {livenessInfo.reason}
              </p>
            )}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Recently Marked
            </h3>
            {recentMarked.length === 0 ? (
              <p className="text-xs text-slate-500">
                Recognized students will appear here.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {recentMarked.map((item, idx) => (
                  <li
                    key={`${item.studentId}-${idx}`}
                    className="flex items-center justify-between text-xs text-slate-300"
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      {item.name} ({item.rollNumber})
                    </span>
                    <span className="text-emerald-400">
                      {Math.round(item.confidence * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ShieldCheck, Trash2 } from "lucide-react";
import api from "../services/api";

export default function FaceRegistration({ onRegistered }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);

  const [status, setStatus] = useState(null);
  const [rollNumber, setRollNumber] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchStatus = useCallback(async () => {
    try {
      const { data } = await api.get("/face/status");
      setStatus(data);
      if (data.rollNumber) {
        setRollNumber(data.rollNumber);
      }
    } catch {
      setError("Failed to load biometric registration status");
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setError("");
    setSuccess("");
    if (!consentGiven) {
      setError("Please read and accept biometric consent before starting camera.");
      return;
    }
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
      setCameraActive(true);
    } catch {
      setError("Camera access denied. Please enable webcam permission.");
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  };

  const handleCaptureAndRegister = async () => {
    if (!consentGiven) {
      setError("Explicit biometric consent is required.");
      return;
    }
    setError("");
    setSuccess("");
    setCapturing(true);

    try {
      const frames = [];
      for (let i = 1; i <= 5; i += 1) {
        setProgress(
          `Capturing sample ${i}/5 — blink naturally and turn slightly...`
        );
        const frame = captureFrame();
        if (frame) frames.push(frame);
        await new Promise((r) => setTimeout(r, 450));
      }

      setProgress("Validating quality, liveness, and generating protected embedding...");
      const { data } = await api.post("/face/register", {
        consentGiven: true,
        rollNumber: rollNumber.trim() || undefined,
        frames,
      });

      setSuccess(
        `Face registered securely (${data.framesAccepted}/${data.framesReceived} samples accepted).`
      );
      stopCamera();
      await fetchStatus();
      onRegistered?.();
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        "Face registration failed. Ensure good lighting and blink naturally.";
      setError(msg);
    } finally {
      setCapturing(false);
      setProgress("");
    }
  };

  const handleRevoke = async () => {
    setError("");
    setSuccess("");
    try {
      await api.delete("/face/revoke");
      setSuccess("Your encrypted facial embedding has been deleted.");
      await fetchStatus();
    } catch {
      setError("Failed to delete face profile");
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <ShieldCheck className="text-blue-400" size={22} />
            Face Biometric Registration
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Raw face photos are never stored—only encrypted mathematical embeddings.
          </p>
        </div>

        {status?.isRegistered && (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-medium px-3 py-1.5 rounded-full">
              <CheckCircle2 size={14} />
              Enrolled ({status.samplesAccepted} samples)
            </span>
            <button
              type="button"
              onClick={handleRevoke}
              className="inline-flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 border border-red-500/30 px-3 py-1.5 rounded-lg"
            >
              <Trash2 size={14} />
              Delete Biometric Data
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">
              Roll Number (displayed on scanner)
            </label>
            <input
              type="text"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g. CS2026-042"
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <label className="flex items-start gap-3 bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 accent-blue-500"
            />
            <span>
              I give explicit consent for AttendAI to process my camera frames in
              memory and store an encrypted facial embedding solely for classroom
              attendance verification. I can revoke and delete my embedding anytime.
            </span>
          </label>

          {error && (
            <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-lg p-3">
              {error}
            </p>
          )}
          {success && (
            <p className="text-emerald-400 text-sm bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
              {success}
            </p>
          )}
          {progress && <p className="text-blue-400 text-sm">{progress}</p>}

          <div className="flex flex-wrap gap-3">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-4 py-2.5 rounded-xl text-sm font-medium transition"
              >
                <Camera size={16} />
                {status?.isRegistered ? "Re-enroll Face" : "Open Camera"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCaptureAndRegister}
                  disabled={capturing}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2.5 rounded-xl text-sm font-medium transition"
                >
                  {capturing ? "Capturing..." : "Capture 5 Samples & Register"}
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  disabled={capturing}
                  className="bg-slate-800 hover:bg-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium transition"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover ${
              cameraActive ? "block" : "hidden"
            }`}
          />
          {!cameraActive && (
            <div className="text-center text-slate-500 p-6">
              <Camera size={38} className="mx-auto mb-2 opacity-60" />
              <p className="text-xs">
                Accept consent and click Open Camera to begin multi-frame face
                enrollment.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../../../store/authStore";
import { proctorService } from "../../../services/proctorService";
import { testsService } from "../../../services/testsService";

/* ─── Phase constants ─────────────────────────────────────────────── */
const PHASE = { PERMISSION: "permission", CALIBRATION: "calibration", ACTIVE: "active", ENDED: "ended" };

/** WebSockets are NOT under /api/v1 — strip that suffix if VITE_API_BASE_URL points at the REST API. */
function getWebSocketBaseUrl() {
  const raw = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
  let http = String(raw).replace(/\/?api\/v1\/?$/i, "").replace(/\/$/, "");
  if (!http.startsWith("http")) http = "http://localhost:8000";
  return http.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
}

/* ─── Severity colour maps ───────────────────────────────────────── */
const SEV_BG = {
  critical: "bg-red-600 text-white",
  high:     "bg-orange-500 text-white",
  medium:   "bg-yellow-400 text-gray-900",
  low:      "bg-gray-200 text-gray-700",
};
const SEV_BORDER = {
  critical: "border-red-500",
  high:     "border-orange-400",
  medium:   "border-yellow-400",
  low:      "border-gray-300",
};

/* ─── Violation toast component ──────────────────────────────────── */
function ViolationToast({ toasts }) {
  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] flex flex-col-reverse gap-2 w-full max-w-lg px-4 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rounded-xl px-4 py-3 shadow-lg text-sm font-medium flex items-start gap-3 border ${SEV_BG[t.severity]} ${SEV_BORDER[t.severity]} animate-fadeIn`}
        >
          <span className="text-lg leading-none mt-0.5">
            {t.severity === "critical" ? "🔴" : t.severity === "high" ? "🟠" : t.severity === "medium" ? "🟡" : "⚪"}
          </span>
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ─── Main component ─────────────────────────────────────────────── */
export default function ProctorTestInterface({ testId, onExit }) {
  const { accessToken } = useAuthStore();
  const navigate = useNavigate();

  // Media
  const videoRef   = useRef(null);
  const canvasRef  = useRef(null);
  const wsRef      = useRef(null);
  const mediaStream = useRef(null);

  // Phase state
  const [phase, setPhase] = useState(PHASE.PERMISSION);
  const [permError, setPermError] = useState("");
  const [calibPct, setCalibPct] = useState(0);

  // Session / attempt
  const [sessionId, setSessionId] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [testMeta, setTestMeta]   = useState(null);
  const [questions, setQuestions] = useState([]);

  // Test-taking state
  const [currentQ, setCurrentQ]   = useState(0);
  const [answers, setAnswers]     = useState({});
  const [timeLeft, setTimeLeft]   = useState(0);

  // Proctoring feedback
  const [faceCount, setFaceCount]       = useState(1);
  const [gazeDir, setGazeDir]           = useState("centre");
  const [violations, setViolations]     = useState(0);
  const [cameraBorder, setCameraBorder] = useState("green");
  const [toasts, setToasts]             = useState([]);

  // Warning / force-submit modal
  const [warningModal, setWarningModal] = useState(null);
  const [forceSubmitMsg, setForceSubmitMsg] = useState(null);

  // Interval refs
  const frameInterval = useRef(null);
  const heartbeatInterval = useRef(null);
  const timerInterval = useRef(null);

  /* Keep capture <video ref={videoRef}> fed with the same MediaStream used for frame grabs */
  useEffect(() => {
    if (phase !== PHASE.CALIBRATION && phase !== PHASE.ACTIVE) return;
    const v = videoRef.current;
    if (!v || !mediaStream.current) return;
    v.srcObject = mediaStream.current;
    v.play().catch(() => {});
  }, [phase]);

  /* ── Cleanup ─────────────────────────────────────────────────────── */
  const clearIntervals = useCallback(() => {
    [frameInterval, heartbeatInterval, timerInterval].forEach((r) => {
      if (r.current) { clearInterval(r.current); r.current = null; }
    });
  }, []);

  const stopMedia = useCallback(() => {
    if (mediaStream.current) {
      mediaStream.current.getTracks().forEach((t) => t.stop());
      mediaStream.current = null;
    }
  }, []);

  const closeWs = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  /* ── Toast helpers ───────────────────────────────────────────────── */
  const addToast = useCallback((id, severity, message) => {
    setToasts((prev) => [...prev.slice(-4), { id, severity, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  /* ── Frame capture (1 fps) — used during calibration and active test ── */
  const captureFrame = useCallback(() => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    const ctx = canvas.getContext("2d");
    canvas.width  = 320;
    canvas.height = 240;
    ctx.drawImage(video, 0, 0, 320, 240);
    const b64 = canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
    wsRef.current.send(JSON.stringify({ type: "frame", data: b64 }));
  }, []);

  const handleForceSubmit = useCallback(async (reason) => {
    clearIntervals();
    closeWs();
    stopMedia();
    if (attemptId) {
      try {
        const answersPayload = Object.entries(answers).map(([qId, ans]) => ({
          question_id: qId,
          ...(typeof ans === "string" ? { text_answer: ans } : { selected_option: ans }),
        }));
        await testsService.submitAttempt(attemptId, answersPayload);
      } catch {}
    }
    setForceSubmitMsg(reason);
    setPhase(PHASE.ENDED);
  }, [attemptId, answers, clearIntervals, closeWs, stopMedia]);

  const startFrameCapture = useCallback(() => {
    if (frameInterval.current) {
      clearInterval(frameInterval.current);
      frameInterval.current = null;
    }
    frameInterval.current = setInterval(captureFrame, 1000);
  }, [captureFrame]);

  const startHeartbeatAndTimer = useCallback(() => {
    if (heartbeatInterval.current) {
      clearInterval(heartbeatInterval.current);
      heartbeatInterval.current = null;
    }
    heartbeatInterval.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "heartbeat" }));
      }
    }, 5000);
    if (timerInterval.current) {
      clearInterval(timerInterval.current);
      timerInterval.current = null;
    }
    timerInterval.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          handleForceSubmit("Time is up. The test has been auto-submitted.");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }, [handleForceSubmit]);

  const handleWsMessage = useCallback((data) => {
    switch (data.type) {
      case "calibration_progress":
        setCalibPct(data.percent);
        break;
      case "calibration_complete":
        setPhase(PHASE.ACTIVE);
        startHeartbeatAndTimer();
        break;
      case "frame_status":
        setFaceCount(data.face_count);
        setGazeDir(data.gaze);
        break;
      case "violation": {
        setViolations((v) => v + 1);
        const toastId = Date.now() + Math.random();
        addToast(toastId, data.severity, data.message);
        if (data.severity === "critical") {
          setCameraBorder("red");
          setTimeout(() => setCameraBorder("green"), 3000);
        }
        break;
      }
      case "warning":
        setWarningModal(data.message);
        break;
      case "force_submit":
        setForceSubmitMsg(data.reason);
        handleForceSubmit(data.reason);
        break;
      case "session_ended":
        setPhase(PHASE.ENDED);
        break;
      default:
        break;
    }
  }, [addToast, startHeartbeatAndTimer, handleForceSubmit]);

  const openWebSocket = useCallback((sid) => {
    const url = `${getWebSocketBaseUrl()}/ws/proctor/${sid}/?token=${encodeURIComponent(accessToken || "")}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;
    ws.onopen = () => {
      startFrameCapture();
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleWsMessage(data);
      } catch {}
    };
    ws.onerror = () => {};
    ws.onclose = () => {};
  }, [accessToken, startFrameCapture, handleWsMessage]);

  /* ── Step 1 — request camera + mic ──────────────────────────────── */
  const requestPermissions = async () => {
    setPermError("");
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: true,
        });
      }
      const vtrack = stream.getVideoTracks()[0];
      if (vtrack?.applyConstraints) {
        await vtrack
          .applyConstraints({ width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 5, max: 15 } })
          .catch(() => {});
      }
      mediaStream.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      const res = await proctorService.startSession(testId);
      const d   = res.data?.data ?? res.data;
      setSessionId(d.session_id);
      setAttemptId(d.attempt_id);
      setTestMeta(d);
      setTimeLeft((d.time_limit_minutes || 60) * 60);

      const qRes = await testsService.getTest(testId);
      const qd   = qRes.data?.data ?? qRes.data ?? {};
      setQuestions(qd.questions || []);

      setPhase(PHASE.CALIBRATION);
      openWebSocket(d.session_id);
    } catch (err) {
      if (err.name === "NotAllowedError") {
        setPermError("Permission denied. Please allow camera and microphone in your browser and try again.");
      } else if (err.response) {
        const d = err.response?.data;
        setPermError(d?.error || d?.message || "Could not create proctor session.");
      } else {
        setPermError(`Error accessing media: ${err.message}`);
      }
    }
  };

  /* ── Audio capture (10-second chunks) ───────────────────────────── */
  useEffect(() => {
    if (phase !== PHASE.ACTIVE || !mediaStream.current) return;

    const audioOnly = new MediaStream(mediaStream.current.getAudioTracks());
    let recorder;
    try {
      recorder = new MediaRecorder(audioOnly, { mimeType: "audio/webm;codecs=opus" });
    } catch {
      try { recorder = new MediaRecorder(audioOnly); } catch { return; }
    }

    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    recorder.onstop = async () => {
      if (!chunks.length) return;
      try {
        const blob        = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const arrayBuffer = await blob.arrayBuffer();
        const bytes       = new Uint8Array(arrayBuffer);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const b64 = btoa(binary);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "audio", data: b64, sample_rate: 44100 }));
        }
      } catch {}
      chunks.length = 0;
      if (recorder.state === "inactive") recorder.start();
    };
    recorder.start();
    const stopId = setInterval(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 10000);

    return () => { clearInterval(stopId); if (recorder.state !== "inactive") recorder.stop(); };
  }, [phase]);

  /* ── Tab-switch detection ────────────────────────────────────────── */
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "tab_switch" }));
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  /* ── Camera disabled detection ───────────────────────────────────── */
  useEffect(() => {
    if (!mediaStream.current) return;
    const videoTrack = mediaStream.current.getVideoTracks()[0];
    if (!videoTrack) return;
    const handleEnded = () => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "camera_disabled" }));
      }
    };
    videoTrack.addEventListener("ended", handleEnded);
    return () => videoTrack.removeEventListener("ended", handleEnded);
  }, [phase]);

  /* ── Normal submit ───────────────────────────────────────────────── */
  const handleSubmit = async () => {
    clearIntervals();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.close();
    }
    if (attemptId) {
      try {
        const answersPayload = Object.entries(answers).map(([qId, ans]) => ({
          question_id: qId,
          ...(typeof ans === "string" ? { text_answer: ans } : { selected_option: ans }),
        }));
        await testsService.submitAttempt(attemptId, answersPayload);
      } catch {}
    }
    stopMedia();
    setPhase(PHASE.ENDED);
  };

  /* ── Cleanup on unmount ──────────────────────────────────────────── */
  useEffect(() => {
    return () => { clearIntervals(); closeWs(); stopMedia(); };
  }, [clearIntervals, closeWs, stopMedia]);

  /* ── Timer display ───────────────────────────────────────────────── */
  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  const timerColor = timeLeft < 300 ? "text-red-500" : timeLeft < 600 ? "text-orange-400" : "text-green-600";

  const currentQuestion = questions[currentQ];
  const answeredCount   = Object.keys(answers).length;

  /* ══════════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════════ */

  /* ── ENDED ───────────────────────────────────────────────────────── */
  if (phase === PHASE.ENDED) {
    return (
      <div className="fixed inset-0 bg-surface-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl shadow-xl p-10 max-w-md w-full text-center">
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-2xl font-bold text-surface-900 mb-2">Test Submitted</h2>
          {forceSubmitMsg && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4">{forceSubmitMsg}</p>
          )}
          <p className="text-surface-500 mb-6">Your answers have been recorded and the session has ended.</p>
          <button
            onClick={onExit || (() => navigate(-1))}
            className="bg-primary-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-primary-700 transition"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  /* ── PERMISSION GATE ─────────────────────────────────────────────── */
  if (phase === PHASE.PERMISSION) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-10 max-w-lg w-full">
          <div className="text-center mb-8">
            <div className="text-5xl mb-4">🔒</div>
            <h1 className="text-2xl font-bold text-surface-900">Proctored Examination</h1>
            <p className="text-surface-500 mt-2">
              This test requires camera and microphone access for AI-powered integrity monitoring.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-8">
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-center">
              <div className="text-2xl mb-1">📷</div>
              <p className="text-xs font-medium text-blue-700">Camera</p>
              <p className="text-xs text-blue-500 mt-0.5">Detect face presence</p>
            </div>
            <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 text-center">
              <div className="text-2xl mb-1">🎤</div>
              <p className="text-xs font-medium text-purple-700">Microphone</p>
              <p className="text-xs text-purple-500 mt-0.5">Detect verbal assistance</p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-xs text-amber-700">
            <strong>Rules:</strong> Do not look away from the screen, use a phone, or switch browser tabs.
            3 tab-switches will auto-submit the test.
          </div>

          {permError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 text-sm text-red-700">
              {permError}
            </div>
          )}

          <button
            onClick={requestPermissions}
            className="w-full bg-primary-600 hover:bg-primary-700 text-white font-semibold py-3 rounded-xl transition text-sm shadow"
          >
            Grant Permissions &amp; Start
          </button>
          <button
            onClick={onExit || (() => navigate(-1))}
            className="w-full mt-3 text-sm text-surface-400 hover:text-surface-600"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  /* ── CALIBRATION ─────────────────────────────────────────────────── */
  if (phase === PHASE.CALIBRATION) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center z-50 p-4">
        <canvas ref={canvasRef} className="hidden" />

        <div className="bg-white rounded-3xl shadow-2xl p-10 max-w-md w-full text-center">
          <h2 className="text-xl font-bold text-surface-900 mb-2">Calibrating…</h2>
          <p className="text-sm text-surface-500 mb-6">
            Please look directly at the camera. Keep your face in the centre of the frame.
          </p>

          {/* Same video element as captureFrame uses (must be videoRef, not a separate callback ref) */}
          <div className="flex justify-center mb-6">
            <div className="relative rounded-2xl overflow-hidden border-4 border-primary-500 shadow-lg w-64 h-48 bg-black">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-surface-100 rounded-full h-4 overflow-hidden mb-3">
            <div
              className="h-4 bg-primary-500 rounded-full transition-all duration-500"
              style={{ width: `${calibPct}%` }}
            />
          </div>
          <p className="text-sm font-medium text-primary-600">{calibPct}% complete</p>
        </div>
      </div>
    );
  }

  /* ── ACTIVE TEST ─────────────────────────────────────────────────── */
  return (
    <div className="fixed inset-0 bg-surface-50 z-50 flex flex-col overflow-hidden">
      {/* Hidden capture canvas */}
      <video ref={videoRef} muted playsInline className="hidden" />
      <canvas ref={canvasRef} className="hidden" />

      {/* Violation toasts */}
      <ViolationToast toasts={toasts} />

      {/* Warning modal */}
      {warningModal && (
        <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <p className="text-sm text-surface-700 mb-4">{warningModal}</p>
            <button
              onClick={() => setWarningModal(null)}
              className="bg-primary-600 text-white px-5 py-2 rounded-xl text-sm font-medium"
            >
              I Understand
            </button>
          </div>
        </div>
      )}

      {/* ── Header bar ───────────────────────────────────────────────── */}
      <header className="bg-white border-b border-surface-200 px-6 py-3 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm font-semibold text-surface-800">
            {testMeta?.test_title || "Proctored Test"}
          </span>
        </div>

        <div className="flex items-center gap-5">
          {/* Violation badge */}
          <div className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${violations > 0 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
            {violations > 0 ? `⚠ ${violations} violation${violations > 1 ? "s" : ""}` : "✓ No violations"}
          </div>

          {/* Timer */}
          <div className={`text-lg font-mono font-bold tabular-nums ${timerColor}`}>
            {formatTime(timeLeft)}
          </div>

          {/* Submit button */}
          <button
            onClick={handleSubmit}
            className="bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition shadow"
          >
            Submit Test
          </button>
        </div>
      </header>

      {/* ── Main content ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-6 py-8 max-w-3xl mx-auto w-full">
        {/* Progress + question palette */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <span className="text-sm text-surface-500">
            Question {currentQ + 1} / {questions.length}
          </span>
          <div className="flex gap-1.5 flex-wrap">
            {questions.map((q, i) => (
              <button
                key={q.id || i}
                onClick={() => setCurrentQ(i)}
                className={`w-8 h-8 rounded-lg text-xs font-medium transition border ${
                  i === currentQ
                    ? "bg-primary-600 text-white border-primary-600"
                    : answers[q.id]
                    ? "bg-green-100 text-green-700 border-green-300"
                    : "bg-white text-surface-500 border-surface-200 hover:border-primary-300"
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <span className="ml-auto text-xs text-surface-400">{answeredCount}/{questions.length} answered</span>
        </div>

        {/* Question card */}
        {currentQuestion && (
          <div className="bg-white rounded-2xl border border-surface-200 shadow-sm p-6 mb-6">
            <div className="flex items-start gap-3 mb-6">
              <span className="shrink-0 bg-primary-100 text-primary-700 text-xs font-bold px-2.5 py-1 rounded-lg">
                Q{currentQ + 1}
              </span>
              <p className="text-surface-800 text-base leading-relaxed font-medium">
                {currentQuestion.question_text}
              </p>
            </div>

            {/* MCQ options — backend sends option_a/b/c/d fields */}
            {currentQuestion.option_a ? (
              <div className="space-y-3">
                {["a", "b", "c", "d"].map((letter) => {
                  const optText = currentQuestion[`option_${letter}`];
                  if (!optText) return null;
                  const optKey = letter.toUpperCase();
                  const isSelected = answers[currentQuestion.id] === optKey;
                  return (
                    <button
                      key={letter}
                      onClick={() => setAnswers((a) => ({ ...a, [currentQuestion.id]: optKey }))}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${
                        isSelected
                          ? "bg-primary-50 border-primary-500 text-primary-800 font-medium"
                          : "bg-white border-surface-200 hover:border-primary-300 text-surface-700"
                      }`}
                    >
                      <span className="font-semibold mr-2">{optKey}.</span>
                      {optText}
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Subjective / short-answer */
              <textarea
                value={answers[currentQuestion.id] || ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [currentQuestion.id]: e.target.value }))}
                rows={6}
                placeholder="Type your answer here…"
                className="w-full border border-surface-200 rounded-xl px-4 py-3 text-sm text-surface-800 resize-none focus:outline-none focus:ring-2 focus:ring-primary-300"
              />
            )}
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between">
          <button
            onClick={() => setCurrentQ((q) => Math.max(0, q - 1))}
            disabled={currentQ === 0}
            className="px-5 py-2 rounded-xl border border-surface-200 text-sm font-medium text-surface-600 hover:bg-surface-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ← Previous
          </button>
          {currentQ < questions.length - 1 ? (
            <button
              onClick={() => setCurrentQ((q) => Math.min(questions.length - 1, q + 1))}
              className="px-5 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition"
            >
              Next →
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              className="px-5 py-2 rounded-xl bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition"
            >
              Submit Test ✓
            </button>
          )}
        </div>
      </div>

      {/* ── Camera preview (fixed bottom-right) ──────────────────────── */}
      <div className="fixed bottom-5 right-5 z-40">
        <div className={`relative rounded-xl overflow-hidden border-2 shadow-xl ${
          cameraBorder === "red" ? "border-red-500" : "border-green-500"
        }`} style={{ width: 160, height: 120 }}>
          <video
            autoPlay
            muted
            playsInline
            ref={(el) => { if (el && mediaStream.current) el.srcObject = mediaStream.current; }}
            className="w-full h-full object-cover bg-black"
          />
          {/* Face status badge */}
          <div className={`absolute bottom-1 left-1 right-1 text-center text-[10px] font-semibold px-1 py-0.5 rounded ${
            faceCount === 1
              ? "bg-green-600/90 text-white"
              : faceCount === 0
              ? "bg-red-600/90 text-white"
              : "bg-orange-500/90 text-white"
          }`}>
            {faceCount === 1 ? "✓ Face detected" : faceCount === 0 ? "⚠ No face" : `⚠ ${faceCount} faces`}
          </div>
        </div>
        {gazeDir !== "centre" && gazeDir !== "unknown" && (
          <div className="mt-1 text-center text-[10px] text-orange-500 font-medium">
            Looking {gazeDir}
          </div>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { proctorService } from "../../../services/proctorService";

/* ─── Severity colours ───────────────────────────────────────────── */
const SEV_PILL = {
  critical: "bg-red-100 text-red-700 border-red-200",
  high:     "bg-orange-100 text-orange-700 border-orange-200",
  medium:   "bg-yellow-100 text-yellow-700 border-yellow-200",
  low:      "bg-gray-100 text-gray-600 border-gray-200",
};
const SEV_DOT = {
  critical: "bg-red-500",
  high:     "bg-orange-400",
  medium:   "bg-yellow-400",
  low:      "bg-gray-300",
};

function integrityColor(score) {
  if (score >= 80) return { ring: "stroke-green-500",  text: "text-green-600",  bg: "bg-green-50"  };
  if (score >= 60) return { ring: "stroke-yellow-400", text: "text-yellow-600", bg: "bg-yellow-50" };
  return             { ring: "stroke-red-500",   text: "text-red-600",   bg: "bg-red-50"   };
}

/* ─── Donut chart (SVG) ──────────────────────────────────────────── */
function DonutScore({ score, label, size = 80 }) {
  const r    = (size / 2) - 8;
  const circ = 2 * Math.PI * r;
  const fill = ((score || 0) / 100) * circ;
  const col  = integrityColor(score);
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="8" />
        <circle
          cx={size/2} cy={size/2} r={r} fill="none"
          strokeWidth="8" strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round" className={col.ring}
          transform={`rotate(-90 ${size/2} ${size/2})`}
        />
        <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="14" fontWeight="700" className={col.text} fill="currentColor">
          {score ?? "–"}
        </text>
      </svg>
      <span className={`text-[11px] font-medium ${col.text}`}>{label}</span>
    </div>
  );
}

/* ─── Violations bar chart ───────────────────────────────────────── */
function ViolationBars({ breakdown }) {
  const entries = Object.entries(breakdown || {}).sort((a, b) => b[1].count - a[1].count);
  if (!entries.length) return <p className="text-xs text-surface-400 py-2">No violations recorded.</p>;
  const max = entries[0][1].count;
  return (
    <div className="space-y-2">
      {entries.map(([vtype, { count, severity }]) => (
        <div key={vtype} className="flex items-center gap-3">
          <span className="w-32 text-xs text-surface-600 truncate capitalize">{vtype.replace(/_/g, " ")}</span>
          <div className="flex-1 bg-surface-100 rounded-full h-4 overflow-hidden">
            <div
              className={`h-4 rounded-full ${
                severity === "critical" ? "bg-red-500" :
                severity === "high"     ? "bg-orange-400" :
                severity === "medium"   ? "bg-yellow-400" : "bg-gray-300"
              }`}
              style={{ width: `${(count / max) * 100}%` }}
            />
          </div>
          <span className={`text-xs font-bold px-2 py-0.5 rounded border ${SEV_PILL[severity]}`}>{count}</span>
        </div>
      ))}
    </div>
  );
}

/* ─── Session detail drawer ──────────────────────────────────────── */
function SessionDetail({ sessionId, onClose, forceTerminate }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [terminating, setTerminating] = useState(false);

  useEffect(() => {
    proctorService.getAnalytics(sessionId)
      .then((r) => setData(r.data?.data ?? r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [sessionId]);

  const handleTerminate = async () => {
    setTerminating(true);
    try {
      await forceTerminate(sessionId, "Terminated by guide via analytics dashboard.");
      setData((d) => d && { ...d, session: { ...d.session, status: "force_terminated" } });
    } finally {
      setTerminating(false);
    }
  };

  if (loading) return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-2xl p-10 shadow-2xl">
        <div className="animate-spin w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full mx-auto" />
        <p className="text-sm text-surface-500 mt-4 text-center">Loading analytics…</p>
      </div>
    </div>
  );

  if (!data) return null;

  const { student, test, session, violations, scores, evidence, audio_logs } = data;
  const colI = integrityColor(scores.integrity_score);
  const colH = integrityColor(scores.holistic_score);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {preview && (
        <div className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="relative max-w-4xl max-h-[90vh] w-full" onClick={(e) => e.stopPropagation()}>
            <img src={preview.url} alt={preview.label} className="w-full h-full object-contain rounded-xl" />
            <div className="absolute top-2 right-2 flex gap-2">
              <button onClick={() => window.open(preview.url, "_blank")} className="bg-white/20 hover:bg-white/30 text-white text-xs px-3 py-1.5 rounded-lg">Open in new tab</button>
              <button onClick={() => setPreview(null)} className="bg-white/20 hover:bg-white/30 text-white text-xs px-3 py-1.5 rounded-lg">✕ Close</button>
            </div>
            <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-white text-xs bg-black/50 px-3 py-1 rounded-lg">{preview.label}</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-4xl max-h-[95vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100 shrink-0">
          <div className="flex items-center gap-3">
            {student.photo && <img src={student.photo} alt="" className="w-10 h-10 rounded-full object-cover" />}
            <div>
              <p className="font-semibold text-surface-900 text-sm">{student.name}</p>
              <p className="text-xs text-surface-400">{test.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
              session.status === "completed" ? "bg-green-50 text-green-700 border-green-200" :
              session.status === "active"    ? "bg-blue-50 text-blue-700 border-blue-200" :
                                              "bg-red-50 text-red-700 border-red-200"
            }`}>
              {session.status.replace(/_/g, " ")}
            </span>
            <button onClick={onClose} className="text-surface-400 hover:text-surface-600 text-xl leading-none">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Score summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className={`rounded-xl p-4 text-center ${integrityColor(scores.integrity_score).bg}`}>
              <DonutScore score={Math.round(scores.integrity_score)} label="Integrity" />
            </div>
            <div className="rounded-xl bg-blue-50 p-4 text-center">
              <div className="text-2xl font-bold text-blue-700">{scores.test_percentage}%</div>
              <div className="text-xs text-blue-500 mt-1">Test Score</div>
              <div className="text-xs text-blue-400">{scores.test_score} / {scores.test_total}</div>
            </div>
            <div className={`rounded-xl p-4 text-center ${colH.bg}`}>
              <div className={`text-2xl font-bold ${colH.text}`}>{scores.holistic_score}%</div>
              <div className="text-xs mt-1 text-surface-500">Holistic Score</div>
              <div className="text-xs text-surface-400">Test×0.7 + Integrity×0.3</div>
            </div>
          </div>

          {/* Violations breakdown */}
          <div className="bg-surface-50 rounded-xl p-4 border border-surface-100">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-sm text-surface-800">Violations by Type</h4>
              <div className="flex gap-2 text-xs">
                <span className="text-red-600 font-medium">C:{violations.critical}</span>
                <span className="text-orange-500 font-medium">H:{violations.high}</span>
                <span className="text-yellow-600 font-medium">M:{violations.medium}</span>
                <span className="text-gray-500 font-medium">L:{violations.low}</span>
              </div>
            </div>
            <ViolationBars breakdown={violations.breakdown} />
          </div>

          {/* Violation timeline */}
          {violations.breakdown && Object.keys(violations.breakdown).length > 0 && (
            <div className="bg-surface-50 rounded-xl p-4 border border-surface-100">
              <h4 className="font-semibold text-sm text-surface-800 mb-3">Violation Timeline</h4>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {Object.entries(violations.breakdown).flatMap(([vtype, { severity, events }]) =>
                  events.map((e, i) => ({
                    vtype, severity, ...e, key: `${vtype}-${i}`
                  }))
                ).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)).map((ev) => (
                  <div key={ev.key} className="flex items-start gap-3 text-xs">
                    <span className="text-surface-400 tabular-nums shrink-0">
                      {new Date(ev.occurred_at).toLocaleTimeString()}
                    </span>
                    <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${SEV_DOT[ev.severity]}`} />
                    <span className="font-medium capitalize text-surface-700">{ev.vtype.replace(/_/g, " ")}</span>
                    {ev.details && <span className="text-surface-400 truncate">{ev.details}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evidence screenshots */}
          {evidence?.length > 0 && (
            <div className="bg-surface-50 rounded-xl p-4 border border-surface-100">
              <h4 className="font-semibold text-sm text-surface-800 mb-3">
                Evidence Screenshots
                <span className="ml-2 text-xs text-surface-400 font-normal">{evidence.length} captured</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {evidence.map((ev, i) => (
                  <div key={i} className="rounded-lg overflow-hidden border border-surface-200 bg-white">
                    <button
                      onClick={() => setPreview({ url: ev.screenshot_url, label: `${ev.violation_type} — ${new Date(ev.occurred_at).toLocaleTimeString()}` })}
                      className="w-full"
                    >
                      <img
                        src={ev.screenshot_url}
                        alt={ev.violation_type}
                        className="w-full h-28 object-cover hover:opacity-90 transition"
                        loading="lazy"
                      />
                    </button>
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${SEV_PILL[ev.severity]}`}>
                        {ev.severity}
                      </span>
                      <span className="text-[10px] text-surface-400 capitalize truncate">{ev.violation_type.replace(/_/g, " ")}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Audio logs */}
          {audio_logs?.length > 0 && (
            <div className="bg-surface-50 rounded-xl p-4 border border-surface-100">
              <h4 className="font-semibold text-sm text-surface-800 mb-3">Flagged Audio Transcripts</h4>
              <div className="space-y-3">
                {audio_logs.map((log, i) => (
                  <div key={i} className="bg-white rounded-lg border border-orange-100 p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-orange-600">Chunk #{log.chunk_index}</span>
                      <span className="text-xs text-surface-400">{new Date(log.analysed_at).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-xs text-surface-700 italic mb-1">"{log.transcript}"</p>
                    <div className="flex flex-wrap gap-1">
                      {(log.matched_keywords || []).map((kw, ki) => (
                        <span key={ki} className="text-[10px] bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded">{kw}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Calibration data */}
          {session.calibration_data?.frames_used && (
            <div className="bg-surface-50 rounded-xl p-4 border border-surface-100">
              <h4 className="font-semibold text-sm text-surface-800 mb-2">Calibration Data</h4>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-white rounded-lg p-2 text-center border border-surface-100">
                  <p className="text-surface-400">Frames used</p>
                  <p className="font-bold text-surface-700">{session.calibration_data.frames_used}</p>
                </div>
                <div className="bg-white rounded-lg p-2 text-center border border-surface-100">
                  <p className="text-surface-400">Mouth dist</p>
                  <p className="font-bold text-surface-700">{(session.calibration_data.mouth_closed_dist || 0).toFixed(2)}</p>
                </div>
                <div className="bg-white rounded-lg p-2 text-center border border-surface-100">
                  <p className="text-surface-400">Gaze centre</p>
                  <p className="font-bold text-surface-700">{(session.calibration_data.neutral_gaze_ratio || 0).toFixed(3)}</p>
                </div>
              </div>
            </div>
          )}

          {/* Force terminate */}
          {session.status === "active" && (
            <div className="border border-red-200 rounded-xl p-4 bg-red-50">
              <p className="text-sm text-red-700 font-medium mb-3">
                This session is still active. You can force-terminate it immediately.
              </p>
              <button
                onClick={handleTerminate}
                disabled={terminating}
                className="bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-50 transition"
              >
                {terminating ? "Terminating…" : "Force Terminate Session"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Main ProctorAnalytics component — embedded in ManageTests
═══════════════════════════════════════════════════════════════════ */
export default function ProctorAnalytics({ testId, testTitle, onClose }) {
  const [sessions, setSessions]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState("");
  const [selectedSession, setSelected] = useState(null);
  const [sortBy, setSortBy]             = useState("integrity_asc");

  const load = useCallback(() => {
    setLoading(true);
    proctorService.getTestSessions(testId)
      .then((r) => {
        const d = r.data?.data ?? r.data;
        setSessions(d.sessions || []);
      })
      .catch(() => setError("Failed to load proctor sessions."))
      .finally(() => setLoading(false));
  }, [testId]);

  useEffect(() => { load(); }, [load]);

  const forceTerminate = useCallback(async (sessionId, reason) => {
    await proctorService.forceTerminate(sessionId, reason);
    load();
  }, [load]);

  const sorted = [...sessions].sort((a, b) => {
    if (sortBy === "integrity_asc")  return (a.integrity_score || 0) - (b.integrity_score || 0);
    if (sortBy === "integrity_desc") return (b.integrity_score || 0) - (a.integrity_score || 0);
    if (sortBy === "violations")     return (b.total_violations || 0) - (a.total_violations || 0);
    return b.holistic_score - a.holistic_score;
  });

  return (
    <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
      {selectedSession && (
        <SessionDetail
          sessionId={selectedSession}
          onClose={() => setSelected(null)}
          forceTerminate={forceTerminate}
        />
      )}

      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100 shrink-0">
          <div>
            <h2 className="font-bold text-surface-900">Proctor Analytics</h2>
            <p className="text-xs text-surface-400 mt-0.5">{testTitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="text-xs border border-surface-200 rounded-lg px-2 py-1.5 text-surface-600"
            >
              <option value="integrity_asc">Sort: Lowest Integrity</option>
              <option value="integrity_desc">Sort: Highest Integrity</option>
              <option value="violations">Sort: Most Violations</option>
              <option value="holistic">Sort: Holistic Score</option>
            </select>
            <button onClick={onClose} className="text-surface-400 hover:text-surface-600 text-xl">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading && (
            <div className="flex justify-center py-20">
              <div className="animate-spin w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full" />
            </div>
          )}

          {error && (
            <div className="text-center py-10 text-red-600 text-sm">{error}</div>
          )}

          {!loading && !error && sessions.length === 0 && (
            <div className="text-center py-20 text-surface-400">
              <div className="text-4xl mb-3">📊</div>
              <p className="text-sm">No students have taken this proctor test yet.</p>
            </div>
          )}

          {!loading && sorted.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-surface-100">
                    <th className="text-left py-2 px-3 text-xs text-surface-400 font-medium">Student</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium">Integrity</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium">Test %</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium">Holistic</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium">Violations</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium">Status</th>
                    <th className="text-center py-2 px-3 text-xs text-surface-400 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s) => {
                    const ic = integrityColor(s.integrity_score);
                    const hc = integrityColor(s.holistic_score);
                    return (
                      <tr key={s.session_id} className="border-b border-surface-50 hover:bg-surface-50 transition">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {s.student_photo
                              ? <img src={s.student_photo} alt="" className="w-8 h-8 rounded-full object-cover" />
                              : <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-xs font-bold text-primary-600">
                                  {s.student_name?.[0] || "?"}
                                </div>
                            }
                            <div>
                              <p className="font-medium text-surface-800 text-sm leading-tight">{s.student_name}</p>
                              <p className="text-xs text-surface-400">{s.student_email}</p>
                            </div>
                          </div>
                        </td>

                        {/* Integrity score */}
                        <td className="py-3 px-3 text-center">
                          <DonutScore score={Math.round(s.integrity_score || 0)} size={52} label="" />
                        </td>

                        {/* Test % */}
                        <td className="py-3 px-3 text-center">
                          <span className="font-semibold text-blue-700">{s.test_percentage}%</span>
                        </td>

                        {/* Holistic */}
                        <td className="py-3 px-3 text-center">
                          <span className={`font-semibold ${hc.text}`}>{s.holistic_score}%</span>
                        </td>

                        {/* Violations */}
                        <td className="py-3 px-3 text-center">
                          <div className="flex flex-col items-center gap-0.5">
                            <span className={`text-sm font-bold ${s.total_violations > 0 ? "text-red-600" : "text-green-600"}`}>
                              {s.total_violations}
                            </span>
                            {s.critical_violations > 0 && (
                              <span className="text-[10px] text-red-500">⚠ {s.critical_violations} critical</span>
                            )}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3 text-center">
                          <span className={`text-[10px] font-medium px-2 py-1 rounded-full border capitalize ${
                            s.status === "completed"        ? "bg-green-50 text-green-700 border-green-200" :
                            s.status === "active"           ? "bg-blue-50 text-blue-700 border-blue-200" :
                            s.status === "force_terminated" ? "bg-red-50 text-red-700 border-red-200" :
                                                             "bg-gray-50 text-gray-600 border-gray-200"
                          }`}>
                            {s.status.replace(/_/g, " ")}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => setSelected(s.session_id)}
                            className="text-xs bg-primary-50 text-primary-700 border border-primary-200 px-3 py-1.5 rounded-lg hover:bg-primary-100 transition font-medium"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

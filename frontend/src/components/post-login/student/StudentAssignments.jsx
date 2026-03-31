import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  BookOpen,
  CheckCircle,
  ChevronLeft,
  Clock,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { assignmentService } from '../../../services/assignmentService';
import { coursesService } from '../../../services/coursesService';

const STATUS_BADGE = {
  'not_submitted': 'bg-surface-100 text-surface-600',
  'processing': 'bg-blue-100 text-blue-700',
  'evaluated': 'bg-green-100 text-green-700',
  'flagged': 'bg-red-100 text-red-700',
  'error': 'bg-gray-100 text-gray-600',
  'submitted': 'bg-yellow-100 text-yellow-700',
};

const LOADING_MESSAGES = [
  'Uploading your answer images…',
  'Extracting handwritten text via OCR…',
  'Analysing your answers with AI…',
  'Calculating your scores…',
  'Running plagiarism checks…',
  'Almost done — finalising results…',
];

function DeadlineCountdown({ deadline }) {
  const diff = new Date(deadline) - new Date();
  if (diff < 0) return <span className="text-red-500 text-xs font-medium">Past deadline</span>;
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(h / 24);
  if (d > 1) return <span className="text-surface-500 text-xs">{d} days left</span>;
  return <span className="text-red-500 text-xs font-medium">{h}h left</span>;
}

export default function StudentAssignments() {
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [submissionCache, setSubmissionCache] = useState({});
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [activeAssignment, setActiveAssignment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [uploadedFiles, setUploadedFiles] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [pollingId, setPollingId] = useState(null);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const pollingRef = useRef(null);
  const msgRef = useRef(null);

  useEffect(() => {
    coursesService.getMyCourses()
      .then(r => {
        const list = r.data?.data?.courses || r.data?.courses || [];
        setCourses(list);
        if (list.length > 0) setSelectedCourse(list[0]);
      })
      .finally(() => setLoadingCourses(false));
  }, []);

  const loadAssignments = useCallback(() => {
    if (!selectedCourse) return;
    setLoadingAssignments(true);
    assignmentService.listAssignments(selectedCourse.id)
      .then(r => setAssignments(r.data?.data?.assignments || []))
      .catch(() => toast.error('Failed to load assignments.'))
      .finally(() => setLoadingAssignments(false));
  }, [selectedCourse]);

  useEffect(() => { loadAssignments(); }, [loadAssignments]);

  // Polling cycle
  useEffect(() => {
    if (!pollingId) return;
    msgRef.current = setInterval(() => {
      setLoadingMsgIdx(i => (i + 1) % LOADING_MESSAGES.length);
    }, 8000);

    pollingRef.current = setInterval(async () => {
      try {
        const r = await assignmentService.pollSubmissionStatus(pollingId);
        const { status, has_results } = r.data?.data || {};
        if (has_results) {
          clearInterval(pollingRef.current);
          clearInterval(msgRef.current);
          const detail = await assignmentService.getSubmissionDetail(pollingId);
          setSubmission(detail.data?.data?.submission || null);
          setPollingId(null);
          toast.success('Evaluation complete!');
        } else if (status === 'error') {
          clearInterval(pollingRef.current);
          clearInterval(msgRef.current);
          setPollingId(null);
          toast.error('Evaluation failed. Your guide has been notified and can retry.');
        }
      } catch {
        // Continue polling on transient network errors
      }
    }, 3000);

    return () => {
      clearInterval(pollingRef.current);
      clearInterval(msgRef.current);
    };
  }, [pollingId]);

  const openAssignment = async (a) => {
    setActiveAssignment(a);
    setUploadedFiles({});
    setSubmission(null);
    setPollingId(null);
    // Load existing submission if any
    try {
      const r = await assignmentService.getMySubmission(a.id);
      const d = r.data?.data;
      if (d?.submitted) setSubmission(d.submission);
    } catch {}
  };

  const handleFileChange = (questionNumber, pageNumber, file) => {
    setUploadedFiles(prev => ({
      ...prev,
      [`${questionNumber}_${pageNumber}`]: file,
    }));
  };

  const handleRemoveFile = (questionNumber, pageNumber) => {
    setUploadedFiles(prev => {
      const next = { ...prev };
      delete next[`${questionNumber}_${pageNumber}`];
      return next;
    });
  };

  const hasAtLeastOneImage = activeAssignment?.questions?.some(q =>
    uploadedFiles[`${q.question_number}_1`]
  );

  const handleSubmit = async () => {
    if (!hasAtLeastOneImage) return;
    setSubmitting(true);
    const fd = new FormData();
    activeAssignment.questions.forEach(q => {
      for (let p = 1; p <= 3; p++) {
        const file = uploadedFiles[`${q.question_number}_${p}`];
        if (file) fd.append(`question_${q.question_number}_page_${p}`, file);
      }
    });
    try {
      const r = await assignmentService.submitAssignment(activeAssignment.id, fd);
      const subId = r.data?.data?.submission_id;
      setPollingId(subId);
      setLoadingMsgIdx(0);
    } catch (e) {
      const msg = e.response?.data?.message || e.response?.data?.error || 'Submission failed.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCourses) {
    return (
      <div className="flex justify-center items-center h-48">
        <Loader2 className="animate-spin text-primary-600" size={28} />
      </div>
    );
  }

  // Assignment submission view
  if (activeAssignment) {
    const isPast = new Date(activeAssignment.deadline) < new Date();

    return (
      <div className="p-6 max-w-3xl mx-auto">
        {/* Async processing overlay */}
        {pollingId && (
          <div className="fixed inset-0 bg-white/95 flex flex-col items-center justify-center z-50">
            <div className="w-12 h-12 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mb-6" />
            <p className="text-lg font-semibold text-surface-800 mb-2">{LOADING_MESSAGES[loadingMsgIdx]}</p>
            <p className="text-surface-500 text-sm">This typically takes 30–90 seconds. Please keep this tab open.</p>
          </div>
        )}

        <button
          onClick={() => setActiveAssignment(null)}
          className="flex items-center gap-1 text-sm text-primary-600 mb-4"
        ><ChevronLeft size={15} /> Back to assignments</button>

        <div className="mb-5">
          <h1 className="text-2xl font-bold text-surface-900">{activeAssignment.title}</h1>
          <div className="flex items-center gap-3 mt-1 text-sm text-surface-500">
            <span><Clock size={13} className="inline mr-1" />{new Date(activeAssignment.deadline).toLocaleString()}</span>
            <span>{activeAssignment.total_marks} marks</span>
          </div>
        </div>

        {/* Already submitted */}
        {submission && (
          <div>
            <div className="flex items-center gap-2 mb-5 p-3 bg-green-50 border border-green-200 rounded-xl">
              <CheckCircle size={16} className="text-green-600" />
              <span className="text-sm text-green-700 font-medium">Submitted successfully.</span>
              <span className={`ml-auto px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[submission.status] || ''}`}>
                {submission.status}
              </span>
            </div>

            {/* Marks hidden banner */}
            {!activeAssignment.marks_visible && (
              <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-xl text-sm text-yellow-700">
                Marks will be revealed by your guide soon.
              </div>
            )}

            {/* Scores */}
            {activeAssignment.marks_visible && submission.effective_score !== null && (
              <div className="mb-5 p-4 bg-primary-50 border border-primary-200 rounded-xl">
                <p className="text-sm font-medium text-primary-700">
                  Total Score: <strong>{submission.effective_score}</strong> / {activeAssignment.total_marks}
                </p>
              </div>
            )}

            {/* Per question results */}
            {submission.evaluations?.map(ev => (
              <div key={ev.id} className="border border-surface-200 rounded-xl p-5 mb-4">
                <h4 className="font-semibold text-surface-800 mb-1">Q{ev.question_number}: {ev.question_text}</h4>
                {activeAssignment.marks_visible && ev.score !== null && (
                  <p className="text-sm text-primary-600 font-medium mb-3">
                    Score: {ev.score} / {ev.max_marks}
                  </p>
                )}
                {/* Extracted text */}
                {submission.extracted_texts?.find(et => et.question_number === ev.question_number)?.raw_text && (
                  <div className="mb-3">
                    <p className="text-xs font-medium text-surface-500 mb-1">Your extracted answer</p>
                    <textarea
                      readOnly
                      rows={4}
                      className="w-full bg-surface-50 border border-surface-200 rounded-lg px-3 py-2 text-xs resize-none"
                      value={submission.extracted_texts.find(et => et.question_number === ev.question_number)?.raw_text || ''}
                    />
                  </div>
                )}
                {ev.covered_points?.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-medium text-green-600 mb-1">Points covered</p>
                    <ul className="space-y-1">
                      {ev.covered_points.map((p, i) => (
                        <li key={i} className="flex gap-1 text-xs text-surface-700">
                          <span className="text-green-500 shrink-0">✓</span>{p}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {ev.missing_points?.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-red-500 mb-1">Points to improve</p>
                    <ul className="space-y-1">
                      {ev.missing_points.map((p, i) => (
                        <li key={i} className="flex gap-1 text-xs text-surface-700">
                          <span className="text-red-400 shrink-0">✗</span>{p}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {ev.ai_feedback && (
                  <p className="mt-3 text-xs text-surface-500 italic border-t border-surface-100 pt-2">{ev.ai_feedback}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Upload form */}
        {!submission && !pollingId && (
          <div>
            {isPast ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 mb-4">
                The deadline has passed. Submissions are no longer accepted.
              </div>
            ) : (
              <>
                {activeAssignment.questions?.map(q => (
                  <div key={q.id} className="border border-surface-200 rounded-xl p-5 mb-4">
                    <h4 className="font-semibold text-surface-800 mb-3">Q{q.question_number}: {q.question_text}</h4>
                    <p className="text-xs text-surface-500 mb-3">Upload 1–3 handwritten image pages (JPG/PNG).</p>
                    <div className="space-y-2">
                      {[1, 2, 3].map(p => {
                        const key = `${q.question_number}_${p}`;
                        const file = uploadedFiles[key];
                        const prevMissing = p > 1 && !uploadedFiles[`${q.question_number}_${p - 1}`];
                        return (
                          <div key={p} className={`${prevMissing ? 'opacity-40 pointer-events-none' : ''}`}>
                            {file ? (
                              <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-lg">
                                <img
                                  src={URL.createObjectURL(file)}
                                  alt={`Page ${p}`}
                                  className="w-12 h-12 object-cover rounded"
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-surface-700 truncate">{file.name}</p>
                                  <p className="text-xs text-surface-400">Page {p}</p>
                                </div>
                                <button onClick={() => handleRemoveFile(q.question_number, p)} className="text-red-400">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex items-center gap-2 p-3 border border-dashed border-surface-300 rounded-lg cursor-pointer hover:border-primary-400 hover:bg-primary-50 transition-colors">
                                <Upload size={15} className="text-surface-400" />
                                <span className="text-xs text-surface-500">Page {p} (optional{p === 1 ? '' : ''})</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/jpg"
                                  className="hidden"
                                  onChange={e => e.target.files[0] && handleFileChange(q.question_number, p, e.target.files[0])}
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <button
                  onClick={handleSubmit}
                  disabled={!hasAtLeastOneImage || submitting}
                  className="w-full py-3 bg-primary-600 text-white rounded-xl font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {submitting && <Loader2 size={16} className="animate-spin" />}
                  Submit Assignment
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // Assignment list
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-surface-900 mb-5">Assignments</h1>

      {/* Course tabs */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {courses.map(c => (
          <button
            key={c.id}
            onClick={() => setSelectedCourse(c)}
            className={`px-4 py-2 rounded-lg text-sm font-medium shrink-0 ${selectedCourse?.id === c.id ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'}`}
          >{c.name}</button>
        ))}
      </div>

      {loadingAssignments ? (
        <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary-600" size={28} /></div>
      ) : assignments.length === 0 ? (
        <div className="text-center py-16 text-surface-400">
          <BookOpen size={40} className="mx-auto mb-3 opacity-30" />
          No assignments for this course yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {assignments.map(a => {
            const isPast = new Date(a.deadline) < new Date();
            return (
              <div
                key={a.id}
                onClick={() => openAssignment(a)}
                className="bg-white border border-surface-200 rounded-xl p-5 cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-semibold text-surface-900 leading-tight">{a.title}</h3>
                </div>
                <div className="flex items-center justify-between text-sm mb-3">
                  <DeadlineCountdown deadline={a.deadline} />
                  <span className="text-surface-500 text-xs">{a.total_marks} marks</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-surface-400">{a.questions?.length} question{a.questions?.length !== 1 ? 's' : ''}</span>
                  <span className="text-xs text-primary-600 font-medium">Open →</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

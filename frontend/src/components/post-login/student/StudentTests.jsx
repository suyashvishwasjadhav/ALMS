import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Clock, Loader2 } from 'lucide-react';

import { coursesService } from '../../../services/coursesService';
import { testsService } from '../../../services/testsService';
import { useStudentUIStore } from '../../../store/studentUIStore';
import ProctorTestInterface from './ProctorTestInterface';

function Countdown({ startedAt, minutes, onExpired }) {
  const [remaining, setRemaining] = useState(minutes * 60);

  useEffect(() => {
    const start = new Date(startedAt).getTime();
    const tick = () => {
      const now = Date.now();
      const elapsed = Math.floor((now - start) / 1000);
      const left = Math.max(0, minutes * 60 - elapsed);
      setRemaining(left);
      if (left <= 0 && onExpired) onExpired();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startedAt, minutes, onExpired]);

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  return <span>{mm}:{ss}</span>;
}

export default function StudentTests() {
  const setExamFocusMode = useStudentUIStore((s) => s.setExamFocusMode);

  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);

  const [activeTest, setActiveTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [proctorTestId, setProctorTestId] = useState(null);

  useEffect(() => {
    coursesService.getMyCourses()
      .then((res) => {
        const list = res.data?.data?.courses || res.data?.courses || [];
        setCourses(list);
        if (list.length > 0) setCourseId(list[0].id);
      })
      .catch(() => toast.error('Failed to load courses.'));
  }, []);

  useEffect(() => {
    if (!courseId) return;
    setLoading(true);
    testsService.listTests(courseId)
      .then((res) => setTests(res.data?.data?.tests || []))
      .catch(() => toast.error('Failed to load tests.'))
      .finally(() => setLoading(false));
  }, [courseId]);

  const inFocusedExam =
    Boolean(proctorTestId) || Boolean(activeTest && attempt && !result);

  useEffect(() => {
    setExamFocusMode(inFocusedExam);
    return () => setExamFocusMode(false);
  }, [inFocusedExam, setExamFocusMode]);

  const openTest = async (test) => {
    try {
      const detail = await testsService.getTest(test.id);
      setActiveTest(detail.data?.data?.test || test);
      setQuestions(detail.data?.data?.questions || []);
      setAnswers({});
      setAttempt(null);
      setResult(null);
      setProctorTestId(null);
    } catch {
      toast.error('Failed to open test.');
    }
  };

  const startAttempt = async () => {
    if (!activeTest) return;
    // Proctored tests use /proctoring/start-session/ only — do not create a normal attempt first
    // (that would block the proctor session and the UI would stay on the non-proctor screen).
    if (activeTest.delivery_mode === 'proctor') {
      setProctorTestId(activeTest.id);
      return;
    }
    try {
      const res = await testsService.startAttempt(activeTest.id);
      const data = res.data?.data || {};
      setAttempt({ id: data.attempt_id, started_at: new Date().toISOString(), ...data });
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not start test.');
    }
  };

  const normalizedAnswers = useMemo(() => questions.map((q) => {
    const v = answers[q.id] || {};
    return {
      question_id: q.id,
      selected_option: v.selected_option || '',
      text_answer: v.text_answer || '',
    };
  }), [answers, questions]);

  const submitAttempt = async () => {
    if (!attempt?.id) return;
    setSubmitting(true);
    try {
      const res = await testsService.submitAttempt(attempt.id, normalizedAnswers);
      const data = res.data?.data || {};
      if (data.result) {
        setResult(data.result);
      } else {
        // subjective async scoring: poll until score appears
        const poll = setInterval(async () => {
          try {
            const rr = await testsService.getAttemptResult(attempt.id);
            const r = rr.data?.data?.result;
            if (r?.score !== null && r?.score !== undefined) {
              clearInterval(poll);
              setResult(r);
            }
          } catch {
            clearInterval(poll);
          }
        }, 3000);
      }
    } catch (e) {
      toast.error(e.response?.data?.error || 'Submit failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (proctorTestId) {
    return (
      <ProctorTestInterface
        testId={proctorTestId}
        onExit={() => {
          setProctorTestId(null);
          setActiveTest(null);
          setAttempt(null);
          setAnswers({});
          setResult(null);
          setQuestions([]);
        }}
      />
    );
  }

  if (activeTest) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <button
          className="text-sm text-primary-600"
          onClick={() => {
            setActiveTest(null);
            setProctorTestId(null);
          }}
        >
          ← Back to tests
        </button>
        <h2 className="text-2xl font-bold">{activeTest.title}</h2>
        <div className="text-sm text-surface-600">
          {activeTest.test_type.toUpperCase()}
          {' | '}
          {activeTest.delivery_mode === 'proctor' ? 'Proctored' : 'Normal'}
          {' | '}
          {activeTest.total_marks} marks | {activeTest.time_limit_minutes} min
        </div>

        {!attempt && !result && (
          <button className="px-4 py-2 rounded-lg bg-primary-600 text-white" onClick={startAttempt}>
            Start Test
          </button>
        )}

        {attempt && !result && (
          <div className="space-y-4">
            <div className="p-3 rounded border bg-yellow-50 text-yellow-700 flex items-center gap-2">
              <Clock size={16} />
              Time Left:{' '}
              <Countdown
                startedAt={attempt.started_at}
                minutes={activeTest.time_limit_minutes}
                onExpired={submitAttempt}
              />
            </div>

            {questions.map((q, idx) => (
              <div key={q.id} className="border rounded-lg p-3">
                <div className="font-medium mb-2">Q{idx + 1}. {q.question_text}</div>
                {activeTest.test_type === 'mcq' ? (
                  <div className="space-y-1 text-sm">
                    {['A', 'B', 'C', 'D'].map((opt) => {
                      const label = q[`option_${opt.toLowerCase()}`];
                      return (
                        <label key={opt} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`q_${q.id}`}
                            checked={answers[q.id]?.selected_option === opt}
                            onChange={() => setAnswers((s) => ({ ...s, [q.id]: { ...s[q.id], selected_option: opt } }))}
                          />
                          <span>{opt}. {label}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    className="w-full border rounded p-2 text-sm min-h-[100px]"
                    value={answers[q.id]?.text_answer || ''}
                    onChange={(e) => setAnswers((s) => ({ ...s, [q.id]: { ...s[q.id], text_answer: e.target.value } }))}
                  />
                )}
              </div>
            ))}

            <button disabled={submitting} className="px-4 py-2 rounded-lg bg-primary-600 text-white" onClick={submitAttempt}>
              {submitting ? <Loader2 className="animate-spin inline" size={14} /> : 'Submit Test'}
            </button>
          </div>
        )}

        {result && (
          <div className="border rounded-lg p-4 bg-white space-y-2">
            <h3 className="font-semibold text-lg">Result</h3>
            {result.status === 'auto_submitted' && (
              <div className="text-sm text-red-600">Auto-submitted due to time limit.</div>
            )}
            <div className="text-sm">Score: {result.score ?? '-'} / {result.total_marks}</div>
            <div className="text-sm">Percentage: {result.percentage ?? '-'}%</div>
            <div className="space-y-2 pt-2">
              {result.answers?.map((a, i) => (
                <div key={i} className="border rounded p-2 text-sm">
                  <div className="font-medium">Q{a.question_number}. {a.question_text}</div>
                  {a.selected_option ? <div>Your option: {a.selected_option}</div> : null}
                  {a.text_answer ? <div>Your answer: {a.text_answer}</div> : null}
                  {a.correct_option ? <div>Correct option: {a.correct_option}</div> : null}
                  <div>Marks: {a.marks_awarded ?? '-'}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <h2 className="text-2xl font-bold">Tests</h2>
      <select className="border rounded px-3 py-2" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
        {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {loading ? (
        <div className="text-center py-10"><Loader2 className="inline animate-spin" /></div>
      ) : (
        <div className="space-y-2">
          {tests.map((t) => (
            <div key={t.id} className="border rounded-lg p-3 flex justify-between items-center">
              <div>
                <div className="font-medium">{t.title}</div>
                <div className="text-xs text-surface-500">
                  {t.test_type.toUpperCase()} | {t.delivery_mode} | {t.time_limit_minutes} min | {t.total_marks} marks
                </div>
              </div>
              <button className="px-3 py-1 rounded border text-sm" onClick={() => openTest(t)}>Open</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

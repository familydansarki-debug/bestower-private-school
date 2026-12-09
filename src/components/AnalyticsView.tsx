import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Printer, Search, Trash2 } from 'lucide-react';
import { SCHOOL_LOGO_URL, SUBJECTS } from '../data/curriculum';
import { CBTAttemptRecord, SubjectId } from '../types/study';

interface AnalyticsViewProps {
  isSignedIn: boolean;
  isTeacherOrAdmin: boolean;
  examHistory: CBTAttemptRecord[];
  schoolAttempts: CBTAttemptRecord[];
  studyMinutes: number;
  onViewAttempt: (attemptId: string) => void;
  onClearHistory: () => void;
  onLaunchCBT: () => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  isSignedIn,
  isTeacherOrAdmin,
  examHistory,
  schoolAttempts,
  studyMinutes,
  onViewAttempt,
  onClearHistory,
  onLaunchCBT,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [activeTab, setActiveTab] = useState<'mine' | 'gradebook'>('mine');
  const [gradebookSearch, setGradebookSearch] = useState('');

  const summary = useMemo(() => {
    if (examHistory.length === 0) {
      return {
        avgScore: null as number | null,
        bestScore: null as number | null,
        totalAnswered: 0,
        totalCorrect: 0,
      };
    }
    const scores = examHistory.map((h) => h.scorePercent);
    const totalQ = examHistory.reduce((acc, h) => acc + h.totalQuestions, 0);
    const totalCorrect = examHistory.reduce((acc, h) => acc + h.correctCount, 0);
    return {
      avgScore: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      bestScore: Math.max(...scores),
      totalAnswered: totalQ,
      totalCorrect,
    };
  }, [examHistory]);

  const subjectPerformance = useMemo(() => {
    const map = new Map<SubjectId, { attempted: number; correct: number }>();
    for (const s of SUBJECTS) {
      map.set(s.id, { attempted: 0, correct: 0 });
    }
    for (const attempt of examHistory) {
      for (const res of attempt.results) {
        const entry = map.get(res.subjectId);
        if (entry) {
          entry.attempted += 1;
          if (res.selectedOption === res.correctIndex) entry.correct += 1;
        }
      }
    }
    return SUBJECTS.map((s) => {
      const data = map.get(s.id)!;
      const accuracy =
        data.attempted > 0 ? Math.round((data.correct / data.attempted) * 100) : null;
      return {
        subject: s,
        attempted: data.attempted,
        correct: data.correct,
        accuracy,
      };
    });
  }, [examHistory]);

  const trendAttempts = useMemo(
    () => [...examHistory].slice(0, 12).reverse(),
    [examHistory]
  );

  const filteredGradebook = useMemo(() => {
    const q = gradebookSearch.trim().toLowerCase();
    if (!q) return schoolAttempts;
    return schoolAttempts.filter(
      (item) =>
        (item.studentName ?? '').toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q)
    );
  }, [schoolAttempts, gradebookSearch]);

  const gradebookAvg = useMemo(() => {
    if (schoolAttempts.length === 0) return null;
    return Math.round(
      schoolAttempts.reduce((acc, item) => acc + item.scorePercent, 0) / schoolAttempts.length
    );
  }, [schoolAttempts]);

  const gradebookPassRate = useMemo(() => {
    if (schoolAttempts.length === 0) return null;
    const passed = schoolAttempts.filter((item) => item.scorePercent >= 50).length;
    return Math.round((passed / schoolAttempts.length) * 100);
  }, [schoolAttempts]);

  const handleExportGradebookCsv = () => {
    const escapeCsv = (val: string | number) => {
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };
    const headers = [
      'Student Name',
      'Assessment',
      'Mode',
      'Correct',
      'Total Questions',
      'Score (%)',
      'Duration (Seconds)',
      'Date',
    ];
    const rows = filteredGradebook.map((item) => [
      escapeCsv(item.studentName || 'Student'),
      escapeCsv(item.title),
      escapeCsv(item.mode === 'exam' ? 'Strict CBT' : 'Guided Practice'),
      item.correctCount,
      item.totalQuestions,
      item.scorePercent,
      item.durationSeconds,
      escapeCsv(new Date(item.completedAt).toLocaleString()),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bestowe-gradebook-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-200 pb-5 print:hidden">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            CBT Analytics &amp; History
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isTeacherOrAdmin
              ? 'Review personal test results or inspect the BESTOWE PRIVATE SCHOOLS student gradebook.'
              : 'Track exam score progression, subject accuracy, and review past CBT sittings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isTeacherOrAdmin && (
            <div className="inline-flex p-1 bg-sky-100/80 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('mine')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeTab === 'mine' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                }`}
              >
                My Results
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('gradebook')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeTab === 'gradebook' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                }`}
              >
                Student Gradebook ({schoolAttempts.length})
              </button>
            </div>
          )}

          {!isSignedIn && examHistory.length > 0 && activeTab === 'mine' && (
            <div>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 border border-sky-200 bg-white rounded-lg hover:text-red-700 hover:border-red-200 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Exam History</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                    }}
                    className="px-3 py-1.5 bg-red-700 text-white text-xs font-medium rounded-lg hover:bg-red-800 cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isTeacherOrAdmin && activeTab === 'gradebook' ? (
        <div className="space-y-6">
          {/* Print-Only BESTOWE Official Gradebook Letterhead */}
          <div className="hidden print:flex items-center justify-between gap-4 border-b-2 border-sky-700 pb-4">
            <div className="flex items-center gap-3">
              <img
                src={SCHOOL_LOGO_URL}
                alt="BESTOWE PRIVATE SCHOOLS crest"
                className="h-14 w-auto object-contain"
              />
              <div>
                <p className="font-display text-lg font-bold text-sky-900">
                  BESTOWE PRIVATE SCHOOLS
                </p>
                <p className="text-xs font-medium text-slate-700">
                  Nursery · Primary · Secondary · &ldquo;Educating the Whole Child for a Brighter Future&rdquo;
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600">
              <p className="font-semibold text-slate-900">Official CBT Gradebook Sheet</p>
              <p>Generated {new Date().toLocaleDateString()}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Total Submissions</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {schoolAttempts.length}
              </p>
            </div>
            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">School Average Score</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-sky-700 tabular-nums">
                {gradebookAvg !== null ? `${gradebookAvg}%` : '—'}
              </p>
            </div>
            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Pass Rate (≥50%)</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
                {gradebookPassRate !== null ? `${gradebookPassRate}%` : '—'}
              </p>
            </div>
            <div className="bg-white border border-sky-200 rounded-xl p-5 print:hidden">
              <span className="text-xs text-slate-500">Active Exam Filter</span>
              <div className="relative mt-2">
                <Search
                  className="w-4 h-4 text-sky-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={gradebookSearch}
                  onChange={(e) => setGradebookSearch(e.target.value)}
                  placeholder="Filter student or exam..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-sky-200 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          <section className="bg-white border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-sky-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                BESTOWE PRIVATE SCHOOLS · Student Gradebook
              </h2>
              {filteredGradebook.length > 0 && (
                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportGradebookCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                </div>
              )}
            </div>

            {filteredGradebook.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No student CBT submissions match your filter yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-sky-50/70 border-b border-sky-200 text-xs text-slate-600">
                      <th className="px-6 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium">Assessment</th>
                      <th className="px-4 py-3 font-medium">Mode</th>
                      <th className="px-4 py-3 font-medium text-right">Correct</th>
                      <th className="px-4 py-3 font-medium text-right">Score</th>
                      <th className="px-4 py-3 font-medium text-right">Duration</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-6 py-3 font-medium text-right print:hidden">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {filteredGradebook.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 font-medium text-slate-900">
                          {item.studentName || 'Student'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{item.title}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {item.mode === 'exam' ? 'Strict CBT' : 'Guided Practice'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700">
                          {item.correctCount}/{item.totalQuestions}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                            item.scorePercent >= 70
                              ? 'text-emerald-700'
                              : item.scorePercent >= 50
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {item.scorePercent}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600">
                          {Math.floor(item.durationSeconds / 60)}m{' '}
                          {String(item.durationSeconds % 60).padStart(2, '0')}s
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {new Date(item.completedAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-3.5 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => onViewAttempt(item.id)}
                            className="text-xs font-medium text-sky-700 hover:text-sky-900 underline underline-offset-4 cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
          {/* 4 Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Completed CBTs</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {examHistory.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {studyMinutes}m total study time
              </p>
            </div>

            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Average Score</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {summary.avgScore !== null ? `${summary.avgScore}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Across all sittings</p>
            </div>

            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Highest Score</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
                {summary.bestScore !== null ? `${summary.bestScore}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Personal best</p>
            </div>

            <div className="bg-white border border-sky-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">Questions Answered</span>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {summary.totalCorrect} / {summary.totalAnswered}
              </p>
              <p className="mt-1 text-xs text-slate-500">Cumulative items</p>
            </div>
          </div>

          {examHistory.length === 0 ? (
            <div className="bg-white border border-sky-200 rounded-xl p-12 text-center space-y-4">
              <BarChart3 className="w-10 h-10 text-sky-500 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  No CBT exam records yet
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Complete a timed CBT exam or guided practice test to populate your score trend and subject accuracy breakdown.
                </p>
              </div>
              <button
                type="button"
                onClick={onLaunchCBT}
                className="px-5 py-2.5 bg-sky-600 text-white text-sm font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
              >
                Start Your First CBT Exam
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Score Trend Chart (SVG) */}
              <section className="lg:col-span-7 bg-white border border-sky-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Score Trajectory
                  </h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Last {trendAttempts.length} attempt{trendAttempts.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 600 220"
                    className="w-full h-56"
                    role="img"
                    aria-label="Line chart of CBT exam percentage scores"
                  >
                    {[0, 25, 50, 75, 100].map((val) => {
                      const y = 185 - (val / 100) * 155;
                      return (
                        <g key={val}>
                          <line
                            x1="46"
                            y1={y}
                            x2="580"
                            y2={y}
                            stroke={val === 50 ? '#cbd5e1' : '#f1f5f9'}
                            strokeWidth="1"
                            strokeDasharray={val === 50 ? '4 4' : undefined}
                          />
                          <text
                            x="38"
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 text-[10px] font-mono"
                          >
                            {val}%
                          </text>
                        </g>
                      );
                    })}

                    {trendAttempts.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#0369a1"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={trendAttempts
                          .map((a, idx) => {
                            const x =
                              56 + (idx / Math.max(1, trendAttempts.length - 1)) * 510;
                            const y = 185 - (a.scorePercent / 100) * 155;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    )}

                    {trendAttempts.map((a, idx) => {
                      const x =
                        trendAttempts.length === 1
                          ? 310
                          : 56 + (idx / (trendAttempts.length - 1)) * 510;
                      const y = 185 - (a.scorePercent / 100) * 155;
                      return (
                        <g key={a.id}>
                          <circle cx={x} cy={y} r="5" fill="#0369a1" stroke="#ffffff" strokeWidth="2" />
                          <text
                            x={x}
                            y={y - 10}
                            textAnchor="middle"
                            className="fill-slate-800 text-[10px] font-mono font-semibold"
                          >
                            {a.scorePercent}%
                          </text>
                          <text
                            x={x}
                            y="206"
                            textAnchor="middle"
                            className="fill-slate-400 text-[10px] font-mono"
                          >
                            #{idx + 1}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </section>

              {/* Subject Accuracy Table */}
              <section className="lg:col-span-5 bg-white border border-sky-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Subject Accuracy
                </h2>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-sky-200 text-xs text-slate-500">
                        <th className="py-2 font-medium">Subject</th>
                        <th className="py-2 font-medium text-right">Score</th>
                        <th className="py-2 font-medium text-right">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100 tabular-nums">
                      {subjectPerformance.map((row) => (
                        <tr key={row.subject.id}>
                          <td className="py-3 font-medium text-slate-800">{row.subject.name}</td>
                          <td className="py-3 text-right font-mono text-xs text-slate-600">
                            {row.attempted > 0 ? `${row.correct}/${row.attempted}` : '—'}
                          </td>
                          <td className="py-3 text-right font-mono text-xs font-semibold text-sky-800">
                            {row.accuracy !== null ? `${row.accuracy}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Full Exam History Log */}
              <section className="lg:col-span-12 bg-white border border-sky-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-sky-200">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Completed CBT Sittings
                  </h2>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-sky-50/70 border-b border-sky-200 text-xs text-slate-600">
                        <th className="px-6 py-3 font-medium">Assessment</th>
                        <th className="px-4 py-3 font-medium">Mode</th>
                        <th className="px-4 py-3 font-medium text-right">Correct</th>
                        <th className="px-4 py-3 font-medium text-right">Score</th>
                        <th className="px-4 py-3 font-medium text-right">Duration</th>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-6 py-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {examHistory.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-3.5 font-medium text-slate-900">{item.title}</td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {item.mode === 'exam' ? 'Strict CBT' : 'Guided Practice'}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700">
                            {item.correctCount}/{item.totalQuestions}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                              item.scorePercent >= 70
                                ? 'text-emerald-700'
                                : item.scorePercent >= 50
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {item.scorePercent}%
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600">
                            {Math.floor(item.durationSeconds / 60)}m{' '}
                            {String(item.durationSeconds % 60).padStart(2, '0')}s
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-500">
                            {new Date(item.completedAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => onViewAttempt(item.id)}
                              className="text-xs font-medium text-sky-700 hover:text-sky-900 underline underline-offset-4 cursor-pointer"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};

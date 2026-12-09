import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Layers,
  MinusCircle,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { SCHOOL_LOGO_URL, SUBJECTS } from '../data/curriculum';
import { CBTAttemptQuestionResult, CBTAttemptRecord, SubjectId } from '../types/study';

interface ExamResultReviewProps {
  attempt: CBTAttemptRecord;
  onBack: () => void;
  onRetake: () => void;
  onConvertMissedToFlashcards: (missed: CBTAttemptQuestionResult[]) => number;
  onGoToStudyFlashcards: () => void;
}

type ReviewFilter = 'all' | 'incorrect' | 'flagged' | 'correct';

export const ExamResultReview: React.FC<ExamResultReviewProps> = ({
  attempt,
  onBack,
  onRetake,
  onConvertMissedToFlashcards,
  onGoToStudyFlashcards,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [flashcardBanner, setFlashcardBanner] = useState<string | null>(null);

  const missedItems = useMemo(
    () => attempt.results.filter((r) => r.selectedOption !== r.correctIndex),
    [attempt.results]
  );

  const filteredResults = useMemo(() => {
    return attempt.results.filter((r) => {
      if (filter === 'incorrect') return r.selectedOption !== r.correctIndex;
      if (filter === 'correct') return r.selectedOption === r.correctIndex;
      if (filter === 'flagged') return r.markedForReview;
      return true;
    });
  }, [attempt.results, filter]);

  // Topic breakdown
  const topicStats = useMemo(() => {
    const map = new Map<string, { topic: string; subjectId: SubjectId; correct: number; total: number }>();
    for (const r of attempt.results) {
      const key = `${r.subjectId}::${r.topic}`;
      const existing = map.get(key) ?? {
        topic: r.topic,
        subjectId: r.subjectId,
        correct: 0,
        total: 0,
      };
      existing.total += 1;
      if (r.selectedOption === r.correctIndex) existing.correct += 1;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [attempt.results]);

  const subjectName = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)?.shortName ?? id;

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  };

  const handleGenerateFlashcards = () => {
    const count = onConvertMissedToFlashcards(missedItems);
    if (count > 0) {
      setFlashcardBanner(`Added ${count} missed question${count > 1 ? 's' : ''} to your Flashcard Deck.`);
    } else {
      setFlashcardBanner('All missed questions are already saved in your Flashcard Deck.');
    }
  };

  const gradeLabel =
    attempt.scorePercent >= 80
      ? 'Distinction'
      : attempt.scorePercent >= 65
      ? 'Proficient'
      : attempt.scorePercent >= 50
      ? 'Passing'
      : 'Needs Review';

  return (
    <div className="space-y-8">
      {/* Official Print-Only School Result Slip Letterhead */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-sky-700 pb-4 mb-6">
        <div className="flex items-center gap-4">
          <img
            src={SCHOOL_LOGO_URL}
            alt="BESTOWE PRIVATE SCHOOLS logo"
            className="h-16 w-auto object-contain"
          />
          <div>
            <p className="font-display text-lg font-bold text-slate-900">
              BESTOWE PRIVATE SCHOOLS
            </p>
            <p className="text-xs font-semibold text-sky-800">
              NURSERY · PRIMARY · SECONDARY
            </p>
            <p className="text-xs italic text-slate-600">
              Educating the Whole Child for a Brighter Future
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-slate-600">
          <p className="font-semibold text-slate-900">Official CBT Result Slip</p>
          {attempt.studentName && <p>Student: {attempt.studentName}</p>}
          <p>{new Date(attempt.completedAt).toLocaleDateString()}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-200 pb-5">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 mb-2 cursor-pointer print:hidden"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            {attempt.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {attempt.studentName ? `${attempt.studentName} · ` : ''}
            {attempt.mode === 'exam' ? 'Strict CBT Exam' : 'Guided Practice'}
            {' · '}
            Completed {new Date(attempt.completedAt).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
            <span>Print Result Slip</span>
          </button>
          {missedItems.length > 0 && (
            <button
              type="button"
              onClick={handleGenerateFlashcards}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
              <span>Turn {missedItems.length} Missed into Flashcards</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Configure New CBT</span>
          </button>
        </div>
      </div>

      {flashcardBanner && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-sky-900 font-medium">{flashcardBanner}</p>
          <button
            type="button"
            onClick={onGoToStudyFlashcards}
            className="text-xs font-semibold text-sky-800 underline underline-offset-4 hover:text-sky-950 cursor-pointer"
          >
            Open Flashcards in Study Hub
          </button>
        </div>
      )}

      {/* 4-Column Score Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <span className="text-xs text-slate-500">Final Score</span>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {attempt.scorePercent}%
          </p>
          <p className="mt-1 text-xs font-medium text-slate-600">{gradeLabel}</p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <span className="text-xs text-slate-500">Correct Answers</span>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
            {attempt.correctCount} / {attempt.totalQuestions}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {attempt.incorrectCount} incorrect · {attempt.unansweredCount} skipped
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <span className="text-xs text-slate-500">Time Elapsed</span>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {formatDuration(attempt.durationSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            of {Math.round(attempt.allocatedSeconds / 60)}m allocated
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <span className="text-xs text-slate-500">Pace per Question</span>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {attempt.totalQuestions > 0
              ? `${Math.round(attempt.durationSeconds / attempt.totalQuestions)}s`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Average response speed</p>
        </div>
      </div>

      {/* Topic Performance Breakdown */}
      <section className="bg-white border border-sky-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Performance by Topic
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {topicStats.map((item) => {
            const pct = Math.round((item.correct / item.total) * 100);
            return (
              <div key={`${item.subjectId}-${item.topic}`} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">
                    {subjectName(item.subjectId)} · {item.topic}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {item.correct}/{item.total} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      pct >= 70 ? 'bg-emerald-600' : pct >= 50 ? 'bg-amber-500' : 'bg-red-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Question-by-Question Answer Review */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Detailed Question Review
          </h2>

          <div className="inline-flex items-center p-1 bg-sky-100/80 rounded-lg">
            {(
              [
                { id: 'all', label: `All (${attempt.results.length})` },
                { id: 'incorrect', label: `Missed (${missedItems.length})` },
                {
                  id: 'flagged',
                  label: `Flagged (${attempt.results.filter((r) => r.markedForReview).length})`,
                },
                { id: 'correct', label: `Correct (${attempt.correctCount})` },
              ] as { id: ReviewFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-sky-800 hover:text-sky-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredResults.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No questions match this review filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredResults.map((item) => {
              const originalNumber = attempt.results.findIndex((r) => r.questionId === item.questionId) + 1;
              const isCorrect = item.selectedOption === item.correctIndex;
              const isUnanswered = item.selectedOption === null;
              const letters = ['A', 'B', 'C', 'D'];

              return (
                <article
                  key={item.questionId}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 tabular-nums">
                      Question {originalNumber} · {subjectName(item.subjectId)} · {item.topic} · {item.difficulty}
                    </span>
                    <div className="flex items-center gap-3">
                      {item.markedForReview && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          Flagged
                        </span>
                      )}
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Correct
                        </span>
                      ) : isUnanswered ? (
                        <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                          <MinusCircle className="w-4 h-4" aria-hidden="true" />
                          Unanswered
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          Incorrect
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-base font-medium text-slate-900 leading-relaxed">
                    {item.prompt}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {item.options.map((opt, idx) => {
                      const isCorrectOpt = idx === item.correctIndex;
                      const isUserSelected = idx === item.selectedOption;

                      let style = 'bg-white border-slate-200 text-slate-700';
                      if (isCorrectOpt) {
                        style = 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium';
                      } else if (isUserSelected && !isCorrectOpt) {
                        style = 'bg-red-50 border-red-300 text-red-950';
                      }

                      return (
                        <div
                          key={idx}
                          className={`px-3.5 py-2.5 rounded-lg border text-sm flex items-start gap-2.5 ${style}`}
                        >
                          <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                            {letters[idx]}.
                          </span>
                          <span className="flex-1">{opt}</span>
                          {isCorrectOpt && (
                            <span className="text-xs font-medium text-emerald-800 shrink-0">
                              Correct Answer
                            </span>
                          )}
                          {isUserSelected && !isCorrectOpt && (
                            <span className="text-xs font-medium text-red-800 shrink-0">
                              Your Answer
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-100 text-sm text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">Explanation: </span>
                    {item.explanation}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

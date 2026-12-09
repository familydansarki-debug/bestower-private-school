import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Play,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { ACADEMIC_SECTIONS, SUBJECTS } from '../data/curriculum';
import {
  AcademicSectionId,
  AssignedExam,
  CBTAttemptQuestionResult,
  CBTAttemptRecord,
  CBTExamConfig,
  CBTMode,
  CBTPreparedQuestion,
  CBTQuestion,
  CBTQuestionState,
  QuestionDifficulty,
  SubjectId,
} from '../types/study';
import { ExamResultReview } from './ExamResultReview';
import { ScientificCalculator } from './ScientificCalculator';

interface CBTExamViewProps {
  allQuestions: CBTQuestion[];
  assignedExams?: AssignedExam[];
  examHistory?: CBTAttemptRecord[];
  isTeacherOrAdmin?: boolean;
  initialSection?: AcademicSectionId | 'all';
  preselectedSubject?: SubjectId;
  activeAssignedExam: AssignedExam | null;
  onSelectAssignedExam?: (exam: AssignedExam) => void;
  onClearAssignedExam: () => void;
  activeReviewAttempt: CBTAttemptRecord | null;
  onClearReviewAttempt: () => void;
  onCompleteAttempt: (attempt: CBTAttemptRecord) => void;
  onConvertMissedToFlashcards: (missed: CBTAttemptQuestionResult[]) => number;
  onGoToStudyFlashcards: () => void;
  onExamActiveChange: (isActive: boolean) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function prepareQuestions(pool: CBTQuestion[], config: CBTExamConfig): CBTPreparedQuestion[] {
  const ordered = config.shuffleQuestions ? shuffleArray(pool) : [...pool];
  const sliced = ordered.slice(0, config.questionCount);

  return sliced.map((q) => {
    if (!config.shuffleOptions) {
      return {
        ...q,
        originalCorrectIndex: q.correctIndex,
      };
    }
    const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    const mixed = shuffleArray(indexed);
    const newCorrectIdx = mixed.findIndex((o) => o.isCorrect);
    return {
      ...q,
      options: [mixed[0].text, mixed[1].text, mixed[2].text, mixed[3].text] as [
        string,
        string,
        string,
        string,
      ],
      correctIndex: newCorrectIdx,
      originalCorrectIndex: q.correctIndex,
    };
  });
}

export const CBTExamView: React.FC<CBTExamViewProps> = ({
  allQuestions,
  assignedExams = [],
  examHistory = [],
  isTeacherOrAdmin = false,
  initialSection = 'all',
  preselectedSubject,
  activeAssignedExam,
  onSelectAssignedExam,
  onClearAssignedExam,
  activeReviewAttempt,
  onClearReviewAttempt,
  onCompleteAttempt,
  onConvertMissedToFlashcards,
  onGoToStudyFlashcards,
  onExamActiveChange,
}) => {
  // Setup Configuration State
  const [sectionFilter, setSectionFilter] = useState<AcademicSectionId | 'all'>(initialSection);
  const [selectedSubjects, setSelectedSubjects] = useState<SubjectId[]>(
    preselectedSubject ? [preselectedSubject] : ['mathematics']
  );
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | QuestionDifficulty>('All');
  const [mode, setMode] = useState<CBTMode>('exam');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(true);
  const [customTitle, setCustomTitle] = useState<string>('');

  // Sync preselectedSubject & initialSection
  useEffect(() => {
    setSectionFilter(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (preselectedSubject) {
      setSelectedSubjects([preselectedSubject]);
    }
  }, [preselectedSubject]);

  // Active Live Exam State
  const [examQuestions, setExamQuestions] = useState<CBTPreparedQuestion[] | null>(null);
  const [questionStates, setQuestionStates] = useState<CBTQuestionState[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [allocatedSeconds, setAllocatedSeconds] = useState(0);
  const [examTitle, setExamTitle] = useState('');
  const [examMode, setExamMode] = useState<CBTMode>('exam');
  const [runningAssignedExamId, setRunningAssignedExamId] = useState<string | undefined>(undefined);
  const [showCalculator, setShowCalculator] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [justFinishedAttempt, setJustFinishedAttempt] = useState<CBTAttemptRecord | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const hasSubmittedRef = useRef(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    stopSpeech();
  }, [currentIdx, examQuestions, stopSpeech]);

  const matchingPool = useMemo(() => {
    return allQuestions.filter((q) => {
      if (sectionFilter !== 'all' && (q.academicSection ?? 'secondary') !== sectionFilter) {
        return false;
      }
      if (!selectedSubjects.includes(q.subjectId)) return false;
      if (difficultyFilter !== 'All' && q.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [allQuestions, sectionFilter, selectedSubjects, difficultyFilter]);

  const effectiveCount = Math.min(questionCount, matchingPool.length);

  const defaultExamTitle = useMemo(() => {
    if (selectedSubjects.length === 0) return 'CBT Practice Exam';
    if (selectedSubjects.length === 1) {
      const name = SUBJECTS.find((s) => s.id === selectedSubjects[0])?.name ?? 'Subject';
      return `${name} CBT Assessment`;
    }
    if (selectedSubjects.length === SUBJECTS.length) return 'Comprehensive Multi-Subject CBT';
    return `${selectedSubjects.length}-Subject Combined CBT`;
  }, [selectedSubjects]);

  // Report live exam active state to parent shell
  useEffect(() => {
    onExamActiveChange(examQuestions !== null);
    return () => onExamActiveChange(false);
  }, [examQuestions, onExamActiveChange]);

  const toggleSubject = (id: SubjectId) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const finalizeExam = useCallback(() => {
    if (!examQuestions || hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    const results: CBTAttemptQuestionResult[] = examQuestions.map((q, idx) => ({
      questionId: q.id,
      subjectId: q.subjectId,
      topic: q.topic,
      difficulty: q.difficulty,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      selectedOption: questionStates[idx]?.selectedOption ?? null,
      markedForReview: questionStates[idx]?.markedForReview ?? false,
      explanation: q.explanation,
    }));

    const correctCount = results.filter((r) => r.selectedOption === r.correctIndex).length;
    const unansweredCount = results.filter((r) => r.selectedOption === null).length;
    const incorrectCount = results.length - correctCount - unansweredCount;
    const scorePercent =
      results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0;
    const elapsed = Math.max(1, allocatedSeconds - secondsRemaining);

    const record: CBTAttemptRecord = {
      id: `cbt-${Date.now()}`,
      assignedExamId: runningAssignedExamId,
      title: examTitle,
      mode: examMode,
      subjectIds: Array.from(new Set(examQuestions.map((q) => q.subjectId))),
      completedAt: new Date().toISOString(),
      durationSeconds: elapsed,
      allocatedSeconds,
      totalQuestions: results.length,
      correctCount,
      incorrectCount,
      unansweredCount,
      scorePercent,
      results,
    };

    onCompleteAttempt(record);
    onClearAssignedExam();
    setRunningAssignedExamId(undefined);
    setShowSubmitModal(false);
    setExamQuestions(null);
    setJustFinishedAttempt(record);
  }, [
    examQuestions,
    questionStates,
    allocatedSeconds,
    secondsRemaining,
    examTitle,
    examMode,
    runningAssignedExamId,
    onCompleteAttempt,
    onClearAssignedExam,
  ]);

  // Live Exam Countdown Timer
  useEffect(() => {
    if (!examQuestions) return;
    const timerId = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [examQuestions]);

  // Auto-submit when timer hits zero
  useEffect(() => {
    if (examQuestions && secondsRemaining === 0 && !hasSubmittedRef.current) {
      finalizeExam();
    }
  }, [examQuestions, secondsRemaining, finalizeExam]);

  const startExam = () => {
    if (matchingPool.length === 0) return;
    hasSubmittedRef.current = false;
    const config: CBTExamConfig = {
      title: customTitle.trim() || defaultExamTitle,
      subjectIds: selectedSubjects,
      difficultyFilter,
      questionCount: effectiveCount,
      durationMinutes,
      mode,
      shuffleQuestions,
      shuffleOptions,
    };
    const prepared = prepareQuestions(matchingPool, config);
    const totalSecs = Math.max(60, durationMinutes * 60);

    setJustFinishedAttempt(null);
    onClearReviewAttempt();
    setRunningAssignedExamId(undefined);
    setExamTitle(config.title);
    setExamMode(config.mode);
    setExamQuestions(prepared);
    setQuestionStates(
      prepared.map((_, idx) => ({
        selectedOption: null,
        markedForReview: false,
        visited: idx === 0,
        checkedInPractice: false,
      }))
    );
    setCurrentIdx(0);
    setAllocatedSeconds(totalSecs);
    setSecondsRemaining(totalSecs);
    setShowCalculator(false);
    setShowSubmitModal(false);
  };

  const startAssignedExam = (exam: AssignedExam) => {
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const resolvedQuestions = exam.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is CBTQuestion => Boolean(q));
    if (resolvedQuestions.length === 0) return;

    hasSubmittedRef.current = false;
    const prepared = prepareQuestions(resolvedQuestions, {
      title: exam.title,
      subjectIds: exam.subjectIds,
      difficultyFilter: 'All',
      questionCount: resolvedQuestions.length,
      durationMinutes: exam.durationMinutes,
      mode: exam.mode,
      shuffleQuestions: false,
      shuffleOptions: true,
    });
    const totalSecs = Math.max(60, exam.durationMinutes * 60);

    setJustFinishedAttempt(null);
    onClearReviewAttempt();
    setRunningAssignedExamId(exam.id);
    setExamTitle(exam.title);
    setExamMode(exam.mode);
    setExamQuestions(prepared);
    setQuestionStates(
      prepared.map((_, idx) => ({
        selectedOption: null,
        markedForReview: false,
        visited: idx === 0,
        checkedInPractice: false,
      }))
    );
    setCurrentIdx(0);
    setAllocatedSeconds(totalSecs);
    setSecondsRemaining(totalSecs);
    setShowCalculator(false);
    setShowSubmitModal(false);
  };

  const goToQuestion = useCallback((index: number) => {
    setCurrentIdx(index);
    setQuestionStates((prev) =>
      prev.map((st, idx) => (idx === index ? { ...st, visited: true } : st))
    );
  }, []);

  const selectOption = useCallback(
    (optionIndex: number) => {
      setQuestionStates((prev) =>
        prev.map((st, idx) =>
          idx === currentIdx
            ? {
                ...st,
                selectedOption: optionIndex,
                visited: true,
              }
            : st
        )
      );
    },
    [currentIdx]
  );

  const clearSelection = () => {
    setQuestionStates((prev) =>
      prev.map((st, idx) =>
        idx === currentIdx
          ? { ...st, selectedOption: null, checkedInPractice: false }
          : st
      )
    );
  };

  const toggleFlag = useCallback(() => {
    setQuestionStates((prev) =>
      prev.map((st, idx) =>
        idx === currentIdx ? { ...st, markedForReview: !st.markedForReview } : st
      )
    );
  }, [currentIdx]);

  const checkCurrentInPractice = () => {
    setQuestionStates((prev) =>
      prev.map((st, idx) =>
        idx === currentIdx ? { ...st, checkedInPractice: true } : st
      )
    );
  };

  // Keyboard shortcuts during live CBT exam
  useEffect(() => {
    if (!examQuestions || showSubmitModal) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      if (key === 'a' || key === '1') selectOption(0);
      else if (key === 'b' || key === '2') selectOption(1);
      else if (key === 'c' || key === '3') selectOption(2);
      else if (key === 'd' || key === '4') selectOption(3);
      else if (key === 'm') toggleFlag();
      else if (e.key === 'ArrowRight' && currentIdx < examQuestions.length - 1) {
        goToQuestion(currentIdx + 1);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        goToQuestion(currentIdx - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [examQuestions, showSubmitModal, currentIdx, selectOption, toggleFlag, goToQuestion]);

  // If reviewing a specific attempt (either just completed or selected from history)
  const reviewAttempt = activeReviewAttempt ?? justFinishedAttempt;
  if (reviewAttempt && !examQuestions) {
    return (
      <ExamResultReview
        attempt={reviewAttempt}
        onBack={() => {
          setJustFinishedAttempt(null);
          onClearReviewAttempt();
        }}
        onRetake={() => {
          setJustFinishedAttempt(null);
          onClearReviewAttempt();
        }}
        onConvertMissedToFlashcards={onConvertMissedToFlashcards}
        onGoToStudyFlashcards={onGoToStudyFlashcards}
      />
    );
  }

  // LIVE CBT EXAM INTERFACE
  if (examQuestions) {
    const currentQ = examQuestions[currentIdx];
    const currentState = questionStates[currentIdx];
    const letters = ['A', 'B', 'C', 'D'];

    const answeredCount = questionStates.filter((s) => s.selectedOption !== null).length;
    const markedCount = questionStates.filter((s) => s.markedForReview).length;
    const unansweredCount = examQuestions.length - answeredCount;

    const minsLeft = Math.floor(secondsRemaining / 60);
    const secsLeft = secondsRemaining % 60;
    const timerDisplay = `${String(minsLeft).padStart(2, '0')}:${String(secsLeft).padStart(2, '0')}`;
    const isTimeCritical = secondsRemaining <= 60;
    const isTimeLow = !isTimeCritical && secondsRemaining <= Math.min(300, allocatedSeconds * 0.2);

    const subjectLabel = SUBJECTS.find((s) => s.id === currentQ.subjectId)?.name ?? currentQ.subjectId;

    return (
      <div className="space-y-6">
        {/* Focused CBT Console Header */}
        <div className="bg-white border border-sky-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
              {examTitle}
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              Question {currentIdx + 1} of {examQuestions.length}
              {' · '}
              {examMode === 'exam' ? 'Strict Timed CBT' : 'Guided Practice Mode'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Live Countdown Timer */}
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                isTimeCritical
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : isTimeLow
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
              aria-live="polite"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>{timerDisplay}</span>
              {isTimeCritical && <span className="text-xs font-sans font-semibold">Time Critical</span>}
              {isTimeLow && <span className="text-xs font-sans font-semibold">Time Low</span>}
            </div>

            <button
              type="button"
              onClick={() => setShowCalculator((c) => !c)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                showCalculator
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-sky-800 border-sky-300 hover:bg-sky-50'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calculator</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              End &amp; Submit
            </button>
          </div>
        </div>

        {/* Two-Zone CBT Workspace: Question Area (Left 8 cols) + Palette/Calculator (Right 4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Stage */}
          <div className="lg:col-span-8 bg-white border border-sky-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800">
                  Q{String(currentIdx + 1).padStart(2, '0')}
                </span>
                {' · '}
                <span>{subjectLabel}</span>
                {' · '}
                <span>{currentQ.topic}</span>
                {' · '}
                <span>{currentQ.difficulty}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canSpeak && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeaking) {
                        stopSpeech();
                        return;
                      }
                      const spokenText = `${currentQ.prompt}. Option A: ${currentQ.options[0]}. Option B: ${currentQ.options[1]}. Option C: ${currentQ.options[2]}. Option D: ${currentQ.options[3]}.`;
                      const utterance = new SpeechSynthesisUtterance(spokenText);
                      utterance.rate = 0.95;
                      utterance.onend = () => setIsSpeaking(false);
                      utterance.onerror = () => setIsSpeaking(false);
                      window.speechSynthesis.cancel();
                      setIsSpeaking(true);
                      window.speechSynthesis.speak(utterance);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      isSpeaking
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-white border-sky-200 text-sky-800 hover:bg-sky-50'
                    }`}
                  >
                    {isSpeaking ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleFlag}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    currentState.markedForReview
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{currentState.markedForReview ? 'Flagged for Review' : 'Flag for Review'}</span>
                </button>
              </div>
            </div>

            {/* Question Stem */}
            <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
              {currentQ.prompt}
            </p>

            {/* Answer Options */}
            <div className="space-y-3" role="radiogroup" aria-label={`Options for question ${currentIdx + 1}`}>
              {currentQ.options.map((optText, idx) => {
                const isSelected = currentState.selectedOption === idx;
                const isRevealed = examMode === 'practice' && currentState.checkedInPractice;
                const isCorrectOpt = idx === currentQ.correctIndex;

                let optClass =
                  'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50/70';
                if (isRevealed) {
                  if (isCorrectOpt) {
                    optClass = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-medium';
                  } else if (isSelected && !isCorrectOpt) {
                    optClass = 'bg-red-50 border-red-300 text-red-950';
                  }
                } else if (isSelected) {
                  optClass = 'bg-sky-50 border-sky-600 ring-1 ring-sky-600/20 text-slate-950 font-medium';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => selectOption(idx)}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer ${optClass}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {letters[idx]}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed flex-1">{optText}</span>
                    {isRevealed && isCorrectOpt && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" aria-hidden="true" />
                    )}
                    {isRevealed && isSelected && !isCorrectOpt && (
                      <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-1" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Practice Mode Immediate Explanation */}
            {examMode === 'practice' && currentState.checkedInPractice && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900">
                  {currentState.selectedOption === currentQ.correctIndex
                    ? 'Correct Answer'
                    : `Incorrect — Correct Option is ${letters[currentQ.correctIndex]}`}
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">{currentQ.explanation}</p>
              </div>
            )}

            {/* Question Controls Footer */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentState.selectedOption === null}
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>

                {examMode === 'practice' && (
                  <button
                    type="button"
                    disabled={currentState.selectedOption === null}
                    onClick={checkCurrentInPractice}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Check Answer</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => goToQuestion(currentIdx - 1)}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium bg-white border border-sky-200 text-slate-800 rounded-lg hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                {currentIdx < examQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIdx + 1)}
                    className="inline-flex items-center gap-1 px-4 py-2 text-xs font-medium bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitModal(true)}
                    className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                  >
                    Review &amp; Submit
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Question Navigator Palette & Calculator */}
          <aside className="lg:col-span-4 space-y-5">
            {showCalculator && <ScientificCalculator />}

            <div className="bg-white border border-sky-200 rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Question Palette
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {answeredCount}/{examQuestions.length} answered
                </span>
              </div>

              {/* Palette Grid */}
              <div className="grid grid-cols-5 gap-2">
                {examQuestions.map((_, idx) => {
                  const st = questionStates[idx];
                  const isCurrent = idx === currentIdx;
                  const isAnswered = st.selectedOption !== null;
                  const isFlagged = st.markedForReview;

                  let btnClass = 'bg-slate-50 border-slate-200 text-slate-500';
                  if (isFlagged) {
                    btnClass = 'bg-amber-50 border-amber-400 text-amber-900';
                  } else if (isAnswered) {
                    btnClass = 'bg-emerald-50 border-emerald-400 text-emerald-900';
                  } else if (st.visited) {
                    btnClass = 'bg-white border-slate-300 text-slate-800';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      aria-label={`Jump to question ${idx + 1}${isAnswered ? ', answered' : ''}${
                        isFlagged ? ', flagged for review' : ''
                      }`}
                      className={`relative h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer flex items-center justify-center ${btnClass} ${
                        isCurrent ? 'ring-2 ring-sky-700 ring-offset-1' : ''
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <Flag
                          className="w-2.5 h-2.5 text-amber-700 absolute top-1 right-1"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Dual-coded Status Summary */}
              <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-2.5 text-xs text-slate-600 tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400 shrink-0" />
                  <span>Answered ({answeredCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400 shrink-0" />
                  <span>Flagged ({markedCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-white border border-slate-300 shrink-0" />
                  <span>Unanswered ({unansweredCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-slate-50 border border-slate-200 ring-1 ring-sky-700 shrink-0" />
                  <span>Current (#{currentIdx + 1})</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 pt-1">
                Shortcuts: Keys A–D select option, M flags, ←/→ navigate.
              </p>
            </div>
          </aside>
        </div>

        {/* Submit Confirmation Modal */}
        {showSubmitModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-modal-title"
            className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          >
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5 shadow-lg">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 id="submit-modal-title" className="font-display text-lg font-semibold text-slate-900">
                    Submit CBT Assessment?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Once submitted, answers are graded and your score is recorded in Analytics.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-3 gap-3 text-center tabular-nums">
                <div>
                  <p className="font-mono text-lg font-semibold text-emerald-700">{answeredCount}</p>
                  <p className="text-xs text-slate-500">Answered</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-slate-900">{unansweredCount}</p>
                  <p className="text-xs text-slate-500">Unanswered</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-amber-700">{markedCount}</p>
                  <p className="text-xs text-slate-500">Flagged</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Return to Exam
                </button>
                <button
                  type="button"
                  onClick={finalizeExam}
                  className="px-4 py-2 text-xs font-medium text-white bg-sky-700 rounded-lg hover:bg-sky-800 cursor-pointer"
                >
                  Confirm &amp; Grade
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // STAGE 1: ASSIGNED EXAM BRIEF OR CUSTOM CBT LOBBY
  if (activeAssignedExam) {
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const availableCount = activeAssignedExam.questionIds.filter((id) => qMap.has(id)).length;
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="bg-white border border-sky-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-sky-100 pb-5">
            <p className="text-xs font-semibold text-sky-700">
              BESTOWE PRIVATE SCHOOLS · Assigned CBT Assessment
            </p>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              {activeAssignedExam.title}
            </h1>
            <p className="text-sm text-slate-600">
              Set by {activeAssignedExam.authorName}
            </p>
          </div>

          <dl className="divide-y divide-sky-100 border-y border-sky-100 text-sm">
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Questions Ready</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {availableCount}
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Time Limit</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {activeAssignedExam.durationMinutes}:00
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Assessment Mode</dt>
              <dd className="font-medium text-slate-900">
                {activeAssignedExam.mode === 'exam' ? 'Strict Timed CBT' : 'Guided Practice'}
              </dd>
            </div>
          </dl>

          {availableCount === 0 && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Questions for this exam could not be loaded. Try syncing from Overview or ask your teacher to publish the selected questions.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClearAssignedExam}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Switch to Custom Setup
            </button>
            <button
              type="button"
              disabled={availableCount === 0}
              onClick={() => startAssignedExam(activeAssignedExam)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white text-sm font-medium rounded-lg hover:bg-sky-700 disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Begin Assigned CBT</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const lobbyAssignedExams = (
    isTeacherOrAdmin ? assignedExams : assignedExams.filter((ex) => ex.isPublished)
  ).filter(
    (ex) =>
      sectionFilter === 'all' ||
      !ex.academicSection ||
      ex.academicSection === sectionFilter
  );

  return (
    <div className="space-y-8">
      <div className="border-b border-sky-200 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          CBT Exam Simulator
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure your computer-based test parameters for BESTOWE PRIVATE SCHOOLS, choose your academic section, and test under realistic timed conditions.
        </p>
      </div>

      {lobbyAssignedExams.length > 0 && (
        <section className="bg-white border border-sky-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Teacher-Assigned School CBT Exams
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Ready-to-take tests published by BESTOWE PRIVATE SCHOOLS teachers.
              </p>
            </div>
            <span className="font-mono text-xs text-sky-700 tabular-nums">
              {lobbyAssignedExams.length} available
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {lobbyAssignedExams.map((ex) => {
              const pastAttempt = examHistory.find((att) => att.assignedExamId === ex.id);
              return (
                <div
                  key={ex.id}
                  className="border border-sky-200 rounded-xl p-4 bg-sky-50/40 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-700 font-mono tabular-nums">
                      <span>
                        {ex.academicSection ? `${ex.academicSection.toUpperCase()} · ` : ''}
                        {ex.questionIds.length} Qs · {ex.durationMinutes}m
                      </span>
                      {pastAttempt && (
                        <span className="font-sans font-semibold text-emerald-700">
                          Best/Last: {pastAttempt.scorePercent}%
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {ex.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {ex.mode === 'exam' ? 'Strict Timed CBT' : 'Guided Practice'} · {ex.authorName}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectAssignedExam ? onSelectAssignedExam(ex) : startAssignedExam(ex)
                    }
                    className="w-full py-2 px-3 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                  >
                    {pastAttempt ? 'Retake Assigned CBT' : 'Start Assigned CBT'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Setup Form */}
        <div className="lg:col-span-8 bg-white border border-sky-200 rounded-xl p-6 sm:p-8 space-y-7">
          {/* Academic Section Selection */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-900">
              1. Academic Section
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setSectionFilter('all')}
                className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  sectionFilter === 'all'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
                }`}
              >
                All Sections
              </button>
              {ACADEMIC_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSectionFilter(sec.id)}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    sectionFilter === sec.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
                  }`}
                >
                  {sec.name}
                </button>
              ))}
            </div>
          </div>

          {/* Subject Selection */}
          <div className="space-y-3 pt-4 border-t border-sky-100">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-900">
                2. Select Subject(s)
              </label>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedSubjects(SUBJECTS.map((s) => s.id))}
                  className="text-sky-700 hover:text-sky-800 font-medium cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSubjects([])}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUBJECTS.map((subj) => {
                const isSelected = selectedSubjects.includes(subj.id);
                const count = allQuestions.filter(
                  (q) =>
                    q.subjectId === subj.id &&
                    (sectionFilter === 'all' || (q.academicSection ?? 'secondary') === sectionFilter)
                ).length;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => toggleSubject(subj.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 border-sky-600 text-slate-900'
                        : 'bg-white border-sky-200 text-slate-700 hover:border-sky-400'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium">{subj.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {subj.examCode} · {count} questions
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'border-sky-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exam Mode & Difficulty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-sky-100">
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-slate-900">
                2. Testing Mode
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-sky-100/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('exam')}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'exam' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                  }`}
                >
                  Strict CBT Exam
                </button>
                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'practice' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                  }`}
                >
                  Guided Practice
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {mode === 'exam'
                  ? 'Timed exam environment. Solutions unlock only after submission.'
                  : 'Check answers and explanations question-by-question as you go.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-slate-900">
                3. Difficulty Level
              </label>
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as 'All' | QuestionDifficulty)}
                className="w-full rounded-lg border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
              >
                <option value="All">All Difficulty Levels</option>
                <option value="Foundational">Foundational</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Exam Level">Exam Level</option>
              </select>
              <p className="text-xs text-slate-500 tabular-nums">
                {matchingPool.length} matching questions available
              </p>
            </div>
          </div>

          {/* Question Count & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-sky-100">
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-slate-900">
                4. Question Count
              </label>
              <div className="flex flex-wrap gap-2">
                {[5, 10, 15, 25, 50].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      setQuestionCount(num);
                      setDurationMinutes(Math.max(5, Math.round(num * 1.5)));
                    }}
                    className={`px-3.5 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                      questionCount === num
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
                    }`}
                  >
                    {num === 50 ? 'Max (50)' : num}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="duration-range" className="text-sm font-semibold text-slate-900">
                  5. Time Limit
                </label>
                <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums">
                  {durationMinutes} minutes
                </span>
              </div>
              <input
                id="duration-range"
                type="range"
                min={5}
                max={60}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full accent-sky-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>5m</span>
                <span>30m</span>
                <span>60m</span>
              </div>
            </div>
          </div>

          {/* Randomization & Custom Session Name */}
          <div className="pt-4 border-t border-sky-100 space-y-4">
            <div className="flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="rounded border-sky-300 accent-sky-600"
                />
                <span>Shuffle question order</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="rounded border-sky-300 accent-sky-600"
                />
                <span>Randomize option letters (A–D)</span>
              </label>
            </div>

            <div>
              <label htmlFor="cbt-title-input" className="block text-xs font-medium text-slate-600 mb-1">
                Session Title (Optional)
              </label>
              <input
                id="cbt-title-input"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={defaultExamTitle}
                className="w-full rounded-lg border border-sky-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Right Launch Summary Panel */}
        <aside className="lg:col-span-4 bg-white border border-sky-200 rounded-xl p-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-sky-700">CBT Sitting Summary</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">
              {customTitle.trim() || defaultExamTitle}
            </h2>
          </div>

          <dl className="divide-y divide-sky-100 border-y border-sky-100 text-sm">
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Subjects</dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {selectedSubjects.length} selected
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Questions</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {effectiveCount}
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Duration</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {durationMinutes}:00
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Mode</dt>
              <dd className="font-medium text-slate-900">
                {mode === 'exam' ? 'Strict Timed CBT' : 'Guided Practice'}
              </dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-slate-500">Tools Enabled</dt>
              <dd className="font-medium text-slate-900">Palette + Calculator</dd>
            </div>
          </dl>

          {effectiveCount === 0 ? (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Select at least one subject with matching questions to launch your CBT exam.
            </p>
          ) : null}

          <button
            type="button"
            disabled={effectiveCount === 0}
            onClick={startExam}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-sky-600 text-white text-sm font-medium rounded-lg hover:bg-sky-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Begin CBT Exam</span>
          </button>
        </aside>
      </div>
    </div>
  );
};

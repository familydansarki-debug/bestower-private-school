import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { ACADEMIC_SECTIONS, STUDY_TOPICS, SUBJECTS } from '../data/curriculum';
import { AcademicSectionId, Flashcard, FlashcardMastery, SubjectId } from '../types/study';

interface StudyHubViewProps {
  initialSection?: AcademicSectionId | 'all';
  onSectionChange?: (section: AcademicSectionId | 'all') => void;
  initialSubject: SubjectId | 'all';
  initialMode?: 'guides' | 'flashcards';
  allFlashcards: Flashcard[];
  flashcardMastery: Record<string, FlashcardMastery>;
  topicNotes: Record<string, string>;
  completedTopics: string[];
  onSetCardMastery: (cardId: string, mastery: FlashcardMastery) => void;
  onAddFlashcard: (card: Omit<Flashcard, 'id' | 'isCustom'>) => void;
  onDeleteFlashcard: (cardId: string) => void;
  onSaveTopicNote: (topicId: string, note: string) => void;
  onToggleTopicCompleted: (topicId: string) => void;
  onAddStudyMinutes: (minutes: number) => void;
  onStartSubjectCBT: (subjectId?: SubjectId) => void;
}

type StudyMode = 'guides' | 'flashcards';
type CardFilter = 'all' | 'review' | 'mastered';

export const StudyHubView: React.FC<StudyHubViewProps> = ({
  initialSection = 'all',
  onSectionChange,
  initialSubject,
  initialMode = 'guides',
  allFlashcards,
  flashcardMastery,
  topicNotes,
  completedTopics,
  onSetCardMastery,
  onAddFlashcard,
  onDeleteFlashcard,
  onSaveTopicNote,
  onToggleTopicCompleted,
  onAddStudyMinutes,
  onStartSubjectCBT,
}) => {
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [selectedSection, setSelectedSection] = useState<AcademicSectionId | 'all'>(initialSection);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(initialSubject);
  const [diagramError, setDiagramError] = useState(false);

  // Sync if navigated here with a specific subject, mode, or section
  useEffect(() => {
    setSelectedSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setSelectedSubject(initialSubject);
  }, [initialSubject]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const handleSelectSection = (sec: AcademicSectionId | 'all') => {
    setSelectedSection(sec);
    onSectionChange?.(sec);
  };

  // Concept Guides State
  const visibleTopics = useMemo(
    () =>
      STUDY_TOPICS.filter((t) => {
        if (selectedSection !== 'all' && (t.academicSection ?? 'secondary') !== selectedSection) {
          return false;
        }
        if (selectedSubject !== 'all' && t.subjectId !== selectedSubject) return false;
        return true;
      }),
    [selectedSection, selectedSubject]
  );

  const [activeTopicId, setActiveTopicId] = useState<string>(visibleTopics[0]?.id ?? STUDY_TOPICS[0].id);
  const [showExampleSteps, setShowExampleSteps] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  useEffect(() => {
    if (!visibleTopics.some((t) => t.id === activeTopicId)) {
      if (visibleTopics[0]) setActiveTopicId(visibleTopics[0].id);
    }
  }, [visibleTopics, activeTopicId]);

  const activeTopic = useMemo(
    () => visibleTopics.find((t) => t.id === activeTopicId) ?? visibleTopics[0],
    [visibleTopics, activeTopicId]
  );

  useEffect(() => {
    if (activeTopic) {
      setNoteDraft(topicNotes[activeTopic.id] ?? '');
      setShowExampleSteps(false);
      setNoteSavedFeedback(false);
    }
  }, [activeTopic, topicNotes]);

  // Flashcards State
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showAddCardForm, setShowAddCardForm] = useState(false);
  const [newCardSubject, setNewCardSubject] = useState<SubjectId>(
    selectedSubject === 'all' ? 'mathematics' : selectedSubject
  );
  const [newCardTopic, setNewCardTopic] = useState('');
  const [newCardFront, setNewCardFront] = useState('');
  const [newCardBack, setNewCardBack] = useState('');
  const [newCardFormula, setNewCardFormula] = useState('');

  const filteredCards = useMemo(() => {
    return allFlashcards.filter((card) => {
      if (
        selectedSection !== 'all' &&
        (card.academicSection ?? 'secondary') !== selectedSection
      ) {
        return false;
      }
      if (selectedSubject !== 'all' && card.subjectId !== selectedSubject) return false;
      const m = flashcardMastery[card.id] ?? 'new';
      if (cardFilter === 'review') return m !== 'mastered';
      if (cardFilter === 'mastered') return m === 'mastered';
      return true;
    });
  }, [allFlashcards, selectedSection, selectedSubject, cardFilter, flashcardMastery]);

  useEffect(() => {
    setCardIndex(0);
    setIsFlipped(false);
  }, [selectedSection, selectedSubject, cardFilter]);

  useEffect(() => {
    if (cardIndex >= filteredCards.length && filteredCards.length > 0) {
      setCardIndex(filteredCards.length - 1);
    }
  }, [filteredCards.length, cardIndex]);

  const currentCard = filteredCards[cardIndex];

  // Keyboard navigation for flashcards
  useEffect(() => {
    if (mode !== 'flashcards' || showAddCardForm) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === 'ArrowRight' && filteredCards.length > 0) {
        setIsFlipped(false);
        setCardIndex((i) => (i + 1) % filteredCards.length);
      } else if (e.key === 'ArrowLeft' && filteredCards.length > 0) {
        setIsFlipped(false);
        setCardIndex((i) => (i - 1 + filteredCards.length) % filteredCards.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, showAddCardForm, filteredCards.length]);

  // Pomodoro Focus Timer State
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (timerMode === 'focus') {
            onAddStudyMinutes(25);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerMode, onAddStudyMinutes]);

  const switchTimerMode = (nextMode: 'focus' | 'break') => {
    setTimerRunning(false);
    setTimerMode(nextMode);
    setSecondsLeft(nextMode === 'focus' ? 25 * 60 : 5 * 60);
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSaveNote = () => {
    if (!activeTopic) return;
    onSaveTopicNote(activeTopic.id, noteDraft);
    setNoteSavedFeedback(true);
    window.setTimeout(() => setNoteSavedFeedback(false), 1800);
  };

  const handleRateCard = (rating: FlashcardMastery) => {
    if (!currentCard) return;
    onSetCardMastery(currentCard.id, rating);
    setIsFlipped(false);
    if (filteredCards.length > 1) {
      setCardIndex((i) => (i + 1) % filteredCards.length);
    }
  };

  const handleCreateFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardFront.trim() || !newCardBack.trim()) return;
    onAddFlashcard({
      subjectId: newCardSubject,
      topic: newCardTopic.trim() || 'Custom Study Card',
      front: newCardFront.trim(),
      back: newCardBack.trim(),
      formula: newCardFormula.trim() || undefined,
    });
    setNewCardTopic('');
    setNewCardFront('');
    setNewCardBack('');
    setNewCardFormula('');
    setShowAddCardForm(false);
    setCardIndex(0);
    setIsFlipped(false);
  };

  const subjectName = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)?.name ?? id;

  return (
    <div className="space-y-8">
      {/* Workspace Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-sky-200 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            Study Hub
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review core principles, practice worked problems, and build active recall with flashcards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Study Mode Switch */}
          <div className="inline-flex items-center p-1 bg-sky-100/80 rounded-lg" role="tablist" aria-label="Study mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'guides'}
              onClick={() => setMode('guides')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'guides'
                  ? 'bg-white text-sky-900 shadow-xs'
                  : 'text-sky-800 hover:text-sky-950'
              }`}
            >
              Concept Guides
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'flashcards'}
              onClick={() => setMode('flashcards')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'flashcards'
                  ? 'bg-white text-sky-900 shadow-xs'
                  : 'text-sky-800 hover:text-sky-950'
              }`}
            >
              Flashcard Deck ({filteredCards.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => onStartSubjectCBT(selectedSubject === 'all' ? undefined : selectedSubject)}
            className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Test This Subject
          </button>
        </div>
      </div>

      {/* Academic Section & Subject Filter Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" aria-label="Filter by academic section">
          <span className="text-xs font-semibold text-slate-600 mr-1">Academic Section:</span>
          <button
            type="button"
            onClick={() => handleSelectSection('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSection === 'all'
                ? 'bg-sky-700 text-white border-sky-700'
                : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
            }`}
          >
            All Sections
          </button>
          {ACADEMIC_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => handleSelectSection(sec.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSection === sec.id
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
              }`}
            >
              {sec.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1" aria-label="Filter by subject">
          <button
            type="button"
            onClick={() => setSelectedSubject('all')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSubject === 'all'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
            }`}
          >
            All Subjects
          </button>
          {SUBJECTS.map((subj) => (
            <button
              key={subj.id}
              type="button"
              onClick={() => setSelectedSubject(subj.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSubject === subj.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-slate-700 border-sky-200 hover:border-sky-400'
              }`}
            >
              {subj.name}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Zone Educational Layout: Left/Main Interactive Stage + Right Control & Reference Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Interactive Study Stage (8 cols ~ 67%) */}
        <div className="lg:col-span-8 space-y-6">
          {mode === 'guides' ? (
            <>
              {visibleTopics.length === 0 ? (
                <div className="bg-white border border-sky-200 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-900">
                    No study guides found for this subject in the selected section yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedSubject('all')}
                    className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 cursor-pointer"
                  >
                    Show All Subjects in Section
                  </button>
                </div>
              ) : (
                <>
                  {/* Topic Selector Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {visibleTopics.map((topic) => {
                      const isActive = activeTopic?.id === topic.id;
                      const isDone = completedTopics.includes(topic.id);
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => setActiveTopicId(topic.id)}
                          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-white border-sky-600 ring-1 ring-sky-600/20'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>
                              {topic.academicSection
                                ? `${topic.academicSection.charAt(0).toUpperCase()}${topic.academicSection.slice(1)} · `
                                : 'Secondary · '}
                              {subjectName(topic.subjectId)} · {topic.estimatedMinutes} min
                            </span>
                            {isDone && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                Reviewed
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-sm font-semibold text-slate-900">
                            {topic.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Concept Study Guide */}
                  {activeTopic && (
                <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-8">
                  <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-6">
                    <div>
                      <p className="text-xs text-slate-500">
                        {subjectName(activeTopic.subjectId)} · {activeTopic.estimatedMinutes} min study guide
                      </p>
                      <h2 className="mt-1.5 font-display text-2xl font-semibold text-slate-900">
                        {activeTopic.title}
                      </h2>
                      <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                        {activeTopic.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTopicCompleted(activeTopic.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        completedTopics.includes(activeTopic.id)
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {completedTopics.includes(activeTopic.id) ? 'Reviewed' : 'Mark Reviewed'}
                      </span>
                    </button>
                  </header>

                  {/* Key Principles */}
                  <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Core Principles
                    </h3>
                    <ol className="space-y-3">
                      {activeTopic.keyPrinciples.map((principle, idx) => (
                        <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                          <span className="font-mono text-xs text-sky-700 font-semibold mt-0.5 tabular-nums">
                            0{idx + 1}.
                          </span>
                          <span>{principle}</span>
                        </li>
                      ))}
                    </ol>
                  </section>

                  {/* Formula Sheet */}
                  {activeTopic.formulas.length > 0 && (
                    <section className="space-y-3 border-t border-slate-100 pt-6">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Key Equations &amp; Structures
                      </h3>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-slate-50/70">
                        {activeTopic.formulas.map((f, idx) => (
                          <div key={idx} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-medium text-slate-700">{f.label}</p>
                              <p className="text-xs text-slate-500 mt-0.5">{f.note}</p>
                            </div>
                            <code className="font-mono text-sm font-medium text-slate-900 bg-white border border-slate-200 px-3 py-1.5 rounded-md self-start sm:self-center">
                              {f.expression}
                            </code>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Worked Example with Active Recall Toggle */}
                  <section className="space-y-3 border-t border-slate-100 pt-6">
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Worked Example
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowExampleSteps((prev) => !prev)}
                        className="text-xs font-medium text-sky-700 hover:text-sky-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {showExampleSteps ? 'Hide Solution Steps' : 'Reveal Solution Steps'}
                      </button>
                    </div>
                    <p className="text-sm font-medium text-slate-800 leading-relaxed">
                      {activeTopic.workedExample.problem}
                    </p>

                    {showExampleSteps && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                        {activeTopic.workedExample.steps.map((step, i) => (
                          <p key={i} className="text-sm text-slate-600 leading-relaxed">
                            <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                              Step {i + 1}:
                            </span>
                            {step}
                          </p>
                        ))}
                        <p className="text-sm font-semibold text-emerald-800 pt-1">
                          Result: {activeTopic.workedExample.answer}
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Personal Study Notes */}
                  <section className="space-y-3 border-t border-slate-100 pt-6">
                    <div className="flex items-center justify-between">
                      <label htmlFor="topic-study-note" className="text-sm font-semibold text-slate-900">
                        Personal Study Notes
                      </label>
                      {noteSavedFeedback && (
                        <span className="text-xs font-medium text-emerald-700">Saved to device</span>
                      )}
                    </div>
                    <textarea
                      id="topic-study-note"
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write mnemonics, reminders, or questions to revisit before your CBT..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveNote}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Save Notes</span>
                      </button>
                    </div>
                  </section>
                </article>
                  )}
                </>
              )}
            </>
          ) : (
            /* FLASHCARD ACTIVE RECALL STAGE */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 bg-sky-100/80 rounded-lg">
                  {(['all', 'review', 'mastered'] as CardFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCardFilter(f)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        cardFilter === f
                          ? 'bg-white text-sky-900 shadow-xs'
                          : 'text-sky-800 hover:text-sky-950'
                      }`}
                    >
                      {f === 'all' ? 'All Cards' : f === 'review' ? 'Needs Review' : 'Mastered'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddCardForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showAddCardForm ? 'Close Form' : 'Add Flashcard'}</span>
                </button>
              </div>

              {showAddCardForm && (
                <form
                  onSubmit={handleCreateFlashcard}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <h3 className="font-display text-lg font-semibold text-slate-900">
                    Create Custom Flashcard
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                      <select
                        value={newCardSubject}
                        onChange={(e) => setNewCardSubject(e.target.value as SubjectId)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        {SUBJECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
                      <input
                        type="text"
                        value={newCardTopic}
                        onChange={(e) => setNewCardTopic(e.target.value)}
                        placeholder="e.g., Integration by Parts"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Front (Prompt / Question)</label>
                    <textarea
                      required
                      rows={2}
                      value={newCardFront}
                      onChange={(e) => setNewCardFront(e.target.value)}
                      placeholder="Enter the question or concept prompt..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Back (Answer / Explanation)</label>
                    <textarea
                      required
                      rows={2}
                      value={newCardBack}
                      onChange={(e) => setNewCardBack(e.target.value)}
                      placeholder="Enter the concise answer..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Formula (Optional)</label>
                    <input
                      type="text"
                      value={newCardFormula}
                      onChange={(e) => setNewCardFormula(e.target.value)}
                      placeholder="e.g., ∫ u dv = uv - ∫ v du"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCardForm(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-sky-700 text-white text-xs font-medium rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
                    >
                      Save Flashcard
                    </button>
                  </div>
                </form>
              )}

              {filteredCards.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <BookOpen className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-base font-medium text-slate-900">No flashcards match this filter</p>
                  <p className="text-sm text-slate-500">
                    Switch back to All Cards or add your own custom study card.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCardFilter('all')}
                    className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Show All Cards
                  </button>
                </div>
              ) : (
                currentCard && (
                  <div className="space-y-5">
                    {/* Flashcard Interactive Surface */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={isFlipped ? 'Flashcard answer showing. Click to flip back to prompt.' : 'Flashcard prompt showing. Click to reveal answer.'}
                      onClick={() => setIsFlipped((prev) => !prev)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setIsFlipped((prev) => !prev);
                        }
                      }}
                      className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 min-h-[300px] flex flex-col justify-between cursor-pointer hover:border-slate-300 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-sky-700"
                    >
                      <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
                        <span>
                          {subjectName(currentCard.subjectId)} · {currentCard.topic}
                        </span>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span>
                            {isFlipped ? 'Answer' : 'Prompt'} · Card {cardIndex + 1} of {filteredCards.length}
                          </span>
                          {currentCard.isCustom && (
                            <button
                              type="button"
                              aria-label="Delete custom flashcard"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteFlashcard(currentCard.id);
                              }}
                              className="text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="my-8 space-y-4">
                        {!isFlipped ? (
                          <p className="font-display text-xl sm:text-2xl font-medium text-slate-900 leading-snug">
                            {currentCard.front}
                          </p>
                        ) : (
                          <div className="space-y-4 transition-opacity duration-150">
                            <p className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed">
                              {currentCard.back}
                            </p>
                            {currentCard.formula && (
                              <div className="inline-block bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 font-mono text-sm text-sky-800">
                                {currentCard.formula}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>
                          Status:{' '}
                          <strong className="font-medium text-slate-700">
                            {(flashcardMastery[currentCard.id] ?? 'new') === 'mastered'
                              ? 'Mastered'
                              : (flashcardMastery[currentCard.id] ?? 'new') === 'learning'
                              ? 'Needs Review'
                              : 'Unreviewed'}
                          </strong>
                        </span>
                        <span>Click card or press Space to flip</span>
                      </div>
                    </div>

                    {/* Recall Rating & Card Navigation */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsFlipped(false);
                            setCardIndex((i) => (i - 1 + filteredCards.length) % filteredCards.length);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsFlipped(false);
                            setCardIndex((i) => (i + 1) % filteredCards.length);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRateCard('learning')}
                          className="px-3.5 py-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                        >
                          Needs Review
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRateCard('mastered')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mark Mastered</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Right Control & Study Deck (4 cols ~ 33%) */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Focus Pomodoro Study Timer */}
          <div className="bg-white border border-sky-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Study Session Timer
              </h2>
              <div className="inline-flex items-center p-0.5 bg-sky-100/80 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => switchTimerMode('focus')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                    timerMode === 'focus' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                  }`}
                >
                  25m Focus
                </button>
                <button
                  type="button"
                  onClick={() => switchTimerMode('break')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                    timerMode === 'break' ? 'bg-white text-sky-900 shadow-xs' : 'text-sky-800'
                  }`}
                >
                  5m Break
                </button>
              </div>
            </div>

            <div className="py-3 border-y border-sky-100 flex items-center justify-between">
              <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {formatTimer(secondsLeft)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Start</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Reset timer"
                  onClick={() => switchTimerMode(timerMode)}
                  className="p-2 border border-sky-200 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Completed blocks auto-log study time.</span>
              <button
                type="button"
                onClick={() => onAddStudyMinutes(15)}
                className="font-medium text-sky-700 hover:text-sky-800 cursor-pointer whitespace-nowrap"
              >
                + Log 15m
              </button>
            </div>
          </div>

          {/* Flashcard Mastery By Subject */}
          <div className="bg-white border border-sky-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Deck Mastery Progress
            </h2>
            <div className="space-y-3">
              {SUBJECTS.map((subj) => {
                const cards = allFlashcards.filter((c) => c.subjectId === subj.id);
                const mastered = cards.filter((c) => flashcardMastery[c.id] === 'mastered').length;
                const pct = cards.length > 0 ? Math.round((mastered / cards.length) * 100) : 0;
                return (
                  <div key={subj.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{subj.name}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {mastered}/{cards.length} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-sky-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reference Visual Plate */}
          <div className="bg-white border border-sky-200 rounded-xl overflow-hidden">
            {!diagramError ? (
              <img
                src="/src/assets/images/academic_geometry_diagram_1796649885658.jpg"
                alt="Scientific illustration showing geometric compass constructions, sine curves, and atomic orbitals"
                referrerPolicy="no-referrer"
                onError={() => setDiagramError(true)}
                className="w-full h-44 object-cover"
              />
            ) : (
              <div className="h-44 bg-slate-100 flex items-center justify-center p-4 text-xs text-slate-500">
                Reference Diagram
              </div>
            )}
            <div className="p-4 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-800">Active Recall Method</p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Attempt each worked example and flashcard from memory before revealing solutions, then verify readiness with a timed CBT sitting.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

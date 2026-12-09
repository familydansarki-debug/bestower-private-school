import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  GraduationCap,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ACADEMIC_SECTIONS,
  SCHOOL_LOGO_URL,
  STUDY_TOPICS,
  SUBJECTS,
} from '../data/curriculum';
import {
  AcademicSectionId,
  AssignedExam,
  CBTAttemptRecord,
  CBTQuestion,
  Flashcard,
  SubjectId,
  UserRole,
} from '../types/study';
import { PWAInstallButton } from './PWAInstallButton';

interface OverviewViewProps {
  user: User | null;
  role: UserRole;
  authBusy: boolean;
  cloudLoading: boolean;
  authError: string | null;
  academicSection: AcademicSectionId | 'all';
  onChangeSection: (section: AcademicSectionId | 'all') => void;
  assignedExams: AssignedExam[];
  allQuestions: CBTQuestion[];
  allFlashcards: Flashcard[];
  examHistory: CBTAttemptRecord[];
  stats: {
    totalQuestions: number;
    customQuestionCount: number;
    totalFlashcards: number;
    masteredCount: number;
    completedTopicsCount: number;
    examsTaken: number;
    avgScore: number | null;
    studyMinutes: number;
  };
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshCloud: () => void;
  onNavigateStudy: (
    subjectId?: SubjectId,
    mode?: 'guides' | 'flashcards',
    sectionOverride?: AcademicSectionId | 'all'
  ) => void;
  onLaunchSubjectCBT: (
    subjectId?: SubjectId,
    sectionOverride?: AcademicSectionId | 'all'
  ) => void;
  onLaunchAssignedExam: (exam: AssignedExam) => void;
  onOpenQuestionBank: () => void;
  onViewAttempt: (attemptId: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  user,
  role,
  authBusy,
  cloudLoading,
  authError,
  academicSection,
  onChangeSection,
  assignedExams,
  allQuestions,
  allFlashcards,
  examHistory,
  stats,
  onSignIn,
  onSignOut,
  onRefreshCloud,
  onNavigateStudy,
  onLaunchSubjectCBT,
  onLaunchAssignedExam,
  onOpenQuestionBank,
  onViewAttempt,
}) => {
  const [heroImgError, setHeroImgError] = React.useState(false);

  const formatMinutes = (mins: number) => {
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  const roleLabel =
    role === 'admin'
      ? 'School Admin'
      : role === 'teacher'
      ? 'Teacher'
      : role === 'student'
      ? 'Student'
      : 'Guest Mode';

  const matchesSection = (section?: AcademicSectionId) =>
    academicSection === 'all' || (section ?? 'secondary') === academicSection;

  const sectionQuestions = allQuestions.filter((q) => matchesSection(q.academicSection));
  const sectionFlashcards = allFlashcards.filter((f) => matchesSection(f.academicSection));
  const sectionTopics = STUDY_TOPICS.filter((t) => matchesSection(t.academicSection));

  const visibleAssignedExams = (
    role === 'teacher' || role === 'admin'
      ? assignedExams
      : assignedExams.filter((ex) => ex.isPublished)
  ).filter(
    (ex) =>
      academicSection === 'all' ||
      !ex.academicSection ||
      ex.academicSection === academicSection
  );

  const activeSectionLabel =
    academicSection === 'all'
      ? 'Nursery · Primary · Secondary'
      : ACADEMIC_SECTIONS.find((s) => s.id === academicSection)?.name ?? 'All Sections';

  return (
    <div className="space-y-10">
      {/* BESTOWE School Account & Cloud Sync Bar */}
      <section
        aria-label="School portal account"
        className="bg-white border border-sky-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="min-w-0 space-y-0.5">
          {user ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-900">
                <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
                <span className="font-semibold truncate">
                  {user.displayName || user.email || 'School Member'}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-sky-700">{roleLabel}</span>
                {user.email && (
                  <>
                    <span className="text-slate-400 hidden sm:inline" aria-hidden="true">·</span>
                    <span className="text-xs text-slate-500 hidden sm:inline truncate">
                      {user.email}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {role === 'teacher' || role === 'admin'
                  ? 'You can publish Nursery, Primary & Secondary CBT questions, assign timed exams, and review student scores.'
                  : 'Signed in for BESTOWE PRIVATE SCHOOLS cloud study progress and assigned CBT tests.'}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-900">
                Sign in to sync your BESTOWE PRIVATE SCHOOLS account
              </p>
              <p className="text-xs text-slate-600">
                Students access teacher-assigned CBT exams and save scores across devices; teachers publish shared questions.
              </p>
            </>
          )}
          {authError && <p className="text-xs text-red-700 pt-1">{authError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {user ? (
            <>
              {(role === 'teacher' || role === 'admin') && (
                <button
                  type="button"
                  onClick={onOpenQuestionBank}
                  className="px-3.5 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Set Questions &amp; Exams
                </button>
              )}
              <button
                type="button"
                disabled={cloudLoading}
                onClick={onRefreshCloud}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-sky-200 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{cloudLoading ? 'Syncing' : 'Sync'}</span>
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 text-white text-xs font-semibold rounded-lg hover:bg-sky-700 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{authBusy ? 'Signing In...' : 'Sign In with Google'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Hero Split Section with Official School Logo */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-sky-200 rounded-xl p-8 lg:p-10 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <img
                src={SCHOOL_LOGO_URL}
                alt="BESTOWE PRIVATE SCHOOLS official crest"
                className="h-16 sm:h-20 w-auto object-contain rounded-lg border border-sky-100 bg-white p-1 shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-sky-700 tracking-wide uppercase">
                  BESTOWE PRIVATE SCHOOLS
                </p>
                <p className="text-xs font-semibold text-slate-700 mt-0.5">
                  Nursery · Primary · Secondary
                </p>
                <p className="text-xs italic text-sky-800 mt-0.5">
                  &ldquo;Educating the Whole Child for a Brighter Future&rdquo;
                </p>
              </div>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.5rem] font-semibold tracking-tight text-slate-900 leading-[1.15]">
              Prepare deliberately, then sit timed CBT exams with clarity.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Review Nursery, Primary, and Secondary concept guides, drill active-recall flashcards, and test your readiness inside a realistic exam console with question palettes and step-by-step explanations.
            </p>
          </div>

          <div className="pt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onLaunchSubjectCBT()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white text-sm font-medium rounded-lg hover:bg-sky-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Configure CBT Exam</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateStudy()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-sky-800 border border-sky-300 text-sm font-medium rounded-lg hover:bg-sky-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-sky-600" aria-hidden="true" />
              <span>Open Study Hub</span>
            </button>
            <PWAInstallButton variant="card" />
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-sky-200 bg-sky-50 min-h-[260px]">
          {!heroImgError ? (
            <img
              src="/src/assets/images/study_desk_editorial_1796649885138.jpg"
              alt="Open study notebook and brass compass on an oak desk in morning light"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-sky-50 to-sky-100">
              <img
                src={SCHOOL_LOGO_URL}
                alt="BESTOWE PRIVATE SCHOOLS logo"
                className="h-24 w-auto object-contain mb-3"
              />
              <p className="font-display text-lg font-semibold text-slate-900">
                BESTOWE PRIVATE SCHOOLS
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Nursery · Primary · Secondary
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Academic Sections: Nursery · Primary · Secondary */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-sky-200 pb-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Academic Sections
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Filter study guides, flashcards, assigned exams, and CBT tests by school division.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onChangeSection('all')}
            className={`text-xs font-medium cursor-pointer self-start sm:self-auto ${
              academicSection === 'all'
                ? 'text-sky-700 font-semibold'
                : 'text-slate-600 hover:text-sky-700 underline underline-offset-4'
            }`}
          >
            {academicSection === 'all'
              ? 'Showing All 3 Sections'
              : 'Show All Sections (Nursery · Primary · Secondary)'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {ACADEMIC_SECTIONS.map((sec) => {
            const isSelected = academicSection === sec.id;
            const secQuestions = allQuestions.filter(
              (q) => (q.academicSection ?? 'secondary') === sec.id
            ).length;
            const secTopics = STUDY_TOPICS.filter(
              (t) => (t.academicSection ?? 'secondary') === sec.id
            ).length;

            return (
              <div
                key={sec.id}
                className={`rounded-xl border p-6 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'bg-sky-50/70 border-sky-600 ring-1 ring-sky-600/20'
                    : 'bg-white border-sky-200 hover:border-sky-400'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                      <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      <span>{sec.ageRange}</span>
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {secTopics} Guides · {secQuestions} Qs
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-semibold text-slate-900">
                    {sec.name} Section
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {sec.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-sky-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeSection(isSelected ? 'all' : sec.id)}
                    className={`text-xs font-semibold cursor-pointer ${
                      isSelected
                        ? 'text-sky-800'
                        : 'text-sky-700 hover:text-sky-900'
                    }`}
                  >
                    {isSelected ? 'Selected (Show All)' : `Filter to ${sec.name}`}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateStudy(undefined, 'guides', sec.id)}
                      className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-white border border-sky-200 rounded-lg hover:bg-sky-50 cursor-pointer"
                    >
                      Study
                    </button>
                    <button
                      type="button"
                      onClick={() => onLaunchSubjectCBT(undefined, sec.id)}
                      className="px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded-lg hover:bg-sky-700 cursor-pointer"
                    >
                      CBT
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Teacher-Assigned CBT Exams (shown when signed in and exams exist, or prompt for teachers) */}
      {user && (visibleAssignedExams.length > 0 || role === 'teacher' || role === 'admin') && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-sky-200 pb-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Assigned School CBT Exams
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Assessments published by BESTOWE PRIVATE SCHOOLS teachers ({activeSectionLabel}).
              </p>
            </div>
            {(role === 'teacher' || role === 'admin') && (
              <button
                type="button"
                onClick={onOpenQuestionBank}
                className="text-xs font-medium text-sky-700 hover:text-sky-900 underline underline-offset-4 cursor-pointer self-start sm:self-auto"
              >
                Manage Assigned Exams
              </button>
            )}
          </div>

          {visibleAssignedExams.length === 0 ? (
            <div className="bg-white border border-sky-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ClipboardCheck className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    No assigned CBT exams published for this filter yet
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create a timed CBT exam in the Question Bank and assign it to Nursery, Primary, or Secondary students.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenQuestionBank}
                className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 whitespace-nowrap cursor-pointer"
              >
                Create Exam
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleAssignedExams.map((exam) => (
                <div
                  key={exam.id}
                  className="bg-white border border-sky-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-sky-700 font-mono tabular-nums">
                      {exam.academicSection && (
                        <>
                          <span className="font-sans font-semibold capitalize">
                            {exam.academicSection}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{exam.questionIds.length} Questions</span>
                      <span aria-hidden="true">·</span>
                      <span>{exam.durationMinutes} min</span>
                      {!exam.isPublished && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans text-amber-700 font-medium">Draft</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {exam.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {exam.mode === 'exam' ? 'Strict Timed CBT' : 'Guided Practice'} · Set by{' '}
                      {exam.authorName}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onLaunchAssignedExam(exam)}
                    className="w-full py-2 px-4 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
                  >
                    Take Assigned CBT
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Full-Width 4-Column Metric Strip */}
      <section aria-label="Study and exam summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>CBT Exams Taken</span>
            <FileCheck2 className="w-4 h-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.examsTaken}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {sectionQuestions.length} questions in {academicSection === 'all' ? 'school bank' : academicSection}
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Average CBT Score</span>
            <CheckCircle2 className="w-4 h-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.avgScore !== null ? `${stats.avgScore}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.avgScore !== null ? 'Across completed tests' : 'Complete a test to track'}
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Flashcards Mastered</span>
            <BookOpen className="w-4 h-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.masteredCount} / {stats.totalFlashcards}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.completedTopicsCount} / {STUDY_TOPICS.length} guides reviewed
          </p>
        </div>

        <div className="bg-white border border-sky-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Study Time Logged</span>
            <Clock className="w-4 h-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMinutes(stats.studyMinutes)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Includes Pomodoro &amp; CBT time
          </p>
        </div>
      </section>

      {/* Curriculum Subjects Grid */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-sky-200 pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Curriculum Subjects
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Showing subjects for <strong>{activeSectionLabel}</strong>. Review concept notes and flashcards, or launch a CBT test directly.
            </p>
          </div>
          <p className="text-xs text-sky-800 font-medium tabular-nums">
            {sectionTopics.length} study guides · {sectionQuestions.length} questions ready
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {SUBJECTS.map((subject) => {
            const qCount = sectionQuestions.filter((q) => q.subjectId === subject.id).length;
            const fcCount = sectionFlashcards.filter((f) => f.subjectId === subject.id).length;
            const topicCount = sectionTopics.filter((t) => t.subjectId === subject.id).length;

            return (
              <div
                key={subject.id}
                className="bg-white border border-sky-200 rounded-xl p-6 flex flex-col justify-between hover:border-sky-400 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-sky-700 font-mono tabular-nums">
                    <span>{subject.examCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{topicCount} Guides</span>
                    <span aria-hidden="true">·</span>
                    <span>{qCount} Questions</span>
                  </div>
                  <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                    {subject.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {subject.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-sky-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateStudy(subject.id)}
                    className="text-sm font-medium text-sky-700 hover:text-sky-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Study ({fcCount} cards)
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchSubjectCBT(subject.id)}
                    className="px-3.5 py-1.5 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start CBT
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent CBT Sessions (Only shown when attempts exist) */}
      {examHistory.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-sky-200 pb-3">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Recent CBT Sessions
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              Showing latest {Math.min(4, examHistory.length)} of {examHistory.length}
            </span>
          </div>

          <div className="bg-white border border-sky-200 rounded-xl divide-y divide-sky-100">
            {examHistory.slice(0, 4).map((attempt) => (
              <div
                key={attempt.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{attempt.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {attempt.mode === 'exam' ? 'Strict Exam' : 'Guided Practice'}
                    {' · '}
                    {attempt.correctCount}/{attempt.totalQuestions} correct
                    {' · '}
                    {new Date(attempt.completedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      attempt.scorePercent >= 70
                        ? 'text-emerald-700'
                        : attempt.scorePercent >= 50
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {attempt.scorePercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewAttempt(attempt.id)}
                    className="px-3 py-1.5 text-xs font-medium text-sky-700 border border-sky-200 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Review Answers
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

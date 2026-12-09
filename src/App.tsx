/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { CBTExamView } from './components/CBTExamView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuestionBankView } from './components/QuestionBankView';
import { StudyHubView } from './components/StudyHubView';
import { SCHOOL_LOGO_URL } from './data/curriculum';
import { useStudyStore } from './hooks/useStudyStore';
import { AcademicSectionId, AppView, AssignedExam, SubjectId } from './types/study';

function getInitialView(): AppView {
  if (typeof window === 'undefined') return 'overview';
  const param = new URLSearchParams(window.location.search).get('view');
  if (param === 'study' || param === 'cbt' || param === 'bank' || param === 'analytics') {
    return param;
  }
  return 'overview';
}

export default function App() {
  const store = useStudyStore();
  const [view, setView] = useState<AppView>(getInitialView);
  const [academicSection, setAcademicSection] = useState<AcademicSectionId | 'all'>('all');
  const [studySubject, setStudySubject] = useState<SubjectId | 'all'>('all');
  const [studyMode, setStudyMode] = useState<'guides' | 'flashcards'>('guides');
  const [cbtPreselectedSubject, setCbtPreselectedSubject] = useState<SubjectId | undefined>(
    undefined
  );
  const [activeAssignedExam, setActiveAssignedExam] = useState<AssignedExam | null>(null);
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null);
  const [isExamActive, setIsExamActive] = useState(false);

  const activeReviewAttempt = useMemo(() => {
    return (
      store.examHistory.find((a) => a.id === reviewAttemptId) ??
      store.schoolAttempts.find((a) => a.id === reviewAttemptId) ??
      null
    );
  }, [store.examHistory, store.schoolAttempts, reviewAttemptId]);

  const navigateToStudy = (
    subjectId?: SubjectId,
    mode: 'guides' | 'flashcards' = 'guides',
    sectionOverride?: AcademicSectionId | 'all'
  ) => {
    if (sectionOverride) setAcademicSection(sectionOverride);
    setStudySubject(subjectId ?? 'all');
    setStudyMode(mode);
    setView('study');
  };

  const launchCBT = (subjectId?: SubjectId, sectionOverride?: AcademicSectionId | 'all') => {
    if (sectionOverride) setAcademicSection(sectionOverride);
    setReviewAttemptId(null);
    setActiveAssignedExam(null);
    setCbtPreselectedSubject(subjectId);
    setView('cbt');
  };

  const launchAssignedExam = (exam: AssignedExam) => {
    setReviewAttemptId(null);
    setCbtPreselectedSubject(undefined);
    setActiveAssignedExam(exam);
    setView('cbt');
  };

  const openAttemptReview = (attemptId: string) => {
    setActiveAssignedExam(null);
    setReviewAttemptId(attemptId);
    setView('cbt');
  };

  const navItems: { id: AppView; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'study', label: 'Study Hub' },
    { id: 'cbt', label: 'CBT Exam' },
    { id: 'bank', label: 'Question Bank' },
    { id: 'analytics', label: 'Analytics' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-sky-50/60 text-slate-900">
      {/* Top Bar Contract: Zone 1 (Logo + Wordmark) — Zone 2 (5 Links) — Zone 3 (1 Primary CTA) */}
      <header className="bg-sky-600 text-white border-b border-sky-700/30 print:hidden">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Single-line Logo + School Name */}
          <button
            type="button"
            disabled={isExamActive}
            onClick={() => {
              setReviewAttemptId(null);
              setActiveAssignedExam(null);
              setView('overview');
            }}
            className="inline-flex items-center gap-2 font-display text-xs sm:text-sm lg:text-base font-bold tracking-tight text-white min-w-0 cursor-pointer disabled:cursor-default"
          >
            <img
              src={SCHOOL_LOGO_URL}
              alt="Bestowe Private Schools crest"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-white p-0.5 object-contain shrink-0"
            />
            <span className="truncate">BESTOWE PRIVATE SCHOOLS</span>
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          {!isExamActive ? (
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-medium shrink-0"
            >
              {navItems.map((item) => {
                const isActive = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id !== 'cbt') {
                        setReviewAttemptId(null);
                        setActiveAssignedExam(null);
                      }
                      setView(item.id);
                    }}
                    className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-white text-white font-semibold'
                        : 'border-transparent text-sky-100 hover:text-white hover:border-sky-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="hidden lg:flex items-center text-xs font-medium text-sky-100 whitespace-nowrap">
              Active CBT Assessment Session
            </div>
          )}

          {/* Zone 3: Install App + Primary CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isExamActive ? (
              <>
                <PWAInstallButton variant="header" />
                <button
                  type="button"
                  onClick={() => launchCBT()}
                  className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white text-sky-700 text-xs font-semibold rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start CBT
                </button>
              </>
            ) : (
              <span className="text-xs font-medium text-sky-100 whitespace-nowrap shrink-0">
                Exam Lock On
              </span>
            )}
          </div>
        </div>

        {/* Mobile / Tablet navigation row (non-sticky so 0% sticky viewport overhead) */}
        {!isExamActive && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden bg-white border-t border-sky-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'cbt') {
                    setReviewAttemptId(null);
                    setActiveAssignedExam(null);
                  }
                  setView(item.id);
                }}
                className={`py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  view === item.id ? 'text-sky-700 font-semibold' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {view === 'overview' && (
          <OverviewView
            user={store.user}
            role={store.role}
            authBusy={store.authBusy}
            cloudLoading={store.cloudLoading}
            authError={store.authError}
            academicSection={academicSection}
            onChangeSection={setAcademicSection}
            assignedExams={store.assignedExams}
            allQuestions={store.allQuestions}
            allFlashcards={store.allFlashcards}
            examHistory={store.examHistory}
            stats={store.stats}
            onSignIn={() => void store.handleSignIn()}
            onSignOut={() => void store.handleSignOut()}
            onRefreshCloud={() => void store.refreshCloudData()}
            onNavigateStudy={navigateToStudy}
            onLaunchSubjectCBT={launchCBT}
            onLaunchAssignedExam={launchAssignedExam}
            onOpenQuestionBank={() => setView('bank')}
            onViewAttempt={openAttemptReview}
          />
        )}

        {view === 'study' && (
          <StudyHubView
            initialSection={academicSection}
            onSectionChange={setAcademicSection}
            initialSubject={studySubject}
            initialMode={studyMode}
            allFlashcards={store.allFlashcards}
            flashcardMastery={store.flashcardMastery}
            topicNotes={store.topicNotes}
            completedTopics={store.completedTopics}
            onSetCardMastery={store.setCardMastery}
            onAddFlashcard={store.addCustomFlashcard}
            onDeleteFlashcard={store.deleteCustomFlashcard}
            onSaveTopicNote={store.saveTopicNote}
            onToggleTopicCompleted={store.toggleTopicCompleted}
            onAddStudyMinutes={store.addStudyMinutes}
            onStartSubjectCBT={launchCBT}
          />
        )}

        {view === 'cbt' && (
          <CBTExamView
            allQuestions={store.allQuestions}
            assignedExams={store.assignedExams}
            examHistory={store.examHistory}
            isTeacherOrAdmin={store.isTeacherOrAdmin}
            initialSection={academicSection}
            preselectedSubject={cbtPreselectedSubject}
            activeAssignedExam={activeAssignedExam}
            onSelectAssignedExam={setActiveAssignedExam}
            onClearAssignedExam={() => setActiveAssignedExam(null)}
            activeReviewAttempt={activeReviewAttempt}
            onClearReviewAttempt={() => setReviewAttemptId(null)}
            onCompleteAttempt={store.recordExamAttempt}
            onConvertMissedToFlashcards={store.convertMissedQuestionsToFlashcards}
            onGoToStudyFlashcards={() => navigateToStudy(undefined, 'flashcards')}
            onExamActiveChange={setIsExamActive}
          />
        )}

        {view === 'bank' && (
          <QuestionBankView
            role={store.role}
            isSignedIn={Boolean(store.user)}
            isTeacherOrAdmin={store.isTeacherOrAdmin}
            initialSection={academicSection}
            allQuestions={store.allQuestions}
            assignedExams={store.assignedExams}
            schoolMembers={store.schoolMembers}
            teachersList={store.teachersList}
            onSignIn={() => void store.handleSignIn()}
            onAddQuestion={store.addCustomQuestion}
            onToggleQuestionPublish={store.toggleCloudQuestionPublish}
            onDeleteQuestion={store.deleteCustomQuestion}
            onImportQuestions={store.importQuestions}
            onCreateAssignedExam={store.createAssignedExam}
            onToggleAssignedExamPublish={store.toggleAssignedExamPublish}
            onDeleteAssignedExam={store.deleteAssignedExam}
            onGrantTeacherRole={store.grantTeacherRole}
            onRevokeTeacherRole={store.revokeTeacherRole}
          />
        )}

        {view === 'analytics' && (
          <AnalyticsView
            isSignedIn={Boolean(store.user)}
            isTeacherOrAdmin={store.isTeacherOrAdmin}
            examHistory={store.examHistory}
            schoolAttempts={store.schoolAttempts}
            studyMinutes={store.studyMinutes}
            onViewAttempt={openAttemptReview}
            onClearHistory={store.clearExamHistory}
            onLaunchCBT={() => launchCBT()}
          />
        )}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="border-t border-sky-200 bg-white mt-12 print:hidden">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <span className="font-medium text-sky-900">
            BESTOWE PRIVATE SCHOOLS · Nursery · Primary · Secondary · Educating the Whole Child for a Brighter Future
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              disabled={isExamActive}
              onClick={() => navigateToStudy()}
              className="hover:text-sky-700 cursor-pointer disabled:opacity-40"
            >
              Study Guides
            </button>
            <button
              type="button"
              disabled={isExamActive}
              onClick={() => launchCBT()}
              className="hover:text-sky-700 cursor-pointer disabled:opacity-40"
            >
              CBT Simulator
            </button>
            <button
              type="button"
              disabled={isExamActive}
              onClick={() => setView('bank')}
              className="hover:text-sky-700 cursor-pointer disabled:opacity-40"
            >
              Question Bank
            </button>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}

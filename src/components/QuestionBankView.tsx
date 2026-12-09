import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileText,
  LogIn,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { ACADEMIC_SECTIONS, SUBJECTS } from '../data/curriculum';
import { OfflineSyncError } from '../firebase';
import {
  AcademicSectionId,
  AssignedExam,
  CBTMode,
  CBTQuestion,
  QuestionDifficulty,
  SchoolMember,
  SubjectId,
  TeacherRecord,
  UserRole,
} from '../types/study';

interface QuestionBankViewProps {
  role: UserRole;
  isSignedIn: boolean;
  isTeacherOrAdmin: boolean;
  initialSection?: AcademicSectionId | 'all';
  allQuestions: CBTQuestion[];
  assignedExams: AssignedExam[];
  schoolMembers: SchoolMember[];
  teachersList: TeacherRecord[];
  onSignIn: () => void;
  onAddQuestion: (q: Omit<CBTQuestion, 'id' | 'isCustom'> & { isPublished?: boolean }) => Promise<unknown>;
  onToggleQuestionPublish: (questionId: string, nextPublished: boolean) => Promise<void>;
  onDeleteQuestion: (id: string) => Promise<void>;
  onImportQuestions: (qs: Omit<CBTQuestion, 'id' | 'isCustom'>[]) => Promise<number>;
  onCreateAssignedExam: (params: {
    title: string;
    academicSection?: AcademicSectionId;
    subjectIds: SubjectId[];
    questionIds: string[];
    durationMinutes: number;
    mode: CBTMode;
    isPublished: boolean;
  }) => Promise<AssignedExam | null>;
  onToggleAssignedExamPublish: (examId: string, nextPublished: boolean) => Promise<void>;
  onDeleteAssignedExam: (examId: string) => Promise<void>;
  onGrantTeacherRole: (uid: string, displayName: string) => Promise<void>;
  onRevokeTeacherRole: (uid: string) => Promise<void>;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  role,
  isSignedIn,
  isTeacherOrAdmin,
  initialSection = 'all',
  allQuestions,
  assignedExams,
  schoolMembers,
  teachersList,
  onSignIn,
  onAddQuestion,
  onToggleQuestionPublish,
  onDeleteQuestion,
  onImportQuestions,
  onCreateAssignedExam,
  onToggleAssignedExamPublish,
  onDeleteAssignedExam,
  onGrantTeacherRole,
  onRevokeTeacherRole,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState<AcademicSectionId | 'all'>(initialSection);
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | QuestionDifficulty>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [showExamBuilder, setShowExamBuilder] = useState(false);
  const [showTeacherManager, setShowTeacherManager] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Bulk Paste State
  const [bulkSection, setBulkSection] = useState<AcademicSectionId>(
    initialSection === 'all' ? 'primary' : initialSection
  );
  const [bulkSubjectId, setBulkSubjectId] = useState<SubjectId>('mathematics');
  const [bulkTopic, setBulkTopic] = useState('');
  const [bulkDifficulty, setBulkDifficulty] = useState<QuestionDifficulty>('Intermediate');
  const [bulkText, setBulkText] = useState(
    'Q: Which fraction is equal to one half?\nA) 1/3\nB) 2/4\nC) 3/4\nD) 2/5\nAnswer: B\nExplanation: Dividing numerator and denominator of 2/4 by 2 gives 1/2.'
  );

  // Question Authoring Form State
  const [academicSection, setAcademicSection] = useState<AcademicSectionId>(
    initialSection === 'all' ? 'primary' : initialSection
  );
  const [subjectId, setSubjectId] = useState<SubjectId>('mathematics');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('Intermediate');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [publishImmediately, setPublishImmediately] = useState(true);

  // Assigned Exam Builder State
  const [examTitle, setExamTitle] = useState('');
  const [examSection, setExamSection] = useState<AcademicSectionId>(
    initialSection === 'all' ? 'primary' : initialSection
  );
  const [examDuration, setExamDuration] = useState(20);
  const [examMode, setExamMode] = useState<CBTMode>('exam');
  const [examPublish, setExamPublish] = useState(true);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (sectionFilter !== 'all' && (item.academicSection ?? 'secondary') !== sectionFilter) {
        return false;
      }
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
      if (difficultyFilter !== 'All' && item.difficulty !== difficultyFilter) return false;
      if (qLower) {
        const hay = `${item.prompt} ${item.topic} ${item.options.join(' ')}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [allQuestions, sectionFilter, subjectFilter, difficultyFilter, searchQuery]);

  const subjectName = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)?.name ?? id;

  const canAuthor = isTeacherOrAdmin || !isSignedIn;

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) return;
    setSubmitting(true);
    try {
      await onAddQuestion({
        subjectId,
        academicSection,
        topic: topic.trim() || 'General',
        difficulty,
        prompt: prompt.trim(),
        options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
        correctIndex,
        explanation: explanation.trim() || 'No additional explanation provided.',
        isPublished: publishImmediately,
      });
      setTopic('');
      setPrompt('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setExplanation('');
      setCorrectIndex(0);
      setShowAddForm(false);
      setStatusMessage(
        isTeacherOrAdmin
          ? publishImmediately
            ? 'Question published to the BESTOWE PRIVATE SCHOOLS cloud bank.'
            : 'Question saved as a teacher draft in the cloud bank.'
          : 'Custom CBT question saved locally in your browser.'
      );
    } catch (err) {
      if (err instanceof OfflineSyncError) {
        setStatusMessage(err.message);
      } else {
        throw err;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportJson = () => {
    const exportPayload = filteredQuestions.map(
      ({ id: _id, isCustom: _c, isCloud: _cl, authorId: _a, authorName: _an, isPublished: _p, ...rest }) =>
        rest
    );
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bestower-questions-${subjectFilter}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${exportPayload.length} questions as JSON.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error('Expected a JSON array of questions.');

      const validSubjectIds = new Set(SUBJECTS.map((s) => s.id));
      const sanitized: Omit<CBTQuestion, 'id' | 'isCustom'>[] = [];

      for (const raw of parsed) {
        if (
          raw &&
          typeof raw.prompt === 'string' &&
          Array.isArray(raw.options) &&
          raw.options.length === 4 &&
          typeof raw.correctIndex === 'number' &&
          raw.correctIndex >= 0 &&
          raw.correctIndex <= 3
        ) {
          sanitized.push({
            subjectId: validSubjectIds.has(raw.subjectId) ? raw.subjectId : 'mathematics',
            topic: typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim() : 'Imported',
            difficulty:
              raw.difficulty === 'Foundational' ||
              raw.difficulty === 'Intermediate' ||
              raw.difficulty === 'Exam Level'
                ? raw.difficulty
                : 'Intermediate',
            prompt: raw.prompt.trim(),
            options: [
              String(raw.options[0]),
              String(raw.options[1]),
              String(raw.options[2]),
              String(raw.options[3]),
            ],
            correctIndex: raw.correctIndex,
            explanation:
              typeof raw.explanation === 'string' && raw.explanation.trim()
                ? raw.explanation.trim()
                : 'Imported question.',
          });
        }
      }

      if (sanitized.length === 0) {
        setStatusMessage('No valid questions found in JSON file.');
      } else {
        const count = await onImportQuestions(sanitized);
        setStatusMessage(
          isTeacherOrAdmin
            ? `Published ${count} imported question${count > 1 ? 's' : ''} to the school bank.`
            : `Imported ${count} question${count > 1 ? 's' : ''} into your local bank.`
        );
      }
    } catch {
      setStatusMessage('Could not parse JSON file. Ensure it contains an array of question objects.');
    } finally {
      e.target.value = '';
    }
  };

  const parsedBulkQuestions = useMemo(() => {
    const blocks = bulkText
      .split(/\r?\n\s*\r?\n/)
      .map((b) => b.trim())
      .filter(Boolean);

    const parsed: Omit<CBTQuestion, 'id' | 'isCustom'>[] = [];
    for (const block of blocks) {
      const lines = block
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      let qPrompt = '';
      const opts: Record<number, string> = {};
      let ansIdx = -1;
      let expl = '';

      for (const line of lines) {
        const optMatch = line.match(/^([A-Da-d])\s*[\)\.\:]\s*(.+)$/);
        const ansMatch = line.match(/^(?:answer|ans|correct)\s*[\:\-]?\s*([A-Da-d])\b/i);
        const explMatch = line.match(/^(?:explanation|expl|note)\s*[\:\-]\s*(.+)$/i);
        if (ansMatch) {
          ansIdx = ansMatch[1].toUpperCase().charCodeAt(0) - 65;
        } else if (explMatch) {
          expl = explMatch[1].trim();
        } else if (optMatch) {
          const idx = optMatch[1].toUpperCase().charCodeAt(0) - 65;
          opts[idx] = optMatch[2].trim();
        } else {
          const cleaned = line.replace(/^(?:Q\d*\s*[\:\.\)]|\d+\s*[\)\.])\s*/i, '').trim();
          qPrompt = qPrompt ? `${qPrompt} ${cleaned}` : cleaned;
        }
      }

      if (
        qPrompt &&
        opts[0] &&
        opts[1] &&
        opts[2] &&
        opts[3] &&
        ansIdx >= 0 &&
        ansIdx <= 3
      ) {
        parsed.push({
          subjectId: bulkSubjectId,
          academicSection: bulkSection,
          topic: bulkTopic.trim() || 'General',
          difficulty: bulkDifficulty,
          prompt: qPrompt,
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex: ansIdx,
          explanation: expl || 'Verified school assessment item.',
        });
      }
    }
    return parsed;
  }, [bulkText, bulkSubjectId, bulkSection, bulkTopic, bulkDifficulty]);

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedBulkQuestions.length === 0) return;
    setSubmitting(true);
    try {
      const count = await onImportQuestions(parsedBulkQuestions);
      setShowBulkPaste(false);
      setStatusMessage(
        isTeacherOrAdmin
          ? `Published ${count} pasted question${count > 1 ? 's' : ''} to BESTOWE PRIVATE SCHOOLS bank.`
          : `Saved ${count} pasted question${count > 1 ? 's' : ''} locally.`
      );
    } catch (err) {
      if (err instanceof OfflineSyncError) {
        setStatusMessage(err.message);
      } else {
        throw err;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelectQuestionForExam = (qId: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId].slice(0, 100)
    );
  };

  const selectFilteredForExam = () => {
    const ids = filteredQuestions.slice(0, 50).map((q) => q.id);
    setSelectedQuestionIds(ids);
    setShowExamBuilder(true);
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || selectedQuestionIds.length === 0) return;
    setSubmitting(true);
    try {
      const qMap = new Map(allQuestions.map((q) => [q.id, q]));
      const subjectIds = Array.from(
        new Set(
          selectedQuestionIds
            .map((id) => qMap.get(id)?.subjectId)
            .filter((s): s is SubjectId => Boolean(s))
        )
      );
      const created = await onCreateAssignedExam({
        title: examTitle.trim(),
        academicSection: examSection,
        subjectIds: subjectIds.length > 0 ? subjectIds : ['mathematics'],
        questionIds: selectedQuestionIds,
        durationMinutes: examDuration,
        mode: examMode,
        isPublished: examPublish,
      });
      if (created) {
        setExamTitle('');
        setSelectedQuestionIds([]);
        setShowExamBuilder(false);
        setStatusMessage(
          examPublish
            ? `Assigned exam "${created.title}" published for BESTOWE PRIVATE SCHOOLS students.`
            : `Assigned exam "${created.title}" saved as a draft.`
        );
      }
    } catch (err) {
      if (err instanceof OfflineSyncError) {
        setStatusMessage(err.message);
      } else {
        throw err;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const teacherUidSet = useMemo(() => new Set(teachersList.map((t) => t.uid)), [teachersList]);
  const letters = ['A', 'B', 'C', 'D'];

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-sky-200 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            Question Bank &amp; Exam Authoring
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {isTeacherOrAdmin
              ? `Teacher workspace · ${allQuestions.length} school & curriculum questions ready to assign.`
              : `Browse ${allQuestions.length} published BESTOWER PRIVATE SCHOOL and curriculum questions.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {role === 'admin' && (
            <button
              type="button"
              onClick={() => setShowTeacherManager((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showTeacherManager ? 'Close Teachers' : 'Manage Teachers'}</span>
            </button>
          )}

          {isTeacherOrAdmin && (
            <button
              type="button"
              onClick={() => setShowExamBuilder((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showExamBuilder ? 'Close Exam Builder' : 'Assign CBT Exam'}</span>
            </button>
          )}

          {canAuthor && (
            <>
              <button
                type="button"
                onClick={() => setShowBulkPaste((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showBulkPaste ? 'Close Bulk Paste' : 'Bulk Paste'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Import JSON</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-300 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          {canAuthor && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showAddForm ? 'Close Form' : 'New Question'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Guidance Banner */}
      {!isSignedIn && (
        <div className="bg-white border border-sky-200 rounded-xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-slate-900">
              Sign in as a Teacher or Admin to publish questions to all students
            </p>
            <p className="text-xs text-slate-600">
              Questions added while signed out are saved only on this device. Sign in with Google to sync across BESTOWER PRIVATE SCHOOL.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign In with Google</span>
          </button>
        </div>
      )}

      {isSignedIn && !isTeacherOrAdmin && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 sm:px-6 text-xs text-sky-900">
          Signed in as a <strong>Student</strong>. You can search, filter, and study published BESTOWER PRIVATE SCHOOL questions below. Teachers and School Admins can publish new questions and assign CBT exams.
        </div>
      )}

      {statusMessage && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex items-center justify-between text-sm text-sky-900">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs font-semibold text-sky-800 hover:text-sky-950 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Admin-only: Teacher Role Management */}
      {role === 'admin' && showTeacherManager && (
        <section className="bg-white border border-sky-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-100 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Manage BESTOWER Teacher Access
              </h2>
              <p className="text-xs text-slate-600">
                Grant Teacher privileges to signed-in staff so they can publish questions, set CBT exams, and view the student gradebook.
              </p>
            </div>
            <span className="text-xs font-mono text-sky-700 tabular-nums">
              {teachersList.length} active teacher{teachersList.length === 1 ? '' : 's'}
            </span>
          </div>

          {schoolMembers.length === 0 ? (
            <p className="text-xs text-slate-500">
              No school members have signed in yet. Once teachers sign in with Google, they will appear here for one-click authorization.
            </p>
          ) : (
            <div className="divide-y divide-sky-100">
              {schoolMembers.map((member) => {
                const isTeacher = teacherUidSet.has(member.uid);
                return (
                  <div
                    key={member.uid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {member.displayName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">
                        ID: {member.uid} · {isTeacher ? 'Teacher Access Granted' : 'Student Account'}
                      </p>
                    </div>
                    {isTeacher ? (
                      <button
                        type="button"
                        onClick={() => void onRevokeTeacherRole(member.uid)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 whitespace-nowrap cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Revoke Teacher</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onGrantTeacherRole(member.uid, member.displayName)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 whitespace-nowrap cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Grant Teacher Access</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Teacher/Admin Assigned CBT Exam Builder */}
      {isTeacherOrAdmin && showExamBuilder && (
        <section className="bg-white border border-sky-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Assign CBT Exam to Students
              </h2>
              <p className="text-xs text-slate-600">
                Check questions from the directory below (or click Select Filtered Questions) to assemble a timed school exam.
              </p>
            </div>
            <button
              type="button"
              onClick={selectFilteredForExam}
              className="px-3 py-1.5 text-xs font-medium text-sky-700 border border-sky-200 rounded-lg hover:bg-sky-50 whitespace-nowrap cursor-pointer"
            >
              Select Filtered ({Math.min(50, filteredQuestions.length)})
            </button>
          </div>

          <form onSubmit={handleCreateExam} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Exam Title
                </label>
                <input
                  required
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g., Primary 5 Mid-Term Mathematics CBT"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Academic Section
                </label>
                <select
                  value={examSection}
                  onChange={(e) => setExamSection(e.target.value as AcademicSectionId)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {ACADEMIC_SECTIONS.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={examDuration}
                  onChange={(e) => setExamDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mode
                </label>
                <select
                  value={examMode}
                  onChange={(e) => setExamMode(e.target.value as CBTMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="exam">Strict Timed CBT</option>
                  <option value="practice">Guided Practice</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-5">
                <span className="text-xs font-mono font-semibold text-sky-800 tabular-nums">
                  {selectedQuestionIds.length} question{selectedQuestionIds.length === 1 ? '' : 's'} selected
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={examPublish}
                    onChange={(e) => setExamPublish(e.target.checked)}
                    className="rounded border-sky-300 accent-sky-600"
                  />
                  <span>Publish immediately to students</span>
                </label>
              </div>

              <div className="flex items-center gap-3">
                {selectedQuestionIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedQuestionIds([])}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || selectedQuestionIds.length === 0 || !examTitle.trim()}
                  className="px-5 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? 'Publishing...' : 'Publish Assigned Exam'}
                </button>
              </div>
            </div>
          </form>

          {assignedExams.length > 0 && (
            <div className="pt-4 border-t border-sky-100 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Existing Assigned CBT Exams ({assignedExams.length})
              </h3>
              <div className="divide-y divide-sky-100 border border-sky-100 rounded-lg">
                {assignedExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{ex.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {ex.questionIds.length} questions · {ex.durationMinutes} min ·{' '}
                        {ex.isPublished ? 'Published to Students' : 'Draft'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onToggleAssignedExamPublish(ex.id, !ex.isPublished)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-sky-200 text-sky-800 rounded-lg hover:bg-sky-50 cursor-pointer"
                      >
                        {ex.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${ex.title}`}
                        onClick={() => void onDeleteAssignedExam(ex.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Bulk Paste Questions Panel */}
      {canAuthor && showBulkPaste && (
        <form
          onSubmit={handleBulkSubmit}
          className="bg-white border border-sky-200 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Bulk Paste CBT Questions
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Paste multiple-choice questions separated by a blank line. Each block needs a question, options A–D, and an Answer letter.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums">
              {parsedBulkQuestions.length} valid question{parsedBulkQuestions.length === 1 ? '' : 's'} detected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Academic Section
              </label>
              <select
                value={bulkSection}
                onChange={(e) => setBulkSection(e.target.value as AcademicSectionId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {ACADEMIC_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={bulkSubjectId}
                onChange={(e) => setBulkSubjectId(e.target.value as SubjectId)}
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
                value={bulkTopic}
                onChange={(e) => setBulkTopic(e.target.value)}
                placeholder="e.g., Fractions & Decimals"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
              <select
                value={bulkDifficulty}
                onChange={(e) => setBulkDifficulty(e.target.value as QuestionDifficulty)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="Foundational">Foundational</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Exam Level">Exam Level</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Questions Text (separate each question with an empty line)
            </label>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowBulkPaste(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || parsedBulkQuestions.length === 0}
              className="px-5 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 disabled:opacity-40 cursor-pointer"
            >
              {submitting
                ? 'Publishing...'
                : `Publish ${parsedBulkQuestions.length} Parsed Question${parsedBulkQuestions.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
      )}

      {/* Question Authoring Form */}
      {canAuthor && showAddForm && (
        <form
          onSubmit={handleSubmitQuestion}
          className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-display text-lg font-semibold text-slate-900">
            {isTeacherOrAdmin ? 'Publish New School CBT Question' : 'Author Custom CBT Question'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Academic Section
              </label>
              <select
                value={academicSection}
                onChange={(e) => setAcademicSection(e.target.value as AcademicSectionId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {ACADEMIC_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value as SubjectId)}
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
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Linear Equations"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="Foundational">Foundational</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Exam Level">Exam Level</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Question Stem</label>
            <textarea
              required
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Write the full question stem..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: 'Option A', value: optA, setter: setOptA },
              { label: 'Option B', value: optB, setter: setOptB },
              { label: 'Option C', value: optC, setter: setOptC },
              { label: 'Option D', value: optD, setter: setOptD },
            ].map((field, idx) => (
              <div key={field.label}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {field.label} {correctIndex === idx ? '(Marked Correct)' : ''}
                </label>
                <input
                  required
                  type="text"
                  value={field.value}
                  onChange={(e) => field.setter(e.target.value)}
                  placeholder={`Enter ${field.label}`}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correct Option</label>
              <select
                value={correctIndex}
                onChange={(e) => setCorrectIndex(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value={0}>Option A</option>
                <option value={1}>Option B</option>
                <option value={2}>Option C</option>
                <option value={3}>Option D</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Step-by-Step Explanation
              </label>
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Explain why the correct answer holds..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {isTeacherOrAdmin ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="rounded border-sky-300 accent-sky-600"
                />
                <span>Publish immediately to BESTOWER students</span>
              </label>
            ) : (
              <span className="text-xs text-slate-500">Saved in browser storage</span>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 disabled:opacity-40 cursor-pointer"
              >
                {submitting
                  ? 'Saving...'
                  : isTeacherOrAdmin
                  ? 'Save to School Bank'
                  : 'Save to Question Bank'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-sky-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-sky-500 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions by keyword, topic, or formula..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-sky-200 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value as AcademicSectionId | 'all')}
          className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="all">All Sections</option>
          {ACADEMIC_SECTIONS.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.name}
            </option>
          ))}
        </select>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
          className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="all">All Subjects</option>
          {SUBJECTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as 'All' | QuestionDifficulty)}
          className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="All">All Difficulties</option>
          <option value="Foundational">Foundational</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Exam Level">Exam Level</option>
        </select>
      </div>

      {/* Question Directory */}
      <div className="space-y-3">
        <p className="text-xs text-slate-500 tabular-nums">
          Showing {filteredQuestions.length} of {allQuestions.length} questions
        </p>

        {filteredQuestions.length === 0 ? (
          <div className="bg-white border border-sky-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No questions match your search criteria.
          </div>
        ) : (
          <div className="bg-white border border-sky-200 rounded-xl divide-y divide-sky-100">
            {filteredQuestions.map((item) => {
              const isOpen = expandedId === item.id;
              const isSelectedForExam = selectedQuestionIds.includes(item.id);
              const canManageItem =
                (item.isCloud && isTeacherOrAdmin) || (item.isCustom && !isSignedIn);

              return (
                <div key={item.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      {isTeacherOrAdmin && showExamBuilder && (
                        <button
                          type="button"
                          aria-label={
                            isSelectedForExam ? 'Remove from exam selection' : 'Add to exam selection'
                          }
                          onClick={() => toggleSelectQuestionForExam(item.id)}
                          className="mt-1 text-sky-700 hover:text-sky-900 shrink-0 cursor-pointer"
                        >
                          {isSelectedForExam ? (
                            <CheckSquare className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      <div className="space-y-1.5 min-w-0">
                        <p className="text-xs text-slate-500 capitalize">
                          {item.academicSection ?? 'secondary'} · {subjectName(item.subjectId)} · {item.topic} · {item.difficulty}
                          {item.isCloud
                            ? ` · School Cloud${item.authorName ? ` (${item.authorName})` : ''}${
                                item.isPublished === false ? ' · Draft' : ''
                              }`
                            : item.isCustom
                            ? ' · Local Custom'
                            : ''}
                        </p>
                        <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed">
                          {item.prompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.isCloud && isTeacherOrAdmin && (
                        <button
                          type="button"
                          title={item.isPublished ? 'Unpublish draft' : 'Publish to students'}
                          onClick={() =>
                            void onToggleQuestionPublish(item.id, item.isPublished === false)
                          }
                          className="p-2 text-slate-500 hover:text-sky-700 transition-colors cursor-pointer"
                        >
                          {item.isPublished === false ? (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                      {canManageItem && (
                        <button
                          type="button"
                          aria-label="Delete question"
                          onClick={() => void onDeleteQuestion(item.id)}
                          className="p-2 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : item.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isOpen ? 'Hide Key' : 'Answer Key'}</span>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {item.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`px-3 py-2 rounded-lg border text-xs sm:text-sm flex items-start gap-2 ${
                              idx === item.correctIndex
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <span className="font-mono font-semibold">{letters[idx]}.</span>
                            <span>{opt}</span>
                          </div>
                        ))}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        <strong className="text-slate-900">Explanation: </strong>
                        {item.explanation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

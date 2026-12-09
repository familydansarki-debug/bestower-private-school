export type AcademicSectionId = 'nursery' | 'primary' | 'secondary';

export interface AcademicSectionMeta {
  id: AcademicSectionId;
  name: string;
  ageRange: string;
  description: string;
}

export type SubjectId =
  | 'mathematics'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'computer-science'
  | 'english';

export interface SubjectMeta {
  id: SubjectId;
  name: string;
  shortName: string;
  description: string;
  examCode: string;
}

export interface StudyFormula {
  label: string;
  expression: string;
  note: string;
}

export interface StudyTopic {
  id: string;
  subjectId: SubjectId;
  academicSection?: AcademicSectionId;
  title: string;
  summary: string;
  keyPrinciples: string[];
  formulas: StudyFormula[];
  workedExample: {
    problem: string;
    steps: string[];
    answer: string;
  };
  estimatedMinutes: number;
}

export type FlashcardMastery = 'new' | 'learning' | 'mastered';

export interface Flashcard {
  id: string;
  subjectId: SubjectId;
  academicSection?: AcademicSectionId;
  topic: string;
  front: string;
  back: string;
  formula?: string;
  isCustom?: boolean;
}

export type QuestionDifficulty = 'Foundational' | 'Intermediate' | 'Exam Level';

export interface CBTQuestion {
  id: string;
  subjectId: SubjectId;
  academicSection?: AcademicSectionId;
  topic: string;
  difficulty: QuestionDifficulty;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  isCustom?: boolean;
  isCloud?: boolean;
  isPublished?: boolean;
  authorId?: string;
  authorName?: string;
}

export type CBTMode = 'exam' | 'practice';

export interface CBTExamConfig {
  title: string;
  subjectIds: SubjectId[];
  difficultyFilter: 'All' | QuestionDifficulty;
  questionCount: number;
  durationMinutes: number;
  mode: CBTMode;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export interface CBTPreparedQuestion extends CBTQuestion {
  originalCorrectIndex: number;
}

export interface CBTQuestionState {
  selectedOption: number | null;
  markedForReview: boolean;
  visited: boolean;
  checkedInPractice?: boolean;
}

export interface CBTAttemptQuestionResult {
  questionId: string;
  subjectId: SubjectId;
  topic: string;
  difficulty: QuestionDifficulty;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  selectedOption: number | null;
  markedForReview: boolean;
  explanation: string;
}

export interface CBTAttemptRecord {
  id: string;
  studentId?: string;
  studentName?: string;
  assignedExamId?: string;
  title: string;
  mode: CBTMode;
  subjectIds: SubjectId[];
  completedAt: string;
  durationSeconds: number;
  allocatedSeconds: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  results: CBTAttemptQuestionResult[];
  isCloud?: boolean;
}

export type UserRole = 'guest' | 'student' | 'teacher' | 'admin';

export interface SchoolMember {
  uid: string;
  displayName: string;
  createdAt?: string;
}

export interface TeacherRecord {
  uid: string;
  displayName: string;
  assignedBy: string;
  createdAt?: string;
}

export interface AssignedExam {
  id: string;
  title: string;
  academicSection?: AcademicSectionId;
  subjectIds: SubjectId[];
  questionIds: string[];
  durationMinutes: number;
  mode: CBTMode;
  isPublished: boolean;
  authorId: string;
  authorName: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AppView = 'overview' | 'study' | 'cbt' | 'bank' | 'analytics';

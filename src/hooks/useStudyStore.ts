import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { INITIAL_FLASHCARDS, INITIAL_QUESTIONS } from '../data/curriculum';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OfflineSyncError,
  OperationType,
  SCHOOL_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import {
  AcademicSectionId,
  AssignedExam,
  CBTAttemptQuestionResult,
  CBTAttemptRecord,
  CBTMode,
  CBTQuestion,
  Flashcard,
  FlashcardMastery,
  QuestionDifficulty,
  SchoolMember,
  SubjectId,
  TeacherRecord,
  UserRole,
} from '../types/study';

interface PersistedStudyState {
  customQuestions: CBTQuestion[];
  customFlashcards: Flashcard[];
  flashcardMastery: Record<string, FlashcardMastery>;
  topicNotes: Record<string, string>;
  completedTopics: string[];
  examHistory: CBTAttemptRecord[];
  studyMinutes: number;
}

const STORAGE_KEY = 'scholardesk_study_cbt_v1';

const DEFAULT_STATE: PersistedStudyState = {
  customQuestions: [],
  customFlashcards: [],
  flashcardMastery: {},
  topicNotes: {},
  completedTopics: [],
  examHistory: [],
  studyMinutes: 0,
};

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).replace(/[^a-zA-Z0-9]/g, 'x');
  return `${prefix}-${Date.now()}-${rand}`;
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function reportOrThrowFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreOfflineError(error)) {
    throw new OfflineSyncError();
  }
  handleFirestoreError(error, operationType, path);
}

async function runWithTargetRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Target ID already exists')) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return await fn();
    }
    throw err;
  }
}

function loadInitialState(): PersistedStudyState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedStudyState>;
    return {
      customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
      customFlashcards: Array.isArray(parsed.customFlashcards) ? parsed.customFlashcards : [],
      flashcardMastery:
        parsed.flashcardMastery && typeof parsed.flashcardMastery === 'object'
          ? parsed.flashcardMastery
          : {},
      topicNotes:
        parsed.topicNotes && typeof parsed.topicNotes === 'object' ? parsed.topicNotes : {},
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      studyMinutes: typeof parsed.studyMinutes === 'number' ? parsed.studyMinutes : 0,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useStudyStore() {
  const [localState, setLocalState] = useState<PersistedStudyState>(loadInitialState);

  // Firebase Auth & Cloud State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('guest');
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cloudQuestions, setCloudQuestions] = useState<CBTQuestion[]>([]);
  const [assignedExams, setAssignedExams] = useState<AssignedExam[]>([]);
  const [cloudMyAttempts, setCloudMyAttempts] = useState<CBTAttemptRecord[]>([]);
  const [schoolAttempts, setSchoolAttempts] = useState<CBTAttemptRecord[]>([]);

  const [cloudMastery, setCloudMastery] = useState<Record<string, FlashcardMastery>>({});
  const [cloudTopicNotes, setCloudTopicNotes] = useState<Record<string, string>>({});
  const [cloudCompletedTopics, setCloudCompletedTopics] = useState<string[]>([]);
  const [cloudCustomFlashcards, setCloudCustomFlashcards] = useState<Flashcard[]>([]);
  const [cloudStudyMinutes, setCloudStudyMinutes] = useState<number>(0);

  const [schoolMembers, setSchoolMembers] = useState<SchoolMember[]>([]);
  const [teachersList, setTeachersList] = useState<TeacherRecord[]>([]);

  const progressInitializedRef = useRef<string | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(localState));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [localState]);

  const loadCloudDataForUser = useCallback(async (currentUser: User) => {
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    const runSync = (async () => {
    const uid = currentUser.uid;
    const isVerified = currentUser.emailVerified === true;
    const isAdminUser = isVerified && currentUser.email === SCHOOL_ADMIN_EMAIL;
    const safeDisplayName =
      (currentUser.displayName || currentUser.email?.split('@')[0] || 'School Member')
        .trim()
        .slice(0, 120) || 'School Member';

    setCloudLoading(true);
    setAuthError(null);
    setRole(isAdminUser ? 'admin' : 'student');
    try {
      // 1. Bootstrap user directory + private PII records
      if (isVerified) {
        const userRef = doc(db, 'users', uid);
        let userSnap;
        try {
          userSnap = await runWithTargetRetry(() => getDoc(userRef));
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
        if (!userSnap.exists()) {
          try {
            await setDoc(userRef, {
              uid,
              displayName: safeDisplayName,
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            reportOrThrowFirestoreError(err, OperationType.CREATE, `users/${uid}`);
          }
        }

        if (currentUser.email) {
          const privRef = doc(db, 'users', uid, 'private', 'info');
          let privSnap;
          try {
            privSnap = await getDoc(privRef);
          } catch (err) {
            reportOrThrowFirestoreError(err, OperationType.GET, `users/${uid}/private/info`);
          }
          if (!privSnap.exists()) {
            try {
              await setDoc(privRef, {
                uid,
                email: currentUser.email.slice(0, 254),
                createdAt: serverTimestamp(),
              });
            } catch (err) {
              reportOrThrowFirestoreError(err, OperationType.CREATE, `users/${uid}/private/info`);
            }
          }
        }
      }

      // 2. Resolve Role (admin -> teacher -> student)
      let resolvedRole: UserRole = 'student';
      if (isAdminUser) {
        resolvedRole = 'admin';
      } else {
        const teacherRef = doc(db, 'teachers', uid);
        try {
          const teacherSnap = await getDoc(teacherRef);
          if (teacherSnap.exists()) {
            resolvedRole = 'teacher';
          }
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.GET, `teachers/${uid}`);
        }
      }
      setRole(resolvedRole);
      const isTeacherOrAdmin = resolvedRole === 'teacher' || resolvedRole === 'admin';

      // 3. Load Personal Progress
      const progRef = doc(db, 'studentProgress', uid);
      let progSnap;
      try {
        progSnap = await getDoc(progRef);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.GET, `studentProgress/${uid}`);
      }

      if (progSnap.exists()) {
        const data = progSnap.data();
        const masteryMap: Record<string, FlashcardMastery> = {};
        const mastered = Array.isArray(data.masteredCardIds) ? data.masteredCardIds : [];
        const learning = Array.isArray(data.learningCardIds) ? data.learningCardIds : [];
        for (const id of learning) {
          if (typeof id === 'string') masteryMap[id] = 'learning';
        }
        for (const id of mastered) {
          if (typeof id === 'string') masteryMap[id] = 'mastered';
        }
        setCloudMastery(masteryMap);
        setCloudCompletedTopics(
          Array.isArray(data.completedTopics)
            ? data.completedTopics.filter((t): t is string => typeof t === 'string')
            : []
        );
        setCloudStudyMinutes(typeof data.studyMinutes === 'number' ? data.studyMinutes : 0);
        progressInitializedRef.current = uid;
      } else if (isVerified) {
        try {
          await setDoc(progRef, {
            uid,
            masteredCardIds: [],
            learningCardIds: [],
            completedTopics: [],
            studyMinutes: 0,
            updatedAt: serverTimestamp(),
          });
          progressInitializedRef.current = uid;
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.CREATE, `studentProgress/${uid}`);
        }
        setCloudMastery({});
        setCloudCompletedTopics([]);
        setCloudStudyMinutes(0);
      }

      // 4. Load Personal Topic Notes & Custom Flashcards
      try {
        const notesQ = query(
          collection(db, 'studentProgress', uid, 'topicNotes'),
          where('ownerId', '==', uid),
          limit(100)
        );
        const notesSnap = await getDocs(notesQ);
        const notesMap: Record<string, string> = {};
        notesSnap.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.topicId === 'string' && typeof d.content === 'string') {
            notesMap[d.topicId] = d.content;
          }
        });
        setCloudTopicNotes(notesMap);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.LIST, `studentProgress/${uid}/topicNotes`);
      }

      try {
        const fcQ = query(
          collection(db, 'studentProgress', uid, 'flashcards'),
          where('ownerId', '==', uid),
          limit(200)
        );
        const fcSnap = await getDocs(fcQ);
        const loadedCards: Flashcard[] = [];
        fcSnap.forEach((docSnap) => {
          const d = docSnap.data();
          loadedCards.push({
            id: docSnap.id,
            subjectId: d.subjectId as SubjectId,
            topic: String(d.topic ?? 'General'),
            front: String(d.front ?? ''),
            back: String(d.back ?? ''),
            formula: typeof d.formula === 'string' ? d.formula : undefined,
            isCustom: true,
          });
        });
        setCloudCustomFlashcards(loadedCards);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.LIST, `studentProgress/${uid}/flashcards`);
      }

      // 5. Load Shared BESTOWER Question Bank
      try {
        const qQuery = isTeacherOrAdmin
          ? query(collection(db, 'questions'), limit(100))
          : query(collection(db, 'questions'), where('isPublished', '==', true), limit(100));
        const qSnap = await getDocs(qQuery);
        const loadedQuestions: CBTQuestion[] = [];
        qSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const opts = Array.isArray(d.options) ? d.options : ['', '', '', ''];
          const rawSection = d.academicSection;
          const academicSection: AcademicSectionId | undefined =
            rawSection === 'nursery' || rawSection === 'primary' || rawSection === 'secondary'
              ? rawSection
              : undefined;
          loadedQuestions.push({
            id: docSnap.id,
            subjectId: d.subjectId as SubjectId,
            academicSection,
            topic: String(d.topic ?? 'General'),
            difficulty: (d.difficulty as QuestionDifficulty) ?? 'Intermediate',
            prompt: String(d.prompt ?? ''),
            options: [
              String(opts[0] ?? ''),
              String(opts[1] ?? ''),
              String(opts[2] ?? ''),
              String(opts[3] ?? ''),
            ],
            correctIndex: typeof d.correctIndex === 'number' ? d.correctIndex : 0,
            explanation: String(d.explanation ?? ''),
            isCloud: true,
            isPublished: Boolean(d.isPublished),
            authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
            authorName: typeof d.authorName === 'string' ? d.authorName : undefined,
          });
        });
        setCloudQuestions(loadedQuestions);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.LIST, 'questions');
      }

      // 6. Load Teacher-Assigned CBT Exams
      try {
        const examsQ = isTeacherOrAdmin
          ? query(collection(db, 'assignedExams'), limit(50))
          : query(collection(db, 'assignedExams'), where('isPublished', '==', true), limit(50));
        const examsSnap = await getDocs(examsQ);
        const loadedExams: AssignedExam[] = [];
        examsSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const rawSection = d.academicSection;
          const academicSection: AcademicSectionId | undefined =
            rawSection === 'nursery' || rawSection === 'primary' || rawSection === 'secondary'
              ? rawSection
              : undefined;
          loadedExams.push({
            id: docSnap.id,
            title: String(d.title ?? 'Assigned Assessment'),
            academicSection,
            subjectIds: Array.isArray(d.subjectIds) ? (d.subjectIds as SubjectId[]) : ['mathematics'],
            questionIds: Array.isArray(d.questionIds)
              ? d.questionIds.filter((x): x is string => typeof x === 'string')
              : [],
            durationMinutes: typeof d.durationMinutes === 'number' ? d.durationMinutes : 15,
            mode: (d.mode as CBTMode) === 'practice' ? 'practice' : 'exam',
            isPublished: Boolean(d.isPublished),
            authorId: String(d.authorId ?? ''),
            authorName: String(d.authorName ?? 'Teacher'),
            createdAt: toIsoString(d.createdAt),
            updatedAt: toIsoString(d.updatedAt),
          });
        });
        loadedExams.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
        setAssignedExams(loadedExams);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.LIST, 'assignedExams');
      }

      // 7. Load CBT Attempts (own + school gradebook for Teachers/Admin)
      try {
        const attemptsQ = isTeacherOrAdmin
          ? query(collection(db, 'attempts'), limit(100))
          : query(collection(db, 'attempts'), where('studentId', '==', uid), limit(50));
        const attemptsSnap = await getDocs(attemptsQ);
        const loadedAttempts: CBTAttemptRecord[] = [];
        attemptsSnap.forEach((docSnap) => {
          const d = docSnap.data();
          loadedAttempts.push({
            id: docSnap.id,
            studentId: typeof d.studentId === 'string' ? d.studentId : undefined,
            studentName: typeof d.studentName === 'string' ? d.studentName : undefined,
            assignedExamId: typeof d.assignedExamId === 'string' ? d.assignedExamId : undefined,
            title: String(d.title ?? 'CBT Assessment'),
            mode: (d.mode as CBTMode) === 'practice' ? 'practice' : 'exam',
            subjectIds: Array.isArray(d.subjectIds) ? (d.subjectIds as SubjectId[]) : ['mathematics'],
            completedAt: toIsoString(d.completedAt),
            durationSeconds: typeof d.durationSeconds === 'number' ? d.durationSeconds : 0,
            allocatedSeconds: typeof d.allocatedSeconds === 'number' ? d.allocatedSeconds : 60,
            totalQuestions: typeof d.totalQuestions === 'number' ? d.totalQuestions : 0,
            correctCount: typeof d.correctCount === 'number' ? d.correctCount : 0,
            incorrectCount: typeof d.incorrectCount === 'number' ? d.incorrectCount : 0,
            unansweredCount: typeof d.unansweredCount === 'number' ? d.unansweredCount : 0,
            scorePercent: typeof d.scorePercent === 'number' ? d.scorePercent : 0,
            results: Array.isArray(d.results) ? (d.results as CBTAttemptQuestionResult[]) : [],
            isCloud: true,
          });
        });
        loadedAttempts.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
        setCloudMyAttempts(loadedAttempts.filter((a) => a.studentId === uid));
        setSchoolAttempts(isTeacherOrAdmin ? loadedAttempts : []);
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.LIST, 'attempts');
      }

      // 8. Admin-only: load School Directory & Teacher Role Grants
      if (resolvedRole === 'admin') {
        try {
          const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
          const members: SchoolMember[] = [];
          usersSnap.forEach((docSnap) => {
            const d = docSnap.data();
            members.push({
              uid: String(d.uid ?? docSnap.id),
              displayName: String(d.displayName ?? 'Member'),
              createdAt: toIsoString(d.createdAt),
            });
          });
          setSchoolMembers(members);
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.LIST, 'users');
        }

        try {
          const teachersSnap = await getDocs(query(collection(db, 'teachers'), limit(100)));
          const tList: TeacherRecord[] = [];
          teachersSnap.forEach((docSnap) => {
            const d = docSnap.data();
            tList.push({
              uid: String(d.uid ?? docSnap.id),
              displayName: String(d.displayName ?? 'Teacher'),
              assignedBy: String(d.assignedBy ?? ''),
              createdAt: toIsoString(d.createdAt),
            });
          });
          setTeachersList(tList);
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.LIST, 'teachers');
        }
      } else {
        setSchoolMembers([]);
        setTeachersList([]);
      }
    } catch (err) {
      if (err instanceof OfflineSyncError || isFirestoreOfflineError(err)) {
        setAuthError(
          'Cloud database is currently unreachable (offline mode). Local curriculum & tests remain available — check your connection and click Sync.'
        );
        return;
      }
      throw err;
    } finally {
      setCloudLoading(false);
    }
    })();

    syncInFlightRef.current = runSync;
    try {
      await runSync;
    } finally {
      if (syncInFlightRef.current === runSync) {
        syncInFlightRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (!nextUser) {
        progressInitializedRef.current = null;
        setRole('guest');
        setCloudQuestions([]);
        setAssignedExams([]);
        setCloudMyAttempts([]);
        setSchoolAttempts([]);
        setCloudMastery({});
        setCloudTopicNotes({});
        setCloudCompletedTopics([]);
        setCloudCustomFlashcards([]);
        setCloudStudyMinutes(0);
        setSchoolMembers([]);
        setTeachersList([]);
        return;
      }
      void loadCloudDataForUser(nextUser).catch((err) => {
        setAuthError(err instanceof Error ? err.message : 'Failed to sync school portal data.');
      });
    });
    return unsubscribe;
  }, [loadCloudDataForUser]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign out failed.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshCloudData = useCallback(async () => {
    if (!user) return;
    await loadCloudDataForUser(user);
  }, [user, loadCloudDataForUser]);

  const isSignedIn = Boolean(user);
  const isTeacherOrAdmin = role === 'teacher' || role === 'admin';

  // Active data merged seamlessly depending on guest vs signed-in cloud session
  const activeFlashcardMastery = isSignedIn ? cloudMastery : localState.flashcardMastery;
  const activeTopicNotes = isSignedIn ? cloudTopicNotes : localState.topicNotes;
  const activeCompletedTopics = isSignedIn ? cloudCompletedTopics : localState.completedTopics;
  const activeExamHistory = isSignedIn ? cloudMyAttempts : localState.examHistory;
  const activeStudyMinutes = isSignedIn ? cloudStudyMinutes : localState.studyMinutes;

  const allQuestions = useMemo(() => {
    if (isSignedIn) {
      // For teachers: include drafts & published cloud questions + built-in questions
      // For students: cloudQuestions already only contains published questions + built-in questions
      return [...cloudQuestions, ...INITIAL_QUESTIONS];
    }
    return [...localState.customQuestions, ...INITIAL_QUESTIONS];
  }, [isSignedIn, cloudQuestions, localState.customQuestions]);

  const allFlashcards = useMemo(() => {
    const custom = isSignedIn ? cloudCustomFlashcards : localState.customFlashcards;
    return [...custom, ...INITIAL_FLASHCARDS];
  }, [isSignedIn, cloudCustomFlashcards, localState.customFlashcards]);

  // Persist helper for StudentProgress
  const syncStudentProgress = useCallback(
    async (
      nextMastery: Record<string, FlashcardMastery>,
      nextCompletedTopics: string[],
      nextStudyMinutes: number
    ) => {
      if (!user || !user.emailVerified) return;
      const uid = user.uid;
      const masteredCardIds = Object.entries(nextMastery)
        .filter(([, m]) => m === 'mastered')
        .map(([id]) => id)
        .slice(0, 500);
      const learningCardIds = Object.entries(nextMastery)
        .filter(([, m]) => m === 'learning')
        .map(([id]) => id)
        .slice(0, 500);
      const completed = nextCompletedTopics.slice(0, 200);
      const minutes = Math.max(0, Math.min(1000000, Math.round(nextStudyMinutes)));

      const progRef = doc(db, 'studentProgress', uid);
      try {
        if (progressInitializedRef.current === uid) {
          await updateDoc(progRef, {
            masteredCardIds,
            learningCardIds,
            completedTopics: completed,
            studyMinutes: minutes,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(progRef, {
            uid,
            masteredCardIds,
            learningCardIds,
            completedTopics: completed,
            studyMinutes: minutes,
            updatedAt: serverTimestamp(),
          });
          progressInitializedRef.current = uid;
        }
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          setAuthError('Offline mode: progress changes will sync once reconnected.');
          return;
        }
        handleFirestoreError(err, OperationType.WRITE, `studentProgress/${uid}`);
      }
    },
    [user]
  );

  const setCardMastery = useCallback(
    (cardId: string, mastery: FlashcardMastery) => {
      if (isSignedIn) {
        setCloudMastery((prev) => {
          const next = { ...prev, [cardId]: mastery };
          void syncStudentProgress(next, cloudCompletedTopics, cloudStudyMinutes);
          return next;
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          flashcardMastery: {
            ...prev.flashcardMastery,
            [cardId]: mastery,
          },
        }));
      }
    },
    [isSignedIn, cloudCompletedTopics, cloudStudyMinutes, syncStudentProgress]
  );

  const addCustomFlashcard = useCallback(
    (card: Omit<Flashcard, 'id' | 'isCustom'>) => {
      const id = makeSafeId('fc');
      const newCard: Flashcard = {
        ...card,
        id,
        isCustom: true,
      };
      if (isSignedIn && user && user.emailVerified) {
        setCloudCustomFlashcards((prev) => [newCard, ...prev]);
        const path = `studentProgress/${user.uid}/flashcards/${id}`;
        const payload: Record<string, unknown> = {
          ownerId: user.uid,
          subjectId: card.subjectId,
          topic: card.topic.trim().slice(0, 120) || 'General',
          front: card.front.trim().slice(0, 1000),
          back: card.back.trim().slice(0, 2000),
          createdAt: serverTimestamp(),
        };
        if (card.formula && card.formula.trim()) {
          payload.formula = card.formula.trim().slice(0, 300);
        }
        void setDoc(doc(db, 'studentProgress', user.uid, 'flashcards', id), payload).catch((err) => {
          if (isFirestoreOfflineError(err)) {
            setAuthError('Offline mode: flashcard saved locally; click Sync when back online.');
            return;
          }
          handleFirestoreError(err, OperationType.CREATE, path);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          customFlashcards: [newCard, ...prev.customFlashcards],
        }));
      }
      return newCard;
    },
    [isSignedIn, user]
  );

  const deleteCustomFlashcard = useCallback(
    (cardId: string) => {
      if (isSignedIn && user) {
        setCloudCustomFlashcards((prev) => prev.filter((c) => c.id !== cardId));
        setCloudMastery((prev) => {
          const next = { ...prev };
          delete next[cardId];
          void syncStudentProgress(next, cloudCompletedTopics, cloudStudyMinutes);
          return next;
        });
        const path = `studentProgress/${user.uid}/flashcards/${cardId}`;
        void deleteDoc(doc(db, 'studentProgress', user.uid, 'flashcards', cardId)).catch((err) => {
          if (isFirestoreOfflineError(err)) {
            setAuthError('Offline mode: could not sync flashcard deletion yet.');
            return;
          }
          handleFirestoreError(err, OperationType.DELETE, path);
        });
      } else {
        setLocalState((prev) => {
          const nextMastery = { ...prev.flashcardMastery };
          delete nextMastery[cardId];
          return {
            ...prev,
            customFlashcards: prev.customFlashcards.filter((c) => c.id !== cardId),
            flashcardMastery: nextMastery,
          };
        });
      }
    },
    [isSignedIn, user, cloudCompletedTopics, cloudStudyMinutes, syncStudentProgress]
  );

  const convertMissedQuestionsToFlashcards = useCallback(
    (missed: CBTAttemptQuestionResult[]): number => {
      const existingFronts = new Set(
        allFlashcards.map((c) => c.front.trim().toLowerCase())
      );
      const newCards: Flashcard[] = [];
      for (const item of missed) {
        const front = item.prompt.trim().slice(0, 1000);
        if (!front || existingFronts.has(front.toLowerCase())) continue;
        existingFronts.add(front.toLowerCase());
        newCards.push({
          id: makeSafeId('revfc'),
          subjectId: item.subjectId,
          topic: `${item.topic} (Mistake Review)`.slice(0, 120),
          front,
          back: `Answer: ${item.options[item.correctIndex]} — ${item.explanation}`.slice(0, 2000),
          isCustom: true,
        });
      }
      if (newCards.length === 0) return 0;

      if (isSignedIn && user && user.emailVerified) {
        setCloudCustomFlashcards((prev) => [...newCards, ...prev]);
        for (const card of newCards) {
          const path = `studentProgress/${user.uid}/flashcards/${card.id}`;
          void setDoc(doc(db, 'studentProgress', user.uid, 'flashcards', card.id), {
            ownerId: user.uid,
            subjectId: card.subjectId,
            topic: card.topic,
            front: card.front,
            back: card.back,
            createdAt: serverTimestamp(),
          }).catch((err) => {
            if (isFirestoreOfflineError(err)) {
              setAuthError('Offline mode: review flashcards created locally; click Sync when back online.');
              return;
            }
            handleFirestoreError(err, OperationType.CREATE, path);
          });
        }
      } else {
        setLocalState((prev) => ({
          ...prev,
          customFlashcards: [...newCards, ...prev.customFlashcards],
        }));
      }
      return newCards.length;
    },
    [allFlashcards, isSignedIn, user]
  );

  const saveTopicNote = useCallback(
    (topicId: string, note: string) => {
      const boundedNote = note.slice(0, 4000);
      if (isSignedIn && user && user.emailVerified) {
        setCloudTopicNotes((prev) => ({
          ...prev,
          [topicId]: boundedNote,
        }));
        const noteRef = doc(db, 'studentProgress', user.uid, 'topicNotes', topicId);
        const path = `studentProgress/${user.uid}/topicNotes/${topicId}`;
        void (async () => {
          try {
            const snap = await getDoc(noteRef);
            if (snap.exists()) {
              await updateDoc(noteRef, {
                content: boundedNote,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(noteRef, {
                ownerId: user.uid,
                topicId,
                content: boundedNote,
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            if (isFirestoreOfflineError(err)) {
              setAuthError('Offline mode: topic note saved in session; click Sync when back online.');
              return;
            }
            handleFirestoreError(err, OperationType.WRITE, path);
          }
        })();
      } else {
        setLocalState((prev) => ({
          ...prev,
          topicNotes: {
            ...prev.topicNotes,
            [topicId]: boundedNote,
          },
        }));
      }
    },
    [isSignedIn, user]
  );

  const toggleTopicCompleted = useCallback(
    (topicId: string) => {
      if (isSignedIn) {
        setCloudCompletedTopics((prev) => {
          const exists = prev.includes(topicId);
          const next = exists ? prev.filter((id) => id !== topicId) : [...prev, topicId];
          void syncStudentProgress(cloudMastery, next, cloudStudyMinutes);
          return next;
        });
      } else {
        setLocalState((prev) => {
          const exists = prev.completedTopics.includes(topicId);
          return {
            ...prev,
            completedTopics: exists
              ? prev.completedTopics.filter((id) => id !== topicId)
              : [...prev.completedTopics, topicId],
          };
        });
      }
    },
    [isSignedIn, cloudMastery, cloudStudyMinutes, syncStudentProgress]
  );

  // Question Authoring (Teacher/Admin writes to Firestore /questions; Guests save locally)
  const addCustomQuestion = useCallback(
    async (question: Omit<CBTQuestion, 'id' | 'isCustom'> & { isPublished?: boolean }) => {
      const id = makeSafeId('q');
      const safeTopic = question.topic.trim().slice(0, 120) || 'General';
      const safePrompt = question.prompt.trim().slice(0, 2000);
      const safeOptions: [string, string, string, string] = [
        question.options[0].trim().slice(0, 500) || 'Option A',
        question.options[1].trim().slice(0, 500) || 'Option B',
        question.options[2].trim().slice(0, 500) || 'Option C',
        question.options[3].trim().slice(0, 500) || 'Option D',
      ];
      const safeExplanation =
        question.explanation.trim().slice(0, 2000) || 'No additional explanation provided.';
      const safeCorrect = Math.max(0, Math.min(3, Math.trunc(question.correctIndex)));

      if (isSignedIn && user && isTeacherOrAdmin) {
        const authorName =
          (user.displayName || user.email?.split('@')[0] || 'Teacher').trim().slice(0, 120) ||
          'Teacher';
        const isPublished = question.isPublished ?? true;
        const newQuestion: CBTQuestion = {
          id,
          subjectId: question.subjectId,
          academicSection: question.academicSection,
          topic: safeTopic,
          difficulty: question.difficulty,
          prompt: safePrompt,
          options: safeOptions,
          correctIndex: safeCorrect,
          explanation: safeExplanation,
          isCloud: true,
          isPublished,
          authorId: user.uid,
          authorName,
        };
        try {
          const payload: Record<string, unknown> = {
            subjectId: newQuestion.subjectId,
            topic: newQuestion.topic,
            difficulty: newQuestion.difficulty,
            prompt: newQuestion.prompt,
            options: newQuestion.options,
            correctIndex: newQuestion.correctIndex,
            explanation: newQuestion.explanation,
            isPublished: newQuestion.isPublished,
            authorId: user.uid,
            authorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (question.academicSection) {
            payload.academicSection = question.academicSection;
          }
          await setDoc(doc(db, 'questions', id), payload);
          setCloudQuestions((prev) => [newQuestion, ...prev]);
          return newQuestion;
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.CREATE, `questions/${id}`);
        }
      }

      const localQuestion: CBTQuestion = {
        id,
        subjectId: question.subjectId,
        academicSection: question.academicSection,
        topic: safeTopic,
        difficulty: question.difficulty,
        prompt: safePrompt,
        options: safeOptions,
        correctIndex: safeCorrect,
        explanation: safeExplanation,
        isCustom: true,
      };
      setLocalState((prev) => ({
        ...prev,
        customQuestions: [localQuestion, ...prev.customQuestions],
      }));
      return localQuestion;
    },
    [isSignedIn, user, isTeacherOrAdmin]
  );

  const toggleCloudQuestionPublish = useCallback(
    async (questionId: string, nextPublished: boolean) => {
      if (!isTeacherOrAdmin) return;
      try {
        await updateDoc(doc(db, 'questions', questionId), {
          isPublished: nextPublished,
          updatedAt: serverTimestamp(),
        });
        setCloudQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, isPublished: nextPublished } : q))
        );
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.UPDATE, `questions/${questionId}`);
      }
    },
    [isTeacherOrAdmin]
  );

  const deleteCustomQuestion = useCallback(
    async (questionId: string) => {
      const isCloudTarget = cloudQuestions.some((q) => q.id === questionId);
      if (isCloudTarget && isTeacherOrAdmin) {
        try {
          await deleteDoc(doc(db, 'questions', questionId));
          setCloudQuestions((prev) => prev.filter((q) => q.id !== questionId));
        } catch (err) {
          reportOrThrowFirestoreError(err, OperationType.DELETE, `questions/${questionId}`);
        }
        return;
      }
      setLocalState((prev) => ({
        ...prev,
        customQuestions: prev.customQuestions.filter((q) => q.id !== questionId),
      }));
    },
    [cloudQuestions, isTeacherOrAdmin]
  );

  const importQuestions = useCallback(
    async (questionsToImport: Omit<CBTQuestion, 'id' | 'isCustom'>[]) => {
      if (isSignedIn && user && isTeacherOrAdmin) {
        const authorName =
          (user.displayName || user.email?.split('@')[0] || 'Teacher').trim().slice(0, 120) ||
          'Teacher';
        const batch = questionsToImport.slice(0, 50);
        const created: CBTQuestion[] = [];
        for (const q of batch) {
          const id = makeSafeId('impq');
          const item: CBTQuestion = {
            id,
            subjectId: q.subjectId,
            academicSection: q.academicSection,
            topic: q.topic.trim().slice(0, 120) || 'Imported',
            difficulty: q.difficulty,
            prompt: q.prompt.trim().slice(0, 2000),
            options: [
              q.options[0].trim().slice(0, 500) || 'Option A',
              q.options[1].trim().slice(0, 500) || 'Option B',
              q.options[2].trim().slice(0, 500) || 'Option C',
              q.options[3].trim().slice(0, 500) || 'Option D',
            ],
            correctIndex: Math.max(0, Math.min(3, Math.trunc(q.correctIndex))),
            explanation: q.explanation.trim().slice(0, 2000) || 'Imported question.',
            isCloud: true,
            isPublished: true,
            authorId: user.uid,
            authorName,
          };
          try {
            const payload: Record<string, unknown> = {
              subjectId: item.subjectId,
              topic: item.topic,
              difficulty: item.difficulty,
              prompt: item.prompt,
              options: item.options,
              correctIndex: item.correctIndex,
              explanation: item.explanation,
              isPublished: true,
              authorId: user.uid,
              authorName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (q.academicSection) {
              payload.academicSection = q.academicSection;
            }
            await setDoc(doc(db, 'questions', id), payload);
            created.push(item);
          } catch (err) {
            reportOrThrowFirestoreError(err, OperationType.CREATE, `questions/${id}`);
          }
        }
        setCloudQuestions((prev) => [...created, ...prev]);
        return created.length;
      }

      const stamped: CBTQuestion[] = questionsToImport.map((q) => ({
        ...q,
        id: makeSafeId('impq'),
        isCustom: true,
      }));
      setLocalState((prev) => ({
        ...prev,
        customQuestions: [...stamped, ...prev.customQuestions],
      }));
      return stamped.length;
    },
    [isSignedIn, user, isTeacherOrAdmin]
  );

  // Assigned School Exams (Teacher / Admin)
  const createAssignedExam = useCallback(
    async (params: {
      title: string;
      academicSection?: AcademicSectionId;
      subjectIds: SubjectId[];
      questionIds: string[];
      durationMinutes: number;
      mode: CBTMode;
      isPublished: boolean;
    }) => {
      if (!user || !isTeacherOrAdmin) return null;
      const id = makeSafeId('exam');
      const authorName =
        (user.displayName || user.email?.split('@')[0] || 'Teacher').trim().slice(0, 120) ||
        'Teacher';
      const subjectIds = Array.from(new Set(params.subjectIds)).slice(0, 6);
      const questionIds = Array.from(new Set(params.questionIds)).slice(0, 100);
      if (subjectIds.length === 0 || questionIds.length === 0) return null;

      const safeTitle = params.title.trim().slice(0, 160) || 'School CBT Assessment';
      const safeDuration = Math.max(5, Math.min(180, Math.round(params.durationMinutes)));

      try {
        const payload: Record<string, unknown> = {
          title: safeTitle,
          subjectIds,
          questionIds,
          durationMinutes: safeDuration,
          mode: params.mode,
          isPublished: params.isPublished,
          authorId: user.uid,
          authorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (params.academicSection) {
          payload.academicSection = params.academicSection;
        }
        await setDoc(doc(db, 'assignedExams', id), payload);
        const newExam: AssignedExam = {
          id,
          title: safeTitle,
          academicSection: params.academicSection,
          subjectIds,
          questionIds,
          durationMinutes: safeDuration,
          mode: params.mode,
          isPublished: params.isPublished,
          authorId: user.uid,
          authorName,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setAssignedExams((prev) => [newExam, ...prev]);
        return newExam;
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.CREATE, `assignedExams/${id}`);
      }
    },
    [user, isTeacherOrAdmin]
  );

  const toggleAssignedExamPublish = useCallback(
    async (examId: string, nextPublished: boolean) => {
      if (!isTeacherOrAdmin) return;
      try {
        await updateDoc(doc(db, 'assignedExams', examId), {
          isPublished: nextPublished,
          updatedAt: serverTimestamp(),
        });
        setAssignedExams((prev) =>
          prev.map((ex) => (ex.id === examId ? { ...ex, isPublished: nextPublished } : ex))
        );
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.UPDATE, `assignedExams/${examId}`);
      }
    },
    [isTeacherOrAdmin]
  );

  const deleteAssignedExam = useCallback(
    async (examId: string) => {
      if (!isTeacherOrAdmin) return;
      try {
        await deleteDoc(doc(db, 'assignedExams', examId));
        setAssignedExams((prev) => prev.filter((ex) => ex.id !== examId));
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.DELETE, `assignedExams/${examId}`);
      }
    },
    [isTeacherOrAdmin]
  );

  // Admin-only Teacher Role Grants
  const grantTeacherRole = useCallback(
    async (targetUid: string, targetDisplayName: string) => {
      if (!user || role !== 'admin') return;
      const safeName = targetDisplayName.trim().slice(0, 120) || 'Teacher';
      try {
        await setDoc(doc(db, 'teachers', targetUid), {
          uid: targetUid,
          displayName: safeName,
          assignedBy: user.uid,
          createdAt: serverTimestamp(),
        });
        setTeachersList((prev) => {
          if (prev.some((t) => t.uid === targetUid)) return prev;
          return [
            {
              uid: targetUid,
              displayName: safeName,
              assignedBy: user.uid,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.CREATE, `teachers/${targetUid}`);
      }
    },
    [user, role]
  );

  const revokeTeacherRole = useCallback(
    async (targetUid: string) => {
      if (role !== 'admin') return;
      try {
        await deleteDoc(doc(db, 'teachers', targetUid));
        setTeachersList((prev) => prev.filter((t) => t.uid !== targetUid));
      } catch (err) {
        reportOrThrowFirestoreError(err, OperationType.DELETE, `teachers/${targetUid}`);
      }
    },
    [role]
  );

  const recordExamAttempt = useCallback(
    (attempt: CBTAttemptRecord) => {
      const addedMins = Math.max(1, Math.round(attempt.durationSeconds / 60));

      if (isSignedIn && user && user.emailVerified) {
        const safeId = makeSafeId('att');
        const studentName =
          (user.displayName || user.email?.split('@')[0] || 'Student').trim().slice(0, 120) ||
          'Student';
        const boundedSubjectIds = Array.from(new Set(attempt.subjectIds)).slice(0, 6);
        const boundedResults = attempt.results.slice(0, 100).map((r) => ({
          questionId: r.questionId,
          subjectId: r.subjectId,
          topic: r.topic,
          difficulty: r.difficulty,
          prompt: r.prompt,
          options: r.options,
          correctIndex: r.correctIndex,
          selectedOption: r.selectedOption,
          markedForReview: r.markedForReview,
          explanation: r.explanation,
        }));

        const payload: Record<string, unknown> = {
          studentId: user.uid,
          studentName,
          title: attempt.title.trim().slice(0, 160) || 'CBT Assessment',
          mode: attempt.mode,
          subjectIds: boundedSubjectIds.length > 0 ? boundedSubjectIds : ['mathematics'],
          durationSeconds: Math.max(0, Math.min(86400, Math.round(attempt.durationSeconds))),
          allocatedSeconds: Math.max(60, Math.min(86400, Math.round(attempt.allocatedSeconds))),
          totalQuestions: boundedResults.length,
          correctCount: Math.max(0, Math.min(boundedResults.length, attempt.correctCount)),
          incorrectCount: Math.max(0, Math.min(boundedResults.length, attempt.incorrectCount)),
          unansweredCount: Math.max(0, Math.min(boundedResults.length, attempt.unansweredCount)),
          scorePercent: Math.max(0, Math.min(100, Math.round(attempt.scorePercent))),
          results: boundedResults,
          completedAt: serverTimestamp(),
        };

        if (attempt.assignedExamId && /^[a-zA-Z0-9_\-]+$/.test(attempt.assignedExamId)) {
          payload.assignedExamId = attempt.assignedExamId;
        }

        const storedRecord: CBTAttemptRecord = {
          ...attempt,
          id: safeId,
          studentId: user.uid,
          studentName,
          isCloud: true,
        };

        setCloudMyAttempts((prev) => [storedRecord, ...prev]);
        if (isTeacherOrAdmin) {
          setSchoolAttempts((prev) => [storedRecord, ...prev]);
        }

        setCloudStudyMinutes((prev) => {
          const nextMins = prev + addedMins;
          void syncStudentProgress(cloudMastery, cloudCompletedTopics, nextMins);
          return nextMins;
        });

        void setDoc(doc(db, 'attempts', safeId), payload).catch((err) => {
          if (isFirestoreOfflineError(err)) {
            setAuthError('Offline mode: exam attempt recorded in session; click Sync when back online.');
            return;
          }
          handleFirestoreError(err, OperationType.CREATE, `attempts/${safeId}`);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          examHistory: [attempt, ...prev.examHistory],
          studyMinutes: prev.studyMinutes + addedMins,
        }));
      }
    },
    [
      isSignedIn,
      user,
      isTeacherOrAdmin,
      cloudMastery,
      cloudCompletedTopics,
      syncStudentProgress,
    ]
  );

  const addStudyMinutes = useCallback(
    (minutes: number) => {
      if (minutes <= 0) return;
      if (isSignedIn) {
        setCloudStudyMinutes((prev) => {
          const next = prev + minutes;
          void syncStudentProgress(cloudMastery, cloudCompletedTopics, next);
          return next;
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          studyMinutes: prev.studyMinutes + minutes,
        }));
      }
    },
    [isSignedIn, cloudMastery, cloudCompletedTopics, syncStudentProgress]
  );

  const clearExamHistory = useCallback(() => {
    if (isSignedIn) {
      // Cloud attempts are immutable school records for students
      return;
    }
    setLocalState((prev) => ({
      ...prev,
      examHistory: [],
    }));
  }, [isSignedIn]);

  const stats = useMemo(() => {
    const masteredCount = allFlashcards.filter(
      (c) => activeFlashcardMastery[c.id] === 'mastered'
    ).length;
    const avgScore =
      activeExamHistory.length > 0
        ? Math.round(
            activeExamHistory.reduce((acc, item) => acc + item.scorePercent, 0) /
              activeExamHistory.length
          )
        : null;
    return {
      totalQuestions: allQuestions.length,
      customQuestionCount: isSignedIn ? cloudQuestions.length : localState.customQuestions.length,
      totalFlashcards: allFlashcards.length,
      masteredCount,
      completedTopicsCount: activeCompletedTopics.length,
      examsTaken: activeExamHistory.length,
      avgScore,
      studyMinutes: activeStudyMinutes,
    };
  }, [
    allFlashcards,
    allQuestions.length,
    activeFlashcardMastery,
    activeExamHistory,
    activeCompletedTopics.length,
    activeStudyMinutes,
    isSignedIn,
    cloudQuestions.length,
    localState.customQuestions.length,
  ]);

  return {
    // Auth & Role
    user,
    authReady,
    role,
    authBusy,
    cloudLoading,
    authError,
    isTeacherOrAdmin,
    handleSignIn,
    handleSignOut,
    refreshCloudData,

    // School Cloud Collections
    assignedExams,
    schoolAttempts,
    schoolMembers,
    teachersList,

    // Study & Exam State
    allQuestions,
    allFlashcards,
    flashcardMastery: activeFlashcardMastery,
    topicNotes: activeTopicNotes,
    completedTopics: activeCompletedTopics,
    examHistory: activeExamHistory,
    studyMinutes: activeStudyMinutes,
    stats,

    // Actions
    setCardMastery,
    addCustomFlashcard,
    deleteCustomFlashcard,
    convertMissedQuestionsToFlashcards,
    saveTopicNote,
    toggleTopicCompleted,
    addCustomQuestion,
    toggleCloudQuestionPublish,
    deleteCustomQuestion,
    importQuestions,
    createAssignedExam,
    toggleAssignedExamPublish,
    deleteAssignedExam,
    grantTeacherRole,
    revokeTeacherRole,
    recordExamAttempt,
    addStudyMinutes,
    clearExamHistory,
  };
}

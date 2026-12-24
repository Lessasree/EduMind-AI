import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { auth } from './lib/firebase.ts';
import {
  clearDemoSession,
  isDemoActive,
  setDemoSession,
  type DemoSession,
  type DemoUser,
} from './lib/demoSession.ts';
import { resetDemoStore } from './lib/demoStore.ts';
import {
  deleteMaterial,
  ensureUserProfile,
  loadWorkspaceData,
  type WorkspaceData,
} from './lib/firestore.ts';
import type { NavSection } from './types/index.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { Layout } from './components/Layout.tsx';
import { UploadModal } from './components/UploadModal.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { MaterialsView } from './components/MaterialsView.tsx';
import { MaterialDetailView, type MaterialTab } from './components/MaterialDetailView.tsx';
import { NotesView } from './components/NotesView.tsx';
import { QuizzesView } from './components/QuizzesView.tsx';
import { FlashcardsView } from './components/FlashcardsView.tsx';
import { TutorView } from './components/TutorView.tsx';
import { ProgressView } from './components/ProgressView.tsx';
import { StudyPlanView } from './components/StudyPlanView.tsx';

const EMPTY_DATA: WorkspaceData = {
  materials: [],
  notes: [],
  quizzes: [],
  attempts: [],
  decks: [],
  studyPlans: [],
  tutorMessages: [],
  coachAdvice: [],
};

const SECTION_TITLE: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  materials: 'Materials',
  notes: 'Notes & Summaries',
  quizzes: 'Practice Quizzes',
  flashcards: 'Flashcards',
  tutor: 'Ask Tutor',
  progress: 'Learning Progress',
  'study-plan': 'Study Plan',
};

function StudyApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [demoUser, setDemoUser] = useState<DemoUser | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [data, setData] = useState<WorkspaceData>(EMPTY_DATA);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(null);
  const [activeMaterialTab, setActiveMaterialTab] = useState<MaterialTab>('notes');
  const [quizFocusTopic, setQuizFocusTopic] = useState<string>('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        clearDemoSession();
        setDemoUser(null);
      } else if (!isDemoActive()) {
        setData(EMPTY_DATA);
        setActiveMaterialId(null);
        setSection('dashboard');
      }
    });
    return unsub;
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const isDemo = Boolean(demoUser) || isDemoActive();
    if (!isDemo && (!auth.currentUser || !auth.currentUser.emailVerified)) return;
    setWorkspaceError('');
    try {
      const next = await loadWorkspaceData();
      setData(next);
    } catch (err) {
      let friendly = 'Unable to load your study data right now.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          friendly = parsed.error || err.message;
        } catch {
          friendly = err.message;
        }
      }
      setWorkspaceError(friendly);
    }
  }, [demoUser]);

  useEffect(() => {
    const activeProfile = demoUser
      ? { uid: demoUser.uid, displayName: demoUser.displayName, email: demoUser.email }
      : user && user.emailVerified
        ? {
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Student',
            email: user.email || '',
          }
        : null;
    if (!authReady || !activeProfile) return;

    let active = true;
    const init = async () => {
      setWorkspaceLoading(true);
      setWorkspaceError('');
      try {
        await ensureUserProfile(
          activeProfile.uid,
          activeProfile.displayName,
          activeProfile.email,
        );
        const next = await loadWorkspaceData();
        if (active) setData(next);
      } catch (err) {
        if (active) {
          let friendly = 'Could not load your workspace.';
          if (err instanceof Error) {
            try {
              const parsed = JSON.parse(err.message) as { error?: string };
              friendly = parsed.error || err.message;
            } catch {
              friendly = err.message;
            }
          }
          setWorkspaceError(friendly);
        }
      } finally {
        if (active) setWorkspaceLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [authReady, user, demoUser]);

  const handleOpenMaterial = (materialId: string, tab: MaterialTab = 'notes') => {
    setActiveMaterialId(materialId);
    setActiveMaterialTab(tab);
    setSection('materials');
  };

  const handleNavigate = (next: NavSection) => {
    setSection(next);
    setActiveMaterialId(null);
    if (next !== 'quizzes') setQuizFocusTopic('');
  };

  const handleDeleteMaterial = async (materialId: string) => {
    await deleteMaterial(materialId);
    if (activeMaterialId === materialId) setActiveMaterialId(null);
    await refreshWorkspace();
  };

  const handlePracticeWeakTopic = (topic: string) => {
    setQuizFocusTopic(topic);
    setActiveMaterialId(null);
    setSection('quizzes');
  };

  const handleDemoLogin = (session: DemoSession) => {
    resetDemoStore();
    setDemoSession(session);
    setDemoUser(session.user);
    setData(EMPTY_DATA);
    setActiveMaterialId(null);
    setSection('dashboard');
  };

  const handleLogout = async () => {
    clearDemoSession();
    resetDemoStore();
    setDemoUser(null);
    setData(EMPTY_DATA);
    setActiveMaterialId(null);
    setSection('dashboard');
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const activeMaterial = useMemo(
    () => (activeMaterialId ? data.materials.find((m) => m.id === activeMaterialId) ?? null : null),
    [activeMaterialId, data.materials],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!user && !demoUser) {
    return <AuthScreen onDemoLogin={handleDemoLogin} />;
  }

  // Gate for unverified Firebase Email/Password signups (skipped for Demo Login & Google Sign-In)
  if (!demoUser && user && !user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Verify your email address</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            We sent a verification link to <span className="font-medium text-slate-900">{user.email}</span>.
            Click the link in your inbox, then refresh below to enter Study AI.
          </p>
          {verificationMsg && (
            <p className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg p-2.5">
              {verificationMsg}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={async () => {
                await reload(user);
                if (auth.currentUser?.emailVerified) {
                  setUser({ ...auth.currentUser } as User);
                } else {
                  setVerificationMsg('Email is not verified yet. Please check your inbox and spam folder.');
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              I verified my email
            </button>
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(user);
                setVerificationMsg('Verification email resent!');
              }}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Resend link
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer pt-2"
          >
            Sign out and use another account
          </button>
        </div>
      </div>
    );
  }

  const activeEmail = demoUser ? demoUser.email || 'demo-student' : user?.email || '';
  const displayName = demoUser
    ? demoUser.displayName || activeEmail.split('@')[0] || 'Demo Student'
    : user?.displayName || activeEmail.split('@')[0] || 'Student';
  const firstName = displayName.split(' ')[0] || 'Student';

  const pageTitle = activeMaterial ? activeMaterial.title : SECTION_TITLE[section];
  const breadcrumb = activeMaterial ? 'Materials' : 'Study AI';

  return (
    <Layout
      activeSection={section}
      onNavigate={handleNavigate}
      onOpenUpload={() => setUploadOpen(true)}
      onLogout={handleLogout}
      userName={displayName}
      userEmail={demoUser ? `${activeEmail} (Demo)` : activeEmail}
      pageTitle={pageTitle}
      breadcrumb={breadcrumb}
    >
      {workspaceError && (
        <div role="alert" className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-4">
          <span>{workspaceError}</span>
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            className="text-xs font-semibold text-red-800 underline cursor-pointer whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {workspaceLoading ? (
        <div className="space-y-6 animate-pulse">
          <div className="h-36 rounded-2xl bg-slate-200/70" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-slate-200/70" />
            ))}
          </div>
          <div className="h-72 rounded-xl bg-slate-200/70" />
        </div>
      ) : activeMaterial ? (
        <MaterialDetailView
          material={activeMaterial}
          initialTab={activeMaterialTab}
          materials={data.materials}
          notes={data.notes}
          quizzes={data.quizzes}
          attempts={data.attempts}
          decks={data.decks}
          tutorMessages={data.tutorMessages}
          onBack={() => setActiveMaterialId(null)}
          onWorkspaceChanged={refreshWorkspace}
          onOpenUpload={() => setUploadOpen(true)}
        />
      ) : (
        <>
          {section === 'dashboard' && (
            <DashboardView
              firstName={firstName}
              materials={data.materials}
              notes={data.notes}
              attempts={data.attempts}
              decks={data.decks}
              studyPlans={data.studyPlans}
              onOpenUpload={() => setUploadOpen(true)}
              onNavigate={handleNavigate}
              onOpenMaterial={(id) => handleOpenMaterial(id, 'notes')}
            />
          )}

          {section === 'materials' && (
            <MaterialsView
              materials={data.materials}
              notes={data.notes}
              quizzes={data.quizzes}
              decks={data.decks}
              onOpenUpload={() => setUploadOpen(true)}
              onOpenMaterial={handleOpenMaterial}
              onDeleteMaterial={handleDeleteMaterial}
            />
          )}

          {section === 'notes' && (
            <NotesView
              materials={data.materials}
              notes={data.notes}
              onNotesChanged={refreshWorkspace}
              onOpenUpload={() => setUploadOpen(true)}
            />
          )}

          {section === 'quizzes' && (
            <QuizzesView
              materials={data.materials}
              quizzes={data.quizzes}
              attempts={data.attempts}
              initialFocusTopic={quizFocusTopic}
              onQuizzesChanged={refreshWorkspace}
              onOpenUpload={() => setUploadOpen(true)}
            />
          )}

          {section === 'flashcards' && (
            <FlashcardsView
              materials={data.materials}
              decks={data.decks}
              onDecksChanged={refreshWorkspace}
              onOpenUpload={() => setUploadOpen(true)}
            />
          )}

          {section === 'tutor' && (
            <TutorView
              materials={data.materials}
              messages={data.tutorMessages}
              onMessagesChanged={refreshWorkspace}
            />
          )}

          {section === 'progress' && (
            <ProgressView
              attempts={data.attempts}
              decks={data.decks}
              coachAdvice={data.coachAdvice}
              onPracticeWeakTopic={handlePracticeWeakTopic}
              onCoachSaved={refreshWorkspace}
              onGoToQuizzes={() => handleNavigate('quizzes')}
            />
          )}

          {section === 'study-plan' && (
            <StudyPlanView
              materials={data.materials}
              attempts={data.attempts}
              studyPlans={data.studyPlans}
              onPlansChanged={refreshWorkspace}
            />
          )}
        </>
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={async (materialId) => {
          setUploadOpen(false);
          await refreshWorkspace();
          handleOpenMaterial(materialId, 'notes');
        }}
      />
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyApp />
    </ErrorBoundary>
  );
}

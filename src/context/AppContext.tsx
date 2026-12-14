import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from '../firebase';
import type {
  ChatMessageRecord,
  ChatThreadRecord,
  ModelRegistryEntry,
  ProviderId,
  ProviderStatus,
  ProviderTestResult,
  RouterMode,
  StudioProjectRecord,
  UsageLogRecord,
} from '../shared/types';
import { selectOptimalModel } from '../shared/routerLogic';

export type ActiveSection =
  | 'dashboard'
  | 'chat'
  | 'video'
  | 'avatar'
  | 'studios'
  | 'admin'
  | 'about';

interface RegistryConfigState {
  freeModeOnly: boolean;
  allowPaidIntegrations: boolean;
  updatedBy: string;
  updatedAt: string;
}

interface AppContextValue {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  activeSection: ActiveSection;
  setActiveSection: (s: ActiveSection) => void;
  activeStudioId: string;
  setActiveStudioId: (id: string) => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  models: ModelRegistryEntry[];
  providers: ProviderStatus[];
  registryLoading: boolean;
  platformConfig: RegistryConfigState;
  refreshRegistry: (force?: boolean) => Promise<void>;
  testModel: (provider: ProviderId, modelId: string) => Promise<ProviderTestResult>;
  updateAdminPlatformMode: (freeModeOnly: boolean) => Promise<{ ok: boolean; error?: string }>;
  routerMode: RouterMode;
  setRouterMode: (m: RouterMode) => void;
  selectedModelId: string;
  setSelectedModelId: (id: string) => void;
  manualModelLocked: boolean;
  isModelSelectorOpen: boolean;
  setModelSelectorOpen: (v: boolean) => void;
  chats: ChatThreadRecord[];
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  messages: ChatMessageRecord[];
  createChatThread: (title: string, modelId: string, provider: string, mode: RouterMode) => Promise<string>;
  appendChatMessages: (
    chatId: string,
    newMessages: ChatMessageRecord[],
    modelId: string,
    provider: string,
    mode: RouterMode
  ) => Promise<void>;
  deleteChatThread: (chatId: string) => Promise<void>;
  projects: StudioProjectRecord[];
  saveStudioProject: (project: Omit<StudioProjectRecord, 'id' | 'updatedAt'>) => Promise<void>;
  deleteStudioProject: (projectId: string) => Promise<void>;
  usageLogs: UsageLogRecord[];
  recordUsage: (entry: Omit<UsageLogRecord, 'id' | 'createdAt'>) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const ADMIN_EMAIL = 'sakilahmed01576@gmail.com';
const GUEST_CHATS_KEY = 'sakvo_guest_chats_v1';
const GUEST_MSGS_KEY = 'sakvo_guest_msgs_v1';
const GUEST_PROJECTS_KEY = 'sakvo_guest_projects_v1';
const GUEST_USAGE_KEY = 'sakvo_guest_usage_v1';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('sakvo_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');
  const [activeStudioId, setActiveStudioId] = useState<string>('coding');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [models, setModels] = useState<ModelRegistryEntry[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [registryLoading, setRegistryLoading] = useState(true);
  const [platformConfig, setPlatformConfig] = useState<RegistryConfigState>({
    freeModeOnly: true,
    allowPaidIntegrations: false,
    updatedBy: 'system-default',
    updatedAt: new Date().toISOString(),
  });

  const [routerMode, setRouterModeState] = useState<RouterMode>('auto');
  const [selectedModelId, setSelectedModelIdState] = useState<string>('gemini-4-hydrogen');
  const [manualModelLocked, setManualModelLocked] = useState<boolean>(false);
  const [isModelSelectorOpen, setModelSelectorOpen] = useState(false);

  const setRouterMode = useCallback(
    (nextMode: RouterMode) => {
      setRouterModeState(nextMode);
      setManualModelLocked(false);
      const routed = selectOptimalModel({
        models,
        mode: nextMode,
        freeModeOnly: platformConfig.freeModeOnly,
      });
      if (routed.selected) {
        setSelectedModelIdState(routed.selected.id);
      }
    },
    [models, platformConfig.freeModeOnly]
  );

  const setSelectedModelId = useCallback((id: string) => {
    setSelectedModelIdState(id);
    setManualModelLocked(true);
  }, []);

  const [chats, setChats] = useState<ChatThreadRecord[]>(() =>
    readLocalJson<ChatThreadRecord[]>(GUEST_CHATS_KEY, [])
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const initial = readLocalJson<ChatThreadRecord[]>(GUEST_CHATS_KEY, []);
    return initial[0]?.id ?? null;
  });
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [projects, setProjects] = useState<StudioProjectRecord[]>(() =>
    readLocalJson<StudioProjectRecord[]>(GUEST_PROJECTS_KEY, [])
  );
  const [usageLogs, setUsageLogs] = useState<UsageLogRecord[]>(() =>
    readLocalJson<UsageLogRecord[]>(GUEST_USAGE_KEY, [])
  );

  const isAdmin = Boolean(
    user?.email && user.emailVerified && user.email.toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('sakvo_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshRegistry = useCallback(async (force = false) => {
    setRegistryLoading(true);
    try {
      const resp = await fetch(`/api/registry${force ? '?refresh=1' : ''}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        models: ModelRegistryEntry[];
        providers: ProviderStatus[];
        config: RegistryConfigState;
      };
      setModels(data.models ?? []);
      setProviders(data.providers ?? []);
      if (data.config) setPlatformConfig(data.config);
    } catch (err) {
      console.error('Failed to load registry:', err);
    } finally {
      setRegistryLoading(false);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    void refreshRegistry();
  }, [refreshRegistry]);

  const ensureUserProfile = useCallback(
    async (firebaseUser: User) => {
      const userPath = `users/${firebaseUser.uid}`;
      try {
        const ref = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            uid: firebaseUser.uid,
            displayName: (firebaseUser.displayName || firebaseUser.email || 'SAKVO User').slice(0, 120),
            email: (firebaseUser.email || 'user@sakvo.ai').slice(0, 200),
            theme,
            preferredMode: routerMode,
            preferredModelId: selectedModelId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    },
    [routerMode, selectedModelId, theme]
  );

  const loadUserWorkspace = useCallback(async (uid: string) => {
    try {
      const chatsPath = `users/${uid}/chats`;
      const chatsQ = query(
        collection(db, chatsPath),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(30)
      );
      const chatSnap = await getDocs(chatsQ);
      const loadedChats: ChatThreadRecord[] = chatSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          title: String(data.title),
          provider: String(data.provider),
          modelId: String(data.modelId),
          mode: (data.mode as RouterMode) || 'auto',
          messageCount: Number(data.messageCount || 0),
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        };
      });
      setChats(loadedChats);
      setActiveChatId(loadedChats[0]?.id ?? null);

      const projPath = `users/${uid}/projects`;
      const projQ = query(
        collection(db, projPath),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(30)
      );
      const projSnap = await getDocs(projQ);
      setProjects(
        projSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id),
            studioType: String(data.studioType),
            title: String(data.title),
            prompt: String(data.prompt),
            output: String(data.output),
            provider: String(data.provider),
            modelId: String(data.modelId),
            updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        })
      );

      const usagePath = `users/${uid}/usage`;
      const usageQ = query(
        collection(db, usagePath),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40)
      );
      const usageSnap = await getDocs(usageQ);
      setUsageLogs(
        usageSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id),
            provider: String(data.provider),
            modelId: String(data.modelId),
            studioType: String(data.studioType),
            latencyMs: Number(data.latencyMs || 0),
            freeTier: Boolean(data.freeTier),
            status: (data.status as 'success' | 'error' | 'rate_limited') || 'success',
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          await ensureUserProfile(nextUser);
          await loadUserWorkspace(nextUser.uid);
        } catch (err) {
          console.error('Error hydrating workspace:', err);
        }
      } else {
        const localChats = readLocalJson<ChatThreadRecord[]>(GUEST_CHATS_KEY, []);
        setChats(localChats);
        setActiveChatId(localChats[0]?.id ?? null);
        setProjects(readLocalJson<StudioProjectRecord[]>(GUEST_PROJECTS_KEY, []));
        setUsageLogs(readLocalJson<UsageLogRecord[]>(GUEST_USAGE_KEY, []));
      }
    });
    return unsub;
  }, [ensureUserProfile, loadUserWorkspace]);

  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    if (user && user.emailVerified) {
      const msgPath = `users/${user.uid}/chats/${activeChatId}/messages`;
      const q = query(
        collection(db, msgPath),
        where('ownerId', '==', user.uid),
        orderBy('createdAt', 'asc'),
        limit(100)
      );
      getDocs(q)
        .then((snap) => {
          setMessages(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id),
                role: data.role as 'user' | 'assistant' | 'system',
                content: String(data.content),
                provider: data.provider ? String(data.provider) : undefined,
                modelId: data.modelId ? String(data.modelId) : undefined,
                latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
                createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
              };
            })
          );
        })
        .catch((err) => handleFirestoreError(err, OperationType.LIST, msgPath));
    } else {
      const allGuestMsgs = readLocalJson<Record<string, ChatMessageRecord[]>>(GUEST_MSGS_KEY, {});
      setMessages(allGuestMsgs[activeChatId] ?? []);
    }
  }, [activeChatId, user]);

  const createChatThread = useCallback(
    async (title: string, modelId: string, provider: string, mode: RouterMode): Promise<string> => {
      const id = makeSafeId('chat');
      const cleanTitle = title.trim().slice(0, 150) || 'New Conversation';
      const nowIso = new Date().toISOString();
      const newThread: ChatThreadRecord = {
        id,
        title: cleanTitle,
        provider,
        modelId,
        mode,
        messageCount: 0,
        updatedAt: nowIso,
      };

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/chats/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'chats', id), {
            id,
            ownerId: user.uid,
            title: cleanTitle,
            provider,
            modelId,
            mode,
            messageCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        setChats((prev) => {
          const next = [newThread, ...prev];
          localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(next));
          return next;
        });
        setActiveChatId(id);
        return id;
      }

      setChats((prev) => [newThread, ...prev]);
      setActiveChatId(id);
      return id;
    },
    [user]
  );

  const appendChatMessages = useCallback(
    async (
      chatId: string,
      newMessages: ChatMessageRecord[],
      modelId: string,
      provider: string,
      mode: RouterMode
    ) => {
      setMessages((prev) => [...prev, ...newMessages]);

      if (user && user.emailVerified) {
        for (const msg of newMessages) {
          const msgPath = `users/${user.uid}/chats/${chatId}/messages/${msg.id}`;
          try {
            await setDoc(doc(db, 'users', user.uid, 'chats', chatId, 'messages', msg.id), {
              id: msg.id,
              ownerId: user.uid,
              chatId,
              role: msg.role,
              content: msg.content.slice(0, 32000),
              ...(msg.provider ? { provider: msg.provider } : {}),
              ...(msg.modelId ? { modelId: msg.modelId } : {}),
              ...(typeof msg.latencyMs === 'number' ? { latencyMs: msg.latencyMs } : {}),
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, msgPath);
          }
        }
        const chatPath = `users/${user.uid}/chats/${chatId}`;
        try {
          const existingThread = chats.find((c) => c.id === chatId);
          await updateDoc(doc(db, 'users', user.uid, 'chats', chatId), {
            modelId,
            provider,
            mode,
            messageCount: (existingThread?.messageCount ?? 0) + newMessages.length,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, chatPath);
        }
      } else {
        const allGuestMsgs = readLocalJson<Record<string, ChatMessageRecord[]>>(GUEST_MSGS_KEY, {});
        allGuestMsgs[chatId] = [...(allGuestMsgs[chatId] ?? []), ...newMessages];
        localStorage.setItem(GUEST_MSGS_KEY, JSON.stringify(allGuestMsgs));
      }

      setChats((prev) => {
        const updated = prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                modelId,
                provider,
                mode,
                messageCount: c.messageCount + newMessages.length,
                updatedAt: new Date().toISOString(),
              }
            : c
        );
        if (!user) {
          localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(updated));
        }
        return updated;
      });
    },
    [chats, user]
  );

  const deleteChatThread = useCallback(
    async (chatId: string) => {
      if (user && user.emailVerified) {
        const path = `users/${user.uid}/chats/${chatId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'chats', chatId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        const allGuestMsgs = readLocalJson<Record<string, ChatMessageRecord[]>>(GUEST_MSGS_KEY, {});
        delete allGuestMsgs[chatId];
        localStorage.setItem(GUEST_MSGS_KEY, JSON.stringify(allGuestMsgs));
      }
      setChats((prev) => {
        const next = prev.filter((c) => c.id !== chatId);
        if (!user) localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(next));
        if (activeChatId === chatId) setActiveChatId(next[0]?.id ?? null);
        return next;
      });
    },
    [activeChatId, user]
  );

  const saveStudioProject = useCallback(
    async (project: Omit<StudioProjectRecord, 'id' | 'updatedAt'>) => {
      const id = makeSafeId('proj');
      const nowIso = new Date().toISOString();
      const record: StudioProjectRecord = {
        ...project,
        id,
        title: project.title.slice(0, 180),
        prompt: project.prompt.slice(0, 16000),
        output: project.output.slice(0, 48000),
        updatedAt: nowIso,
      };
      if (user && user.emailVerified) {
        const path = `users/${user.uid}/projects/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'projects', id), {
            id,
            ownerId: user.uid,
            studioType: record.studioType,
            title: record.title,
            prompt: record.prompt,
            output: record.output,
            provider: record.provider,
            modelId: record.modelId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      setProjects((prev) => {
        const next = [record, ...prev].slice(0, 50);
        if (!user) localStorage.setItem(GUEST_PROJECTS_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const deleteStudioProject = useCallback(
    async (projectId: string) => {
      if (user && user.emailVerified) {
        const path = `users/${user.uid}/projects/${projectId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'projects', projectId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        if (!user) localStorage.setItem(GUEST_PROJECTS_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const recordUsage = useCallback(
    async (entry: Omit<UsageLogRecord, 'id' | 'createdAt'>) => {
      const id = makeSafeId('use');
      const record: UsageLogRecord = {
        ...entry,
        id,
        createdAt: new Date().toISOString(),
      };
      if (user && user.emailVerified) {
        const path = `users/${user.uid}/usage/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'usage', id), {
            id,
            ownerId: user.uid,
            provider: entry.provider,
            modelId: entry.modelId,
            studioType: entry.studioType,
            latencyMs: entry.latencyMs,
            freeTier: entry.freeTier,
            status: entry.status,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      setUsageLogs((prev) => {
        const next = [record, ...prev].slice(0, 60);
        if (!user) localStorage.setItem(GUEST_USAGE_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const testModel = useCallback(
    async (provider: ProviderId, modelId: string): Promise<ProviderTestResult> => {
      const resp = await fetch('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, modelId }),
      });
      const data = (await resp.json()) as ProviderTestResult;
      await refreshRegistry();
      return data;
    },
    [refreshRegistry]
  );

  const updateAdminPlatformMode = useCallback(
    async (freeModeOnly: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Sign in with admin account required.' };
      try {
        const token = await user.getIdToken();
        const resp = await fetch('/api/admin/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            freeModeOnly,
            allowPaidIntegrations: !freeModeOnly,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          config?: RegistryConfigState;
        };
        if (!resp.ok || !data.ok) {
          return { ok: false, error: data.error || `HTTP ${resp.status}` };
        }
        if (data.config) setPlatformConfig(data.config);
        await refreshRegistry();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
    [refreshRegistry, user]
  );

  const loginWithGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const logout = useCallback(async () => {
    await signOutUser();
  }, []);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        activeSection,
        setActiveSection,
        activeStudioId,
        setActiveStudioId,
        user,
        authReady,
        isAdmin,
        loginWithGoogle,
        logout,
        models,
        providers,
        registryLoading,
        platformConfig,
        refreshRegistry,
        testModel,
        updateAdminPlatformMode,
        routerMode,
        setRouterMode,
        selectedModelId,
        setSelectedModelId,
        manualModelLocked,
        isModelSelectorOpen,
        setModelSelectorOpen,
        chats,
        activeChatId,
        setActiveChatId,
        messages,
        createChatThread,
        appendChatMessages,
        deleteChatThread,
        projects,
        saveStudioProject,
        deleteStudioProject,
        usageLogs,
        recordUsage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

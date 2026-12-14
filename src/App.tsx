import React, { useState } from 'react';
import {
  Cpu,
  Film,
  Home,
  Info,
  Layers,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { AppProvider, useApp, type ActiveSection } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SakvoLogo } from './components/SakvoLogo';
import { SplashScreen } from './components/SplashScreen';
import { ModelSelectorModal } from './components/ModelSelectorModal';
import { DashboardView } from './components/DashboardView';
import { ChatView } from './components/ChatView';
import { VideoStudioView } from './components/VideoStudioView';
import { AvatarStudioView } from './components/AvatarStudioView';
import { StudiosView } from './components/StudiosView';
import { AdminRegistryView } from './components/AdminRegistryView';
import { AboutSettingsView } from './components/AboutSettingsView';

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'studios', label: 'AI Studios', icon: Layers },
  { id: 'video', label: 'Video Studio', icon: Film },
  { id: 'avatar', label: 'Avatar Studio', icon: UserCheck },
  { id: 'admin', label: 'Providers & Admin', icon: ShieldCheck },
  { id: 'about', label: 'About & Settings', icon: Info },
];

const WorkspaceShell: React.FC = () => {
  const {
    theme,
    toggleTheme,
    activeSection,
    setActiveSection,
    user,
    loginWithGoogle,
    selectedModelId,
    models,
    setModelSelectorOpen,
    platformConfig,
  } = useApp();

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentModel = models.find((m) => m.id === selectedModelId);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'chat':
        return <ChatView />;
      case 'video':
        return <VideoStudioView />;
      case 'avatar':
        return <AvatarStudioView />;
      case 'studios':
        return <StudiosView />;
      case 'admin':
        return <AdminRegistryView />;
      case 'about':
        return <AboutSettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#060B18] text-slate-900 dark:text-slate-100">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <ModelSelectorModal />

      {/* Top Header Bar (Strict 3-zone single-line contract) */}
      <header className="sticky top-0 z-30 h-16 px-4 lg:px-6 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#060B18]/90 backdrop-blur-md flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <SakvoLogo size={32} glow />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              SAKVO AI
            </span>
          </button>
        </div>

        {/* Zone 2: Concise single-line desktop nav */}
        <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-6">
          {NAV_ITEMS.slice(0, 5).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeSection === item.id
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary action & compact utility controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setModelSelectorOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Cpu className="w-3.5 h-3.5 text-blue-500" />
            <span className="max-w-[140px] truncate">{currentModel?.name || 'Gemini 4 Flash'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => setActiveSection('about')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="max-w-[100px] truncate">
                {user.displayName?.split(' ')[0] || 'Account'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loginWithGoogle()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#081022] p-4">
          <nav aria-label="Workspace sidebar" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C152B] p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-white">
              {platformConfig.freeModeOnly ? 'Free Mode Enabled' : 'Paid Mode Unlocked'}
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              No hidden charges or automatic paid fallback.
            </p>
            <button
              type="button"
              onClick={() => setModelSelectorOpen(true)}
              className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
            >
              Inspect Active Models
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <nav
              aria-label="Mobile navigation"
              className="relative z-10 w-64 bg-white dark:bg-[#081022] border-r border-slate-200 dark:border-slate-800 p-4 space-y-1"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModelSelectorOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <Cpu className="w-4 h-4 text-blue-500" />
                  <span className="truncate">{currentModel?.name || 'Select AI Model'}</span>
                </button>
              </div>
            </nav>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto w-full">
          {renderSection()}
        </main>
      </div>

      {/* Permanent Creator Branding Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#081022] px-6 py-4 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>SAKVO AI · Your World. Your Intelligence.</span>
        <span className="font-medium text-slate-700 dark:text-slate-300">
          Designed &amp; Developed by Sakil Ahmed.
        </span>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WorkspaceShell />
      </AppProvider>
    </ErrorBoundary>
  );
}

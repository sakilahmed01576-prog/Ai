import React from 'react';
import { LogIn, LogOut, Moon, Shield, Sun, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { RouterMode } from '../shared/types';

export const AboutSettingsView: React.FC = () => {
  const {
    theme,
    toggleTheme,
    routerMode,
    setRouterMode,
    user,
    isAdmin,
    loginWithGoogle,
    logout,
    platformConfig,
  } = useApp();

  return (
    <div className="space-y-8 max-w-4xl">
      {/* About SAKVO AI */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-4 bg-[#081022]">
            <img
              src="/src/assets/images/sakvo_emblem_render_1797248162140.jpg"
              alt="SAKVO AI sculpted cobalt emblem"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover min-h-[200px]"
            />
          </div>
          <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Founder &amp; Creator — Sakil Ahmed
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              SAKVO AI
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
              Your World. Your Intelligence.
            </p>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              SAKVO AI is engineered as an all-in-one, transparent AI platform uniting multi-provider chat, live-grounded research, multimodal voice and document studios, and cinema production planning. Every model status and response time is verified live—never simulated.
            </p>
          </div>
        </div>
      </section>

      {/* Settings */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 space-y-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Platform Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Designed &amp; Developed by Sakil Ahmed.
          </p>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* Theme */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance Theme</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between Deep Navy futuristic dark mode and crisp daylight theme
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  Switch to Light Theme
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-blue-600" />
                  Switch to Dark Theme
                </>
              )}
            </button>
          </div>

          {/* Default Routing Mode */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Default Smart Router Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Determines how SAKVO AI routes prompts across connected free models
              </p>
            </div>
            <select
              aria-label="Default Smart Router Mode"
              value={routerMode}
              onChange={(e) => setRouterMode(e.target.value as RouterMode)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] text-slate-900 dark:text-slate-100"
            >
              <option value="auto">Auto Mode</option>
              <option value="fast">Fast Mode</option>
              <option value="advanced">Advanced Mode</option>
              <option value="coding">Coding Mode</option>
              <option value="vision">Vision Mode</option>
            </select>
          </div>

          {/* Free Mode Guarantee */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Free Mode Enforcement</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No automatic charges, no hidden paid API fallback. Managed in Admin Console.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Shield className="w-4 h-4" />
              {platformConfig.freeModeOnly ? 'Free Mode Locked On' : 'Admin Paid Override Active'}
            </span>
          </div>

          {/* Account */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {user ? user.displayName || user.email : 'Guest Workspace Session'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {user
                    ? `${user.email}${isAdmin ? ' · Administrator' : ' · Verified Account'}`
                    : 'Sign in with Google to sync chat history and projects privately to Firestore'}
                </p>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Google
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

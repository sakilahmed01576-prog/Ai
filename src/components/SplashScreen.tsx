import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SakvoLogo } from './SakvoLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(20);

  useEffect(() => {
    const t1 = setTimeout(() => setProgress(68), 350);
    const t2 = setTimeout(() => setProgress(100), 900);
    const t3 = setTimeout(() => onComplete(), 1450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <div
      data-testid="splash-screen"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060B18] text-slate-100 px-6"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(59,130,246,0.16),transparent_55%),radial-gradient(circle_at_65%_65%,rgba(139,92,246,0.12),transparent_50%)] pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full">
        <div className="mb-6">
          <SakvoLogo size={76} glow />
        </div>

        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
          SAKVO AI
        </h1>
        <p className="mt-2.5 text-base sm:text-lg font-medium bg-gradient-to-r from-sky-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
          Your World. Your Intelligence.
        </p>

        <div className="mt-8 w-full max-w-xs h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-blue-500 to-violet-500 transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        <p className="mt-6 text-sm text-slate-300 font-medium">
          Created by Sakil Ahmed.
        </p>

        <button
          type="button"
          onClick={onComplete}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors focus-visible:outline-2 focus-visible:outline-blue-400 whitespace-nowrap shrink-0"
        >
          Enter Workspace
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

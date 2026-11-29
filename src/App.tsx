import { useState } from 'react';
import { Monitor, Moon, RotateCcw, Shield, Sun } from 'lucide-react';
import { FinderPanel } from './components/FinderPanel';
import { OwnerPanel } from './components/OwnerPanel';
import { useTheme, type ThemePreference } from './hooks/useTheme';
import { useListingsStore } from './store/useListingsStore';

type AppMode = 'found' | 'lost';

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export default function App() {
  const {
    listings,
    resetCounter,
    addListing,
    recordFailedAttempt,
    claimListing,
    markHandedOver,
    resetDemoData,
  } = useListingsStore();

  const { preference, setPreference } = useTheme();

  // Active mode lives in component state only (default: "I found something")
  const [mode, setMode] = useState<AppMode>('found');
  const [resetNotice, setResetNotice] = useState<string>('');

  const handleReset = () => {
    const res = resetDemoData();
    if (res.ok) {
      setResetNotice('Demo data restored to 8 campus items.');
      window.setTimeout(() => setResetNotice(''), 3000);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)]">
      {/* Header: Brand + Theme Toggle + Mode Segmented Toggle (single centered column) */}
      <header className="z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3 sm:px-6">
          {/* Top row: Logo & Compact 3-option Theme Control */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[var(--foreground)]">
                FindBack
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Color theme"
              className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--surface-subtle)] p-1"
            >
              {THEME_OPTIONS.map(({ value, label, Icon }) => {
                const isSelected = preference === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${label} theme`}
                    onClick={() => setPreference(value)}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:gap-1.5 sm:px-2.5 ${
                      isSelected
                        ? 'bg-[var(--surface)] text-teal-800 shadow-sm dark:text-[var(--accent)]'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Flow Toggle: always clear, uncrowded, >= 44px tap targets */}
          <div
            role="tablist"
            aria-label="Choose FindBack mode"
            className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'found'}
              onClick={() => setMode('found')}
              className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'found'
                  ? 'bg-[var(--surface)] text-teal-800 shadow-sm dark:text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--foreground)]'
              }`}
            >
              I found something
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'lost'}
              onClick={() => setMode('lost')}
              className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'lost'
                  ? 'bg-[var(--surface)] text-teal-800 shadow-sm dark:text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--foreground)]'
              }`}
            >
              I lost something
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Single Centered Column (max-w-3xl) */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {mode === 'found' ? (
          <FinderPanel
            listings={listings}
            resetCounter={resetCounter}
            addListing={addListing}
            markHandedOver={markHandedOver}
          />
        ) : (
          <OwnerPanel
            listings={listings}
            resetCounter={resetCounter}
            recordFailedAttempt={recordFailedAttempt}
            claimListing={claimListing}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="mt-auto border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-3 px-4 py-4 text-center sm:flex-row sm:px-6 sm:text-left">
          <p className="text-xs font-medium text-[var(--muted)]">
            Photos stay hidden until ownership is verified.
          </p>

          <div className="flex items-center gap-3">
            <span
              aria-live="polite"
              className="text-xs font-medium text-teal-800 dark:text-[var(--accent)]"
            >
              {resetNotice}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset demo data
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

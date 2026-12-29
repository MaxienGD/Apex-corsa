import React, { useEffect, useState } from 'react';
import { Check, Cloud, LogOut, User, X } from 'lucide-react';
import { USERNAME_MAX_LENGTH, validateUsernameInput } from '../game/accountValidation';

export type AccountSyncState = 'idle' | 'syncing' | 'saved' | 'error';

interface AccountModalProps {
  signedIn: boolean;
  authBusy: boolean;
  authError: string | null;
  username: string;
  emailHint: string | null;
  syncState: AccountSyncState;
  syncError: string | null;
  bestLapCount: number;
  totalCircuits: number;
  storyCompletedCount: number;
  totalStoryEpisodes: number;
  seasonSummary: string;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveUsername: (nextUsername: string) => Promise<boolean>;
  onRetrySync: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  signedIn,
  authBusy,
  authError,
  username,
  emailHint,
  syncState,
  syncError,
  bestLapCount,
  totalCircuits,
  storyCompletedCount,
  totalStoryEpisodes,
  seasonSummary,
  onClose,
  onSignIn,
  onSignOut,
  onSaveUsername,
  onRetrySync,
}) => {
  const [draftName, setDraftName] = useState(username);
  const [localError, setLocalError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setDraftName(username);
  }, [username]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUsernameInput(draftName);
    if (!check.valid) {
      setLocalError(check.error);
      return;
    }
    setLocalError(null);
    setSavingName(true);
    const ok = await onSaveUsername(check.value);
    setSavingName(false);
    if (ok) {
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.80)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-sm rounded-lg border border-white/15 shadow-2xl overflow-hidden text-white"
        style={{ backgroundColor: 'rgba(14, 18, 26, 0.98)' }}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-400" />
            <h2 id="account-modal-title" className="font-display font-bold uppercase tracking-wider text-sm">
              Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account menu"
            className="w-7 h-7 rounded border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:border-white/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {!signedIn ? (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sign in with Google to save your driver username, best laps, liveries, season, and story progress.
              </p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Laps</div>
                  <div className="font-display font-bold text-sm text-white">
                    {bestLapCount}/{totalCircuits}
                  </div>
                </div>
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Story</div>
                  <div className="font-display font-bold text-sm text-white">
                    {storyCompletedCount}/{totalStoryEpisodes}
                  </div>
                </div>
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Season</div>
                  <div className="font-display font-bold text-sm text-white truncate">{seasonSummary}</div>
                </div>
              </div>

              {authError && (
                <div className="rounded border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="w-full h-10 rounded bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-display font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4" />
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            </>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-2">
                <label
                  htmlFor="account-username-input"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                >
                  Username
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="account-username-input"
                    type="text"
                    value={draftName}
                    maxLength={USERNAME_MAX_LENGTH}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      setLocalError(null);
                    }}
                    placeholder="Driver"
                    className="flex-1 min-w-0 h-9 px-3 rounded border border-white/20 bg-slate-900/90 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={savingName || !draftName.trim()}
                    className="h-9 px-3.5 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-display font-bold uppercase tracking-wider text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {savedFlash ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Saved
                      </>
                    ) : savingName ? (
                      '...'
                    ) : (
                      'Save'
                    )}
                  </button>
                </div>
                {localError && <p className="text-[11px] text-red-300">{localError}</p>}
              </form>

              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Laps</div>
                  <div className="font-display font-bold text-sm text-white">
                    {bestLapCount}/{totalCircuits}
                  </div>
                </div>
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Story</div>
                  <div className="font-display font-bold text-sm text-white">
                    {storyCompletedCount}/{totalStoryEpisodes}
                  </div>
                </div>
                <div className="rounded border border-white/10 py-2 px-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Season</div>
                  <div className="font-display font-bold text-sm text-white truncate">{seasonSummary}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cloud
                    className={`w-3.5 h-3.5 shrink-0 ${
                      syncState === 'error'
                        ? 'text-red-400'
                        : syncState === 'syncing'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  />
                  <span className="truncate">
                    {syncState === 'syncing'
                      ? 'Saving...'
                      : syncState === 'error'
                        ? 'Sync failed'
                        : 'Saved to cloud'}
                  </span>
                </div>
                {syncState === 'error' && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>

              {syncError && (
                <div className="rounded border border-red-500/40 bg-red-950/50 px-3 py-1.5 text-[11px] text-red-200">
                  {syncError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-[11px] text-slate-400 truncate max-w-[190px]">{emailHint ?? ''}</span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="h-8 px-3 rounded border border-white/20 hover:border-white/45 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

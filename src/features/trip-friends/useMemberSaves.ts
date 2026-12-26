import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FailureKind } from './failure';

/** What a card is saving: tells the card which control shows the spinner. */
export type Saving = 'name' | 'interests' | 'remove' | 'add';
export type Failing = { kind: FailureKind; name: string; error: unknown; retry: () => void };

// An error must not open while the dialog or sheet before it is still sliding out: iOS cannot present two modals at once and
// ConfirmDialog has no "gone" callback. shortcut: a fixed wait longer than their exit animations, replace with callbacks if one is added.
const MODAL_GAP_MS = 400;

type Options = {
  hasPlan: boolean;
  /** Any dialog, sheet or error of the screen is open, or the screen is not in front: a failure waits until it is gone, plus a gap for its exit. */
  blocked: boolean;
  /** A save of `key` is over, whatever the result: the card shows the trip's real data again. */
  onDone: (key: string) => void;
};

/**
 * The saves of the people screen (friends-edit step 7): changes of one card run one after another, never dropped; each
 * result is a snackbar or a failure for the full-screen error. Nothing is set after the screen is gone.
 */
export function useMemberSaves({ hasPlan, blocked, onDone }: Options) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string[]>([]);
  const [saving, setSaving] = useState<Record<string, Saving>>({});
  const [notice, setNotice] = useState<string | null>(null);
  // Failures wait their turn: `shown` is the one on screen (it keeps its text while it slides out), `queue` the ones after it.
  const [shown, setShown] = useState<Failing | null>(null);
  const [queue, setQueue] = useState<Failing[]>([]);
  const [open, setOpen] = useState(false);
  const [gapOver, setGapOver] = useState(true);
  // Bumped when the failure is closed, so the next one also waits out the exit of this one (e.g. "Spróbuj ponownie" failing at once).
  const [closedCount, setClosedCount] = useState(0);
  // Whenever a modal opens, the gap starts again (adjusted while rendering, not in an effect).
  const [wasBlocked, setWasBlocked] = useState(blocked);
  if (blocked !== wasBlocked) {
    setWasBlocked(blocked);
    if (blocked) setGapOver(false);
  }
  // The next failure takes over once the previous one is closed and its exit and the gap are over (adjusted while rendering).
  if (!open && gapOver && !blocked && queue.length > 0) {
    setShown(queue[0]);
    setQueue(queue.slice(1));
    setOpen(true);
  }
  const alive = useRef(true);
  const counts = useRef(new Map<string, number>());
  const what = useRef(new Map<string, Saving>());
  const tails = useRef(new Map<string, Promise<boolean>>());
  const latest = useRef({ hasPlan, onDone, t });
  useEffect(() => {
    latest.current = { hasPlan, onDone, t };
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (blocked) return;
    const timer = setTimeout(() => setGapOver(true), MODAL_GAP_MS);
    return () => clearTimeout(timer);
  }, [blocked, closedCount]);

  const publishBusy = () => {
    if (!alive.current) return;
    setBusy([...counts.current].filter(([, count]) => count > 0).map(([key]) => key));
    setSaving(Object.fromEntries(what.current));
  };

  /** Queues `job` after the saves of the same card; resolves true when it was saved. Never rejects. */
  function run(key: string, kind: FailureKind, name: string, job: () => Promise<unknown>, doing: Saving): Promise<boolean> {
    if (!what.current.has(key)) what.current.set(key, doing);
    counts.current.set(key, (counts.current.get(key) ?? 0) + 1);
    publishBusy();
    const execute = async () => {
      what.current.set(key, doing); // queued changes of one card: the one that runs now
      publishBusy();
      try {
        await job();
        if (alive.current) {
          const saved = latest.current.t('tripFriends.saved');
          setNotice(latest.current.hasPlan ? `${saved}\n${latest.current.t('tripFriends.planNote')}` : saved);
        }
        return true;
      } catch (error) {
        if (alive.current) {
          setQueue((waiting) => [...waiting, { kind, name, error, retry: () => void run(key, kind, name, job, doing) }]);
        }
        return false;
      } finally {
        const left = (counts.current.get(key) ?? 1) - 1;
        counts.current.set(key, left);
        if (left <= 0) {
          tails.current.delete(key); // only saves still running count for a leave
          what.current.delete(key);
        }
        publishBusy();
        if (alive.current) latest.current.onDone(key);
      }
    };
    const mine = (tails.current.get(key) ?? Promise.resolve(true)).then(execute);
    tails.current.set(key, mine);
    return mine;
  }

  /** Waits for every save that runs now; true when all of them were saved. */
  const allSaved = async () => (await Promise.all([...tails.current.values()])).every(Boolean);

  return {
    run,
    allSaved,
    busy,
    saving,
    notice,
    clearNotice: () => setNotice(null),
    failing: shown,
    failureVisible: open && gapOver && !blocked,
    /** A failure is on screen or waits for its turn: it is not lost, so a leave must not run over it. */
    hasFailure: open || queue.length > 0,
    closeFailure: () => {
      setOpen(false);
      setGapOver(false);
      setClosedCount((count) => count + 1);
    },
  };
}

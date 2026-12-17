import { useEffect, useRef, useState } from 'react';

import type { ExtractTicketResponse, FlightSegment, TicketSegment } from '@/schemas';

import { TicketImportSheet } from './TicketImportSheet';
import { TicketPreviewSheet } from './TicketPreviewSheet';

type Props = {
  visible: boolean;
  trip: { id: string; startDate: string; endDate: string };
  existing: FlightSegment[];
  onClose: () => void;
  /** The whole flow is gone (the last sheet has closed), so the caller may present something else. */
  onDismissed?: () => void;
  /** The legs were saved: how many. */
  onAdded: (count: number) => void;
};

// The #99 flow on an existing trip: import sheet (file / photo, no boarding-pass scan: D8) -> preview -> save. The two sheets are
// separate Modals, so the preview waits until the import sheet reports it is gone (iOS cannot present during a dismissal).
export function TicketImportFlow({ visible, trip, existing, onClose, onDismissed, onAdded }: Props) {
  const [stage, setStage] = useState<'import' | 'preview'>('import');
  // The step that is actually on screen; it follows `stage` once the import sheet has dismissed.
  const [presented, setPresented] = useState<'import' | 'preview'>('import');
  const [segments, setSegments] = useState<TicketSegment[]>([]);
  // A fresh preview (and so a fresh save state) for every ticket.
  const [session, setSession] = useState(0);

  const wasVisible = useRef(false);
  useEffect(() => {
    if (visible && !wasVisible.current) {
      setStage('import');
      setPresented('import');
      setSegments([]);
    }
    wasVisible.current = visible;
  }, [visible]);

  function imported(response: ExtractTicketResponse) {
    setSegments(response.segments);
    setSession((n) => n + 1);
    setStage('preview');
  }

  return (
    <>
      <TicketImportSheet
        visible={visible && stage === 'import'}
        onClose={onClose}
        onImported={imported}
        onDismissed={() => {
          if (stage === 'import') onDismissed?.();
          else setPresented(stage);
        }}
      />
      <TicketPreviewSheet
        key={session}
        visible={visible && presented === 'preview'}
        trip={trip}
        existing={existing}
        segments={segments}
        onClose={onClose}
        onDismissed={onDismissed}
        onAdded={onAdded}
      />
    </>
  );
}

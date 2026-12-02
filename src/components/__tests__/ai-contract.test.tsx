import { render, screen } from '@testing-library/react-native';

import { AIBadge } from '@/components/AIBadge';
import { AISuggestionCard } from '@/components/AISuggestionCard';
import { TimelineRow } from '@/components/TimelineRow';
import { aiGradients } from '@/theme/tokens';

// DESIGN §12 "Human vs AI visual contract": AI-generated surfaces carry the signature gradient, human ones never do.
const gradientIds = /ai-badge-border|ai-card-border|timeline-node-ai-ring/;

function signatureMarks() {
  return screen
    .queryAllByTestId(gradientIds, { includeHiddenElements: true })
    .filter((node) => JSON.stringify(node.props.locations) === JSON.stringify(aiGradients.signature.locations));
}

describe('AI visual contract (DESIGN §12)', () => {
  it.each([
    ['AIBadge', <AIBadge key="b" />],
    ['AISuggestionCard', <AISuggestionCard key="c" title="X" reason="Y" onOpenMaps={() => {}} />],
    ['TimelineRow ai', <TimelineRow key="t" variant="ai" time="10:00" title="X" />],
  ])('%s carries the AI signature gradient', async (_name, element) => {
    await render(element);
    expect(signatureMarks().length).toBeGreaterThan(0);
  });

  it.each([
    ['confirmed', 'confirmed' as const],
    ['next', 'next' as const],
  ])('TimelineRow %s (human) has no AI marker', async (_name, variant) => {
    await render(<TimelineRow variant={variant} time="10:00" title="X" />);
    expect(signatureMarks()).toHaveLength(0);
    expect(screen.queryByText(/AI/)).toBeNull();
  });
});

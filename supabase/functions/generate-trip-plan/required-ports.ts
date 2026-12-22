// All ports of generate-trip-plan: its own, plus the Pro check, the saved plan and the change requests it needs for
// required places. A file of its own, because those modules import ports.ts.
import { createAdjustPorts } from '../adjust-plan/ports.ts';
import type { ReplanPortsConfig } from '../replan-day/ports.ts';
import type { GeneratePlanPorts } from './handler.ts';
import { createPorts } from './ports.ts';

export function createGeneratePorts(config: ReplanPortsConfig): GeneratePlanPorts {
  const { isPro, loadPlan, listRequests, friendMemberIds } = createAdjustPorts(config);
  return { ...createPorts(config), isPro, loadPlan, listRequests, friendMemberIds };
}

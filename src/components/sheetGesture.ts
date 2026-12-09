// UIScrollView normal deceleration rate (per ms): the momentum projection Apple uses to decide where a flick would rest.
const DECELERATION_RATE = 0.998;

/** Where a sheet released at `offsetDp`, moving at `velocityDpPerS`, would come to rest. */
export const projectOffset = (offsetDp: number, velocityDpPerS: number) =>
  offsetDp + ((velocityDpPerS / 1000) * DECELERATION_RATE) / (1 - DECELERATION_RATE);

/** A release closes the sheet when its projected rest passes half the sheet height. */
export const shouldClose = (offsetDp: number, velocityDpPerS: number, sheetHeight: number) =>
  projectOffset(offsetDp, velocityDpPerS) > sheetHeight / 2;

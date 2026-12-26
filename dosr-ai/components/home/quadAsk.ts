// The open Hand card, reachable from the tab bar without an import cycle.
let ask: (() => boolean) | null = null;
export const setQuadAsk = (f: () => boolean) => {
  ask = f;
};
export const quadAsk = () => ask?.() ?? false;

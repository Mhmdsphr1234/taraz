// Stack of open in-app pickers (Select, date picker). The Android back button closes the top one first,
// before sheets and page history, so «back» never exits the app while a menu is open.
const stack: Array<() => void> = [];

export function pushLayer(close: () => void): () => void {
  stack.push(close);
  return () => {
    const i = stack.lastIndexOf(close);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Close the top layer; false when none is open. */
export function closeTopLayer(): boolean {
  const close = stack[stack.length - 1];
  if (!close) return false;
  close();
  return true;
}

export function openLayers(): number {
  return stack.length;
}

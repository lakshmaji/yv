// Run and Stop take each other's place, so the second click of a double-click
// lands on the opposite of what the first one did: it would stop what had just
// been started, or start again what had just been stopped. A third click, and
// the keyboard, still get through.
export const secondClick = (e: MouseEvent): boolean => e.detail === 2;

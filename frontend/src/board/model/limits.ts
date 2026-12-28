// What a board file holds in each field: the limits of
// internal/board/validate.go, so no field takes what an export would refuse.

export const MAX_FIELD = 512;
export const MAX_DESCRIPTION = 4 * MAX_FIELD;
export const MAX_SCRIPT = 16 << 10;
export const MAX_PROTOCOL = 16;
/** Per place a transform hangs on: the board, a box, a relation, a workflow. */
export const MAX_TRANSFORMS = 32;
export const MAX_OPS = 32;

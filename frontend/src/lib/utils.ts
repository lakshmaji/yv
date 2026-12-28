// A count of none is good news: cargo ends a clean run with "0 failed",
// dotnet with "Failed:     0".
const COUNT_OF_NONE = /\b0 (errors?|failed|warnings?)\b|\b(errors?|failed|warnings?):\s*0\b(?!\.\d)/gi;

export function lineClass(line: string): string {
  if (/^\[PRE\] /.test(line)) return 'term-line line-pre';
  if (/^\[POST\] /.test(line)) return 'term-line line-post';
  const said = line.replace(COUNT_OF_NONE, '');
  if (/\b(error|Error|ERROR|exception|Exception|EXCEPTION|fatal|Fatal|FATAL|failed|Failed|FAILED|ENOENT|EACCES|ECONNREFUSED)\b/.test(said)) return 'term-line line-error';
  if (/\b(warning|Warning|WARNING|warn|Warn|WARN|deprecated|Deprecated)\b/.test(said)) return 'term-line line-warn';
  if (/^\s+at /.test(line)) return 'term-line line-stack';
  return 'term-line';
}

export function uid(): string {
  return crypto.randomUUID();
}

/** A count with its noun: "1 command", "3 commands". */
export function countOf(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + ' GB';
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(0) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return bytes + ' B';
}

/**
 * Shortens a filesystem path to its last `keep` segments.
 *
 * A row has room for roughly one line of path, and the useful end of a path is
 * the *last* part — the repository folder is what identifies it, the home
 * directory prefix is the same on every row.
 *
 * The obvious CSS answer, `direction: rtl` with an ellipsis, is wrong for a
 * path: the leading "/" is a bidi-neutral character, so it gets reordered to
 * the far end and "/Users/me/code" renders as "Users/me/code/". Shortening the
 * string avoids the reordering entirely.
 */
export function shortenPath(path: string, keep = 3): string {
  if (!path) return '';
  const parts = path.split('/').filter(Boolean);
  if (parts.length <= keep) return path;
  return '…/' + parts.slice(-keep).join('/');
}

/** The last part of a folder's path, on any system: "" for a root. */
export const folderName = (path: string): string => path.split(/[\\/]/).filter((s) => s && !/^[A-Za-z]:$/.test(s)).pop() ?? '';

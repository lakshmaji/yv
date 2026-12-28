// What the copy Duplicate makes of a command is called.
import { freeName } from '../board/model/names';

/** The longest label a yv.yaml holds (maxLabelLen in internal/config/scan.go). */
const MAX_LABEL = 200;

/**
 * The label of a copy of the command labelled `original`, `label` being what the
 * form says now: a new one is kept, the old one is called a copy, and either is
 * numbered while `taken` has it. A command with no label stays without.
 */
export function copyLabel(label: string, original: string, taken: ReadonlySet<string>): string {
  if (!label) return '';
  if (label !== original) return freeName(label, taken);
  // Room for " (copy)" and its number.
  return freeName(`${[...label].slice(0, MAX_LABEL - 12).join('')} (copy)`, taken);
}

/** What a command is called: its label, which a yv.yaml may leave out, or its id. */
export function commandName(cmd: { id: string; label?: string }): string {
  return cmd.label || cmd.id;
}

/**
 * What a command's run, its row and its output are known by, here and in Go
 * (runner.Key). A command id is only unique within its project: two repos that
 * both declare `up` stopped each other's runs and showed each other's output.
 */
export function runKey(projectId: string, cmdId: string): string {
  return projectId ? `${projectId}\u001f${cmdId}` : cmdId;
}

import { go, runtime } from '../wails';
import {
  selectedProject,
  getCmdState, updateCmdState, listeners,
  updateShortcutState, getShortcutState,
  projects,
} from '../store';
import { appendLines, gatherLines } from './outputLines';
import { setGroupPath, setProjectDir } from './projectEdits';
import { runDir } from './runDir';
import { runKey } from './runKey';
import type { CommandConfig, Project, Shortcut, CommandResult } from '../types';

/**
 * Runs one command of a project. The project is named by the caller: the
 * selection can change while a shortcut is between steps, and each step must
 * keep its own project's folder and environment.
 */
export async function runCommand(cmd: CommandConfig, projectId: string): Promise<number> {
  const proj = projects.find(p => p.id === projectId);
  if (!proj) return -1;

  const key = runKey(proj.id, cmd.id);
  if (getCmdState(key).running) {
    await go.StopCommand(key);
  }

  listeners.get(key)?.replaced();
  teardownListeners(key);

  updateCmdState(key, {
    lines: [],
    collapsed: false,
    exitCode: null,
    stopped: false,
    running: true,
    trimmedCount: 0,
    tookMs: undefined,
  });

  const runID = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const hasPostHooks = !!(cmd.postCommands && cmd.postCommands.length);

  const output = gatherLines((fresh) => updateCmdState(key, s => appendLines(s, fresh)));
  const offEvent = runtime.EventsOn('output:' + key + ':' + runID, output.add);
  const offOutput = () => {
    offEvent();
    output.drop();
  };

  let resolveDone: (code: number) => void;
  const donePromise = new Promise<number>(resolve => { resolveDone = resolve; });
  // A stopped run did not succeed, whatever it exits with: a server that traps
  // the signal exits 0, and a shortcut must not go on to its next step.
  const outcome = (code: number) => (getCmdState(key).stopped ? -1 : code);
  let promiseResolved = false;
  let mainResult: CommandResult | null = null;
  let postResult: CommandResult | null = null;

  // A command with post-commands is done once both it and they are. Its own
  // failure is the one reported: Go skips the post-commands when it fails.
  function settle() {
    if (!mainResult || (hasPostHooks && !postResult)) return;
    applyFinalResult(mainResult.exitCode !== 0 || !postResult ? mainResult : postResult);
  }

  function applyFinalResult(result: CommandResult) {
    output.flush();
    teardownListeners(key);
    const wasStopped = getCmdState(key).stopped;
    // Why a run never started (a missing folder, say) reaches the screen only
    // here: nothing was printed.
    const reason = !wasStopped && result.error ? ['ERROR: ' + result.error] : [];
    updateCmdState(key, prev => ({
      ...prev,
      lines: reason.length ? [...prev.lines, ...reason] : prev.lines,
      running: false,
      exitCode: result.exitCode,
      tookMs: prev.startedAt === undefined ? undefined : Date.now() - prev.startedAt,
      collapsed: wasStopped ? true : prev.collapsed,
    }));
    if (!promiseResolved) { promiseResolved = true; resolveDone!(outcome(result.exitCode)); }
  }

  const offDone = runtime.EventsOn('done:' + key + ':' + runID, (result: CommandResult) => {
    mainResult = result;
    settle();
  });

  let offPostDone: (() => void) | null = null;
  if (hasPostHooks) {
    offPostDone = runtime.EventsOn('post-done:' + key + ':' + runID, (result: CommandResult) => {
      postResult = result;
      if (mainResult) settle();
      // A command that keeps running, such as a server, is a finished step
      // once its post-commands are.
      else if (!promiseResolved) { promiseResolved = true; resolveDone!(outcome(result.exitCode)); }
    });
  }

  // A replaced run counts as stopped, so a shortcut does not wait on it for ever.
  const replaced = () => resolveDone!(-1);
  listeners.set(key, { offOutput, offDone, offPostDone, replaced });

  try {
    let workingDir = runDir(proj, cmd);
    // A command with its own folder runs there; there is no project folder to
    // ask about. None at all is missing too: Go would run it in the app's own.
    if (!cmd.workingDir && (!workingDir || !(await go.CheckPath(workingDir)))) {
      const picked = await go.PickFolder();
      if (!picked) {
        // Nothing ran, so the row is not marked as failed.
        teardownListeners(key);
        updateCmdState(key, { running: false, exitCode: null, collapsed: true });
        resolveDone!(-1);
        return donePromise;
      }
      workingDir = picked;
      // It replaces the missing folder where that is set: the group's own, else
      // the project's, which the other groups run in too.
      if (cmd.group && proj.groupPaths?.[cmd.group]) await setGroupPath(proj.id, cmd.group, picked);
      else await setProjectDir(proj.id, picked);
    }

    // Timed from here, not from the folder picker.
    updateCmdState(key, { startedAt: Date.now() });
    // Go prefers the command's own folder, so the resolved one goes there too.
    // proj.id lets Go apply the project's active environment variables.
    await go.ExecuteCommand({ ...cmd, workingDir } as any, workingDir, runID, proj.id);
  } catch (err) {
    output.flush();
    updateCmdState(key, s => ({
      ...s,
      running: false,
      lines: [...s.lines, 'ERROR: ' + err],
    }));
    teardownListeners(key);
    resolveDone!(-1);
  }

  return donePromise;
}

/** Stops a run, as its Stop button does; an interactive one gets ^C first. */
export async function stopRun(key: string, interactive?: boolean): Promise<void> {
  updateCmdState(key, s => ({ ...s, stopped: true }));
  if (interactive) void go.SendInput(key, '\x03');
  const result = await go.StopCommand(key);
  // Gone already, so nothing will report it done.
  if (result === 'not running') {
    updateCmdState(key, s => ({ ...s, running: false, collapsed: true, exitCode: -1 }));
  }
}

/** Ends a running shortcut by stopping the step it is on. */
export async function stopShortcut(shortcut: Shortcut, proj: Project): Promise<void> {
  const { steps } = getShortcutState(runKey(proj.id, shortcut.id));
  await Promise.all(shortcut.commandIds.map((id, i) => {
    const cmd = steps[i] === 'running' && proj.commands.find(c => c.id === id);
    return cmd ? stopRun(runKey(proj.id, id), cmd.interactive) : undefined;
  }));
}

// stopAllCommands kills every running command process across all projects.
// Running rows are flagged `stopped` up front so they settle into the grey
// done-stopped state; the per-command `done` events (fired as each process
// dies) then flip `running` off. Returns the number of commands it stopped.
export async function stopAllCommands(): Promise<number> {
  let count = 0;
  for (const proj of projects) {
    for (const cmd of proj.commands) {
      const key = runKey(proj.id, cmd.id);
      if (getCmdState(key).running) {
        count++;
        updateCmdState(key, s => ({ ...s, stopped: true }));
      }
    }
  }
  if (count > 0) await go.StopAllCommands();
  return count;
}

export async function runShortcut(shortcut: Shortcut): Promise<void> {
  const proj = selectedProject();
  if (!proj) return;
  const key = runKey(proj.id, shortcut.id);

  updateShortcutState(key, { running: true, finalState: null, steps: {} });

  for (let i = 0; i < shortcut.commandIds.length; i++) {
    const cmd = proj.commands.find(c => c.id === shortcut.commandIds[i]);
    if (!cmd) continue;

    updateShortcutState(key, s => ({
      ...s,
      steps: { ...s.steps, [i]: 'running' as const },
    }));

    const exitCode = await runCommand(cmd, proj.id);

    if (exitCode !== 0) {
      updateShortcutState(key, s => {
        const steps = { ...s.steps, [i]: 'failed' as const };
        for (let j = i + 1; j < shortcut.commandIds.length; j++) {
          steps[j] = 'skipped' as const;
        }
        return { ...s, running: false, finalState: 'failed' as const, steps };
      });
      return;
    }

    updateShortcutState(key, s => ({
      ...s,
      steps: { ...s.steps, [i]: 'ok' as const },
    }));
  }

  updateShortcutState(key, s => ({ ...s, running: false, finalState: 'ok' as const }));
}

function teardownListeners(key: string) {
  const existing = listeners.get(key);
  if (existing) {
    existing.offOutput();
    existing.offDone();
    existing.offPostDone?.();
    listeners.delete(key);
  }
}

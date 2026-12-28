import { afterEach, describe, expect, it } from 'vitest';
import { incomingConnect } from '../store';
import { connectAsked, connectClosed, connectLost } from './incomingConnects';

const req = (requestId: string, peerId: string) => ({ requestId, peerId, fromName: peerId });
const shown = () => incomingConnect()?.requestId ?? null;

type Step = { ask: [string, string] } | { close: string } | { lose: string };

const run = (step: Step) => {
  if ('ask' in step) connectAsked(req(...step.ask));
  else if ('close' in step) connectClosed(step.close);
  else connectLost(step.lose);
};

afterEach(() => {
  while (shown()) connectClosed(shown()!);
});

describe('connect requests', () => {
  // `shows` is what is on screen after each step.
  const cases: { name: string; steps: Step[]; shows: (string | null)[] }[] = [
    { name: 'one at a time, in the order asked',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'b'] }, { ask: ['3', 'c'] }, { close: '1' }, { close: '2' }, { close: '3' }],
      shows: ['1', '1', '1', '2', '3', null] },
    { name: 'the same device asking again takes its own place',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'a'] }, { close: '1' }, { close: '2' }],
      shows: ['1', '2', '2', null] },
    { name: 'and drops the one it left waiting',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'b'] }, { ask: ['3', 'b'] }, { close: '1' }, { close: '3' }],
      shows: ['1', '1', '1', '3', null] },
    { name: 'a waiting one that ends is never shown',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'b'] }, { close: '2' }, { close: '1' }],
      shows: ['1', '1', '1', null] },
    { name: 'closing one that is already gone changes nothing',
      steps: [{ ask: ['1', 'a'] }, { close: '9' }, { close: '1' }, { close: '1' }],
      shows: ['1', '1', null, null] },
    { name: 'a lost device gives way to the next',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'b'] }, { lose: 'a' }, { lose: 'b' }],
      shows: ['1', '1', '2', null] },
    { name: 'a lost device that was waiting is forgotten',
      steps: [{ ask: ['1', 'a'] }, { ask: ['2', 'b'] }, { lose: 'b' }, { close: '1' }],
      shows: ['1', '1', '1', null] },
  ];
  it.each(cases)('$name', ({ steps, shows }) => {
    expect(steps.map((s) => { run(s); return shown(); })).toEqual(shows);
  });
});

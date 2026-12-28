// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = {
    main: { App: { StartDiscovery: async () => 'ok', GetPeers: async () => [] } },
  };
});

import { resetShareState, setPeers, sharePeer } from '../store';
import DiscoveryPanel from './DiscoveryPanel';

beforeAll(() => {
  // jsdom has neither; the map sizes itself with one and flies a drone with the other.
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Element.prototype.animate = () => ({ cancel() {} }) as unknown as Animation;
});

afterEach(() => {
  cleanup();
  setPeers([]);
  resetShareState();
});

describe('the discovery map', () => {
  // Two machines still called by their default hostname drew two dinosaurs that
  // both opened a share with the first of them.
  it('shares with the device whose dinosaur was clicked, when names repeat', () => {
    setPeers([
      { id: 'one', name: 'macbook', pinRequired: true },
      { id: 'two', name: 'macbook', pinRequired: true },
    ]);
    const { container } = render(() => <DiscoveryPanel />);

    const chosen = [...container.querySelectorAll('.land-dino')].map((dino) => {
      fireEvent.click(dino);
      const id = sharePeer()?.id;
      resetShareState();
      return id;
    });

    expect(chosen.sort()).toEqual(['one', 'two']);
  });
});

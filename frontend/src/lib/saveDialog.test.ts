// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pressSave } from './saveDialog';

/** What a press of the keys did: whether it was taken, and which buttons were pressed. */
function run(html: string) {
  document.body.innerHTML = html;
  const pressed: string[] = [];
  document.body.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => pressed.push(b.id)));
  const taken = pressSave(document.querySelector('.modal-overlay') ?? undefined);
  return { taken, pressed };
}

const dialog = (inside: string) => `<div class="modal-overlay">${inside}</div>`;

describe('pressSave', () => {
  const cases: { name: string; html: string; taken: boolean; pressed: string[] }[] = [
    { name: 'no dialog', html: '<button id="a" data-save></button>', taken: false, pressed: [] },
    { name: 'a dialog with no Save, such as a prompt', html: dialog('<button id="accept"></button>'), taken: false, pressed: [] },
    { name: 'an editor', html: dialog('<button id="cancel"></button><button id="save" data-save></button>'), taken: true, pressed: ['save'] },
    { name: 'a Save that cannot be pressed yet', html: dialog('<button id="save" data-save disabled></button>'), taken: true, pressed: [] },
    {
      name: 'a dialog holding another, closed to it',
      html: dialog(`${dialog('<button id="inner" data-save></button>')}<button id="outer" data-save></button>`),
      taken: true, pressed: ['outer'],
    },
  ];
  it.each(cases)('$name', ({ html, taken, pressed }) => {
    expect(run(html)).toEqual({ taken, pressed });
  });

  it('lets the field being typed in keep its value first, then gives it the cursor back', () => {
    document.body.innerHTML = dialog('<input><button data-save></button>');
    const input = document.querySelector('input')!;
    const order: string[] = [];
    input.addEventListener('blur', () => order.push('left'));
    document.querySelector('button')!.addEventListener('click', () => order.push('saved'));
    input.focus();
    pressSave(document.querySelector('.modal-overlay')!);
    expect(order).toEqual(['left', 'saved']);
    expect(document.activeElement).toBe(input);
  });
});

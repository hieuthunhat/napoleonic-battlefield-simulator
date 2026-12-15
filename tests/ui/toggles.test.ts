// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Toggles } from '../../src/ui/toggles';

describe('Toggles', () => {
  it('has a commanders switch, on by default', () => {
    const t = new Toggles();
    expect(t.state.commanders).toBe(true);
    const box = t.el.querySelector<HTMLInputElement>('input[data-toggle="commanders"]')!;
    expect(box.checked).toBe(true);
    expect(t.el.textContent).toContain('commanders');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(t.state.commanders).toBe(false);
  });
});

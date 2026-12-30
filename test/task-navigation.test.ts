import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { composerPresentation, dismissTask, ritualPresentation, taskPresentation } from '../src/lib/taskNavigation';

describe('temporary task navigation', () => {
  it('uses native adaptive iOS sheets and upward Android transitions', () => {
    expect(taskPresentation('ios')).toEqual({ presentation: 'modal', animation: 'default' });
    expect(taskPresentation('android')).toEqual({ presentation: 'card', animation: 'fade_from_bottom' });
    expect(taskPresentation('web').presentation).toBe('card');
  });
  it('uses a full-screen creation task in Duo side-control poses, preserving ordinary sheets', () => {
    expect(composerPresentation('ios', true).presentation).toBe('fullScreenModal');
    expect(composerPresentation('ios', false)).toEqual(taskPresentation('ios'));
    expect(composerPresentation('android', false)).toEqual(taskPresentation('android'));
  });
  it('presents post-check-in celebration as its own immersive iOS modal', () => {
    expect(ritualPresentation('ios').presentation).toBe('fullScreenModal');
    expect(ritualPresentation('android')).toEqual(taskPresentation('android'));
  });
  it('pops a presented task rather than replacing it with a duplicate parent', () => {
    const router = { canGoBack: () => true, back: vi.fn(), replace: vi.fn() };
    dismissTask(router, '/home');
    expect(router.back).toHaveBeenCalledOnce();
    expect(router.replace).not.toHaveBeenCalled();
  });
  it('falls back safely when opened without navigation history', () => {
    const router = { canGoBack: () => false, back: vi.fn(), replace: vi.fn() };
    dismissTask(router, '/passport');
    expect(router.replace).toHaveBeenCalledWith('/passport');
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('category-neutral navigation entry points', () => {
  it('does not describe the generic welcome or empty map as beer only', () => {
    const welcome = readFileSync('app/index.tsx', 'utf8');
    expect(welcome).toContain('Stamp the experience');
    expect(welcome).not.toMatch(/Stamp the glass|>Beer<\/Text>/);
    const emptyMap = readFileSync('src/components/CityPassportMap.web.tsx', 'utf8');
    expect(emptyMap).not.toMatch(/beer map|Stamp a pour/i);
  });
});

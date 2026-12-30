import { describe, expect, it } from 'vitest';
import { getAdaptiveLayout } from '../src/lib/adaptiveLayout';

describe('native window-adaptive app layout', () => {
  it('keeps a compact iPhone one-column and usable with larger text', () => {
    expect(getAdaptiveLayout(375, 1, 'ios', true)).toMatchObject({ rail: false, twoPane: false, narrow: true });
    expect(getAdaptiveLayout(626, 1.4, 'ios', true)).toMatchObject({ twoPane: false, narrow: true });
  });
  it('adapts the Duo-size unfolded window without hardcoding the device model', () => {
    expect(getAdaptiveLayout(466, 1, 'ios', true).twoPane).toBe(false);
    expect(getAdaptiveLayout(626, 1, 'ios', true).twoPane).toBe(true);
  });
  it('moves Android navigation to a rail at medium widths and accounts for it before choosing panes', () => {
    expect(getAdaptiveLayout(390, 1, 'android', true)).toMatchObject({ rail: false, twoPane: false });
    expect(getAdaptiveLayout(600, 1, 'android', true)).toMatchObject({ rail: true, availableWidth: 512, twoPane: false });
    expect(getAdaptiveLayout(840, 1, 'android', true)).toMatchObject({ rail: true, availableWidth: 752, twoPane: true });
  });
  it('reacts to the actual content pane after a native sidebar or window change', () => {
    expect(getAdaptiveLayout(890, 1, 'ios', true, 508).twoPane).toBe(false);
    expect(getAdaptiveLayout(890, 1, 'ios', true, 650).twoPane).toBe(true);
  });
  it('accounts for asymmetric system reservations before choosing panes', () => {
    expect(getAdaptiveLayout(667, 1, 'ios', true, 667, 80)).toMatchObject({ availableWidth: 587, twoPane: false });
    expect(getAdaptiveLayout(800, 1, 'ios', true, 800, 80)).toMatchObject({ availableWidth: 720, twoPane: true });
  });
  it('does not subtract a navigation rail from standalone forms', () => {
    expect(getAdaptiveLayout(626, 1, 'android', false)).toMatchObject({ rail: false, availableWidth: 626 });
  });
});

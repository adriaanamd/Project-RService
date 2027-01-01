import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  colorForStopKind,
  formatStopKindLabel,
  RSHS3_DEFAULT_STOPS,
} from './routing-stops';
import { RoutingPin, RoutingService } from './routing.service';

describe('Routing stops (campus, student homes, pickup/dropoff zones)', () => {
  let service: RoutingService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(RoutingService);
  });

  it('includes campus, student homes, pickup zones, and drop-off zones in default RSHS III stops', () => {
    const kinds = new Set(RSHS3_DEFAULT_STOPS.map((s) => s.kind));
    expect(kinds.has('campus')).toBe(true);
    expect(kinds.has('student_home')).toBe(true);
    expect(kinds.has('pickup_zone')).toBe(true);
    expect(kinds.has('dropoff_zone')).toBe(true);

    expect(formatStopKindLabel('student_home')).toBe('Home');
    expect(formatStopKindLabel('pickup_zone')).toBe('Pickup');
    expect(formatStopKindLabel('dropoff_zone')).toBe('Drop-off');
    expect(colorForStopKind('campus')).toMatch(/^#/);
  });

  it('builds distinct source/target graphs for morning pickup vs afternoon dismissal', () => {
    const shuttles: RoutingPin[] = [
      { id: 's1', label: 'Shuttle RS-03', lat: 14.8289, lng: 120.3147, kind: 'source', stopKind: 'shuttle' },
    ];

    const dismissal = service.buildTripPins('to_home', shuttles, RSHS3_DEFAULT_STOPS);
    expect(dismissal.sources.some((s) => s.stopKind === 'campus')).toBe(true);
    expect(dismissal.targets.every((t) => t.stopKind === 'student_home' || t.stopKind === 'dropoff_zone')).toBe(true);

    const morning = service.buildTripPins('to_school', shuttles, RSHS3_DEFAULT_STOPS);
    expect(morning.targets.some((t) => t.stopKind === 'pickup_zone')).toBe(true);
    expect(morning.targets.some((t) => t.stopKind === 'student_home')).toBe(true);
    expect(morning.targets.some((t) => t.stopKind === 'campus')).toBe(true);
  });

  it('persists custom student home and pickup/dropoff stops in localStorage', () => {
    const customStop = {
      id: 'custom-home-1',
      regionId: 'balanga-bataan',
      label: 'Custom Student Home',
      initials: 'H9',
      kind: 'student_home' as const,
      lat: 14.676,
      lng: 120.5361,
      isCustom: true,
    };

    service.persistCustomStops([...RSHS3_DEFAULT_STOPS, customStop]);
    const loaded = service.getStopsForRegion('balanga-bataan');
    expect(loaded.length).toBe(1);
    expect(loaded[0].label).toBe('Custom Student Home');
  });
});

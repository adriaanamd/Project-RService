import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateSafetyTelemetry } from '../../../../core/safety/safety-policy';
import { buildSafetyScenarios } from '../../../../core/safety/safety-scenarios';
import { DemoSafetyStoreService } from '../../../../core/services/demo-safety-store.service';
import { AdminSafetyIncidentsPanelComponent } from './safety-incidents-panel.component';

describe('AdminSafetyIncidentsPanelComponent', () => {
  const scenarios = buildSafetyScenarios('u-driver-1');

  beforeEach(() => {
    localStorage.clear();
  });

  function seedScenario(store: DemoSafetyStoreService, scenarioId: string): void {
    const s = scenarios.find((x) => x.id === scenarioId)!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'u-driver-1',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
      checkinTimedOut: s.checkinTimedOut,
    });
    store.recordDecision({
      driverId: 'u-driver-1',
      driverName: 'Juan Dela Cruz',
      reportedByUserId: 'u-driver-1',
      decision,
      driverSamples: s.driverSamples,
    });
  }

  it('renders production queue without any simulator lab UI and shows braking guardrail badge', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSafetyIncidentsPanelComponent],
    }).compileComponents();

    const store = TestBed.inject(DemoSafetyStoreService);
    seedScenario(store, 'sudden-braking');

    const fixture = TestBed.createComponent(AdminSafetyIncidentsPanelComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="scenario-simulator-panel"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="braking-guardrail-badge"]')).toBeTruthy();
    expect(fixture.componentInstance.safety.stats().activeSos).toBe(0);
    expect(fixture.componentInstance.safety.stats().activeWarnings).toBe(1);
  });

  it('displays SOS incident with 17 occupants and supports Acknowledge -> Dispatch -> Resolve', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSafetyIncidentsPanelComponent],
    }).compileComponents();

    const store = TestBed.inject(DemoSafetyStoreService);
    seedScenario(store, 'rear-end-collision-sos');

    const fixture = TestBed.createComponent(AdminSafetyIncidentsPanelComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('17');
    expect(text).toContain('SOS');
    expect(fixture.componentInstance.safety.stats().unacknowledgedSos).toBe(1);

    (fixture.nativeElement.querySelector('[data-testid="action-ack-btn"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.safety.stats().unacknowledgedSos).toBe(0);
    expect(fixture.componentInstance.safety.stats().activeSos).toBe(1);

    (fixture.nativeElement.querySelector('[data-testid="action-dispatch-btn"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-testid="action-resolve-btn"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.safety.stats().activeSos).toBe(0);
    expect(fixture.componentInstance.safety.stats().resolvedToday).toBe(1);
  });
});

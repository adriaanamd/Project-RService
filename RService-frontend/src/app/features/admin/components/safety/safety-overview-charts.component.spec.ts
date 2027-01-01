import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateSafetyTelemetry } from '../../../../core/safety/safety-policy';
import { buildSafetyScenarios } from '../../../../core/safety/safety-scenarios';
import { DemoSafetyStoreService } from '../../../../core/services/demo-safety-store.service';
import { AdminSafetyOverviewChartsComponent } from './safety-overview-charts.component';

describe('AdminSafetyOverviewChartsComponent', () => {
  const scenarios = buildSafetyScenarios('u-driver-1');

  beforeEach(() => {
    localStorage.clear();
  });

  it('renders safety KPIs, severity donut, 7-day trend, and signal bars from live incidents', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSafetyOverviewChartsComponent],
    }).compileComponents();

    const store = TestBed.inject(DemoSafetyStoreService);
    for (const id of ['sudden-braking', 'rear-end-collision-sos']) {
      const s = scenarios.find((x) => x.id === id)!;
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

    const fixture = TestBed.createComponent(AdminSafetyOverviewChartsComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Safety & Incident Analytics');
    expect(text).toContain('Severity Mix');
    expect(text).toContain('7-Day Incident Trend');
    expect(text).toContain('Signal Breakdown');
    expect(text).toContain('17');

    const openSpy = vi.fn();
    fixture.componentInstance.openSafety.subscribe(openSpy);
    (fixture.nativeElement.querySelector('[data-testid="overview-open-safety-btn"]') as HTMLButtonElement).click();
    expect(openSpy).toHaveBeenCalledTimes(1);
  });
});

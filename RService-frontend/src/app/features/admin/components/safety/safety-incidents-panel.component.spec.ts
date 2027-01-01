import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AdminSafetyIncidentsPanelComponent } from './safety-incidents-panel.component';

describe('AdminSafetyIncidentsPanelComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('replays sudden braking as WARNING ONLY with guardrail badge and zero SOS', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSafetyIncidentsPanelComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(AdminSafetyIncidentsPanelComponent);
    fixture.detectChanges();

    const runBrake = fixture.nativeElement.querySelector(
      '[data-testid="sim-run-sudden-braking"]',
    ) as HTMLButtonElement;
    runBrake.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="braking-guardrail-badge"]')).toBeTruthy();
    expect(fixture.componentInstance.safety.stats().activeSos).toBe(0);
    expect(fixture.componentInstance.safety.stats().activeWarnings).toBe(1);
  });

  it('replays rear-end collision as SOS with 17 occupants and supports Acknowledge -> Dispatch -> Resolve', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSafetyIncidentsPanelComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(AdminSafetyIncidentsPanelComponent);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-testid="sim-run-rear-end-collision-sos"]') as HTMLButtonElement).click();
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

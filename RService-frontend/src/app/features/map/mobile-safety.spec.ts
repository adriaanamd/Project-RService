import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickManifestSheetComponent } from './quick-manifest-sheet/quick-manifest-sheet.component';
import { SafetyCheckinModalComponent } from './safety-checkin-modal/safety-checkin-modal.component';
import { SafetySosHudComponent } from './safety-sos-hud/safety-sos-hud.component';

describe('Mobile safety components', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('renders sudden braking warning banner without SOS escalation alarm', async () => {
    await TestBed.configureTestingModule({
      imports: [SafetySosHudComponent],
    }).compileComponents();

    const fixture: ComponentFixture<SafetySosHudComponent> = TestBed.createComponent(SafetySosHudComponent);
    fixture.componentRef.setInput('occupantTotal', 17);
    fixture.componentRef.setInput('brakingWarning', 'Sudden braking warning — capped');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Warning Only · Sudden Braking');
    expect(text).toContain('17 onboard');
    expect(text).toContain('No SOS triggered');
  });

  it('emits confirmSafe and sendSosNow from SafetyCheckinModalComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [SafetyCheckinModalComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(SafetyCheckinModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('secondsLeft', 18);
    fixture.detectChanges();

    const safeSpy = vi.fn();
    const sosSpy = vi.fn();
    fixture.componentInstance.confirmSafe.subscribe(safeSpy);
    fixture.componentInstance.sendSosNow.subscribe(sosSpy);

    (fixture.nativeElement.querySelector('[data-testid="checkin-safe-btn"]') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('[data-testid="checkin-sos-now-btn"]') as HTMLButtonElement).click();

    expect(safeSpy).toHaveBeenCalledTimes(1);
    expect(sosSpy).toHaveBeenCalledTimes(1);
  });

  it('emits saved student and teacher counts from QuickManifestSheetComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [QuickManifestSheetComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(QuickManifestSheetComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', 15);
    fixture.componentRef.setInput('teachers', 1);
    fixture.detectChanges();

    const saveSpy = vi.fn();
    fixture.componentInstance.save.subscribe(saveSpy);
    (fixture.nativeElement.querySelector('[data-testid="manifest-save-btn"]') as HTMLButtonElement).click();

    expect(saveSpy).toHaveBeenCalledWith({ students: 15, teachers: 1 });
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { MapComponent } from './map.component';

describe('MapComponent (S4)', () => {
  let store: DemoStoreService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [MapComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('shows JDC driver pin for student and toggles fullscreen state', () => {
    const fixture = TestBed.createComponent(MapComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Welcome');
    expect(el.querySelector('[data-testid="map-marker-list"]')?.textContent).toContain('JDC');

    expect(fixture.componentInstance.isFullscreen()).toBe(false);
    fixture.componentInstance.toggleFullscreen();
    expect(fixture.componentInstance.isFullscreen()).toBe(true);

    expect(fixture.componentInstance.routingDrawerOpen()).toBe(false);
    fixture.componentInstance.toggleRoutingDrawer();
    fixture.detectChanges();
    expect(fixture.componentInstance.routingDrawerOpen()).toBe(true);
    expect(el.querySelector('[data-testid="map-bmssp-drawer"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="map-trip-direction"]')?.textContent).toContain('Dismissal');
    fixture.componentInstance.setTripDirection('to_home');
    expect(fixture.componentInstance.tripDirection()).toBe('to_home');
  });
});

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SpatialGridIndex } from '../../../../core/routing/bmssp/spatial-grid.index';
import { parseOverpassToRoadGraph } from '../../../../core/routing/osm/overpass-parser';
import { LoadedRoadNetwork, RoadNetworkService } from '../../../../core/routing/osm/road-network.service';
import { AdminRouteLabPanelComponent } from './route-lab-panel.component';

const MOCK_GRAPH = parseOverpassToRoadGraph(
  {
    elements: [
      { type: 'node', id: 1, lat: 14.8289, lon: 120.305 },
      { type: 'node', id: 2, lat: 14.8264, lon: 120.311 },
      { type: 'node', id: 3, lat: 14.8289, lon: 120.318 },
      { type: 'node', id: 4, lat: 14.825, lon: 120.309 },
      {
        type: 'way',
        id: 100,
        nodes: [1, 2, 3],
        tags: { highway: 'primary', name: 'Rizal Highway', maxspeed: '50' },
      },
      {
        type: 'way',
        id: 101,
        nodes: [2, 4],
        tags: { highway: 'secondary', name: 'Kalayaan Avenue', maxspeed: '40' },
      },
    ],
  },
  { regionLabel: 'RSHS III · Olongapo', source: 'snapshot' },
);

const MOCK_NETWORK: LoadedRoadNetwork = {
  graph: MOCK_GRAPH,
  spatialIndex: new SpatialGridIndex(MOCK_GRAPH),
  cacheHit: true,
  usedFallbackSnapshot: true,
  backendSource: 'bundled-snapshot',
};

describe('AdminRouteLabPanelComponent', () => {
  beforeEach(async () => {
    const mockRoadNet = {
      activeNetwork: vi.fn(() => MOCK_NETWORK),
      loading: vi.fn(() => false),
      lastError: vi.fn(() => null),
      loadRegion: vi.fn(async () => MOCK_NETWORK),
      loadBoundingBox: vi.fn(async () => MOCK_NETWORK),
      cancelPending: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AdminRouteLabPanelComponent],
      providers: [{ provide: RoadNetworkService, useValue: mockRoadNet }],
    }).compileComponents();
  });

  it('renders world region picker, Leaflet container, metrics, and exact parity after load', async () => {
    const fixture = TestBed.createComponent(AdminRouteLabPanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="route-region-picker"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="route-lab-map"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="routing-controls"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="parity-badge"]')?.textContent).toContain('Exact Parity');
    const summaryBtns = el.querySelectorAll('.rl-assign-summary');
    expect(summaryBtns.length).toBeGreaterThanOrEqual(7);
    (summaryBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="routing-assignments"]')?.textContent).toMatch(/Rizal Highway|Kalayaan Avenue/);
    expect(el.querySelector('[data-testid="routing-assignments"]')?.textContent).toContain('Home');
    expect(el.querySelector('[data-testid="routing-assignments"]')?.textContent).toContain('Pickup');
    expect(el.querySelector('[data-testid="routing-assignments"]')?.textContent).toContain('Drop-off');

    fixture.componentInstance.onTripDirectionChange('to_home');
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();
    expect(fixture.componentInstance.tripDirection()).toBe('to_home');
    expect(fixture.componentInstance.targets().every((t) => t.stopKind === 'student_home' || t.stopKind === 'dropoff_zone')).toBe(true);
  });

  it('clears and toggles metric / bound settings cleanly', async () => {
    const fixture = TestBed.createComponent(AdminRouteLabPanelComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    comp.onMetricChange('duration');
    expect(comp.metric()).toBe('duration');
    expect(comp.boundValue()).toBe(180);

    comp.onClearPins();
    expect(comp.sources().length).toBe(0);
    expect(comp.targets().length).toBe(0);
    expect(comp.computation()).toBeNull();
  });
});

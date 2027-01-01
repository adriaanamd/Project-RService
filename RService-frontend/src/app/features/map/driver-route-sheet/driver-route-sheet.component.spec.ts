import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { runBmssp } from '../../../core/routing/bmssp/bmssp-solver';
import { buildRoadGraph } from '../../../core/routing/bmssp/road-graph.builder';
import { RoutingComputation } from '../../../core/routing/routing.service';
import { DriverRouteSheetComponent } from './driver-route-sheet.component';

function mockComputation(): RoutingComputation {
  const graph = buildRoadGraph(
    [
      { lat: 14.8289, lng: 120.3147 },
      { lat: 14.8264, lng: 120.3095 },
    ],
    [{ from: 0, to: 1, distanceMeters: 620, durationSeconds: 50, roadName: 'Kalayaan Avenue' }],
  );
  const bmssp = runBmssp(graph, [0], { metric: 'duration' });
  const src = {
    id: 'drv-1',
    label: 'Juan Dela Cruz',
    lat: 14.8289,
    lng: 120.3147,
    kind: 'source' as const,
    stopKind: 'shuttle' as const,
    vertexId: 0,
    snappedLat: 14.8289,
    snappedLng: 120.3147,
    snapDistanceMeters: 0,
  };
  const tgt = {
    id: 'stu-1',
    label: 'John Andrei King',
    lat: 14.8264,
    lng: 120.3095,
    kind: 'target' as const,
    stopKind: 'student_home' as const,
    studentId: 'u-student-1',
    vertexId: 1,
    snappedLat: 14.8264,
    snappedLng: 120.3095,
    snapDistanceMeters: 0,
  };
  const assignment = {
    target: tgt,
    assignedSource: src,
    path: {
      targetVertex: 1,
      sourceVertex: 0,
      reachable: true,
      totalCost: 50,
      distanceMeters: 620,
      durationSeconds: 50,
      nodeIds: [0, 1],
      coordinates: [
        [14.8289, 120.3147] as [number, number],
        [14.8264, 120.3095] as [number, number],
      ],
      steps: [
        {
          roadName: 'Kalayaan Avenue',
          highway: 'secondary',
          distanceMeters: 620,
          durationSeconds: 50,
          startLat: 14.8289,
          startLng: 120.3147,
        },
      ],
    },
  };

  return {
    executionEngine: 'local-fallback',
    graph,
    config: {
      metric: 'duration',
      bound: null,
      useConstantDegree: false,
      recordTrace: false,
      compareWithDijkstra: false,
      tripDirection: 'to_school',
    },
    snappedSources: [src],
    snappedTargets: [tgt],
    bmsspResult: bmssp,
    dijkstraMetrics: null,
    bmsspMetrics: bmssp.metrics,
    parity: null,
    assignments: [assignment],
    orderedAssignments: [assignment],
    voronoi: [],
    pivotCoords: [],
    trace: [],
  };
}

describe('DriverRouteSheetComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DriverRouteSheetComponent],
    }).compileComponents();
  });

  it('displays next stop, street turn hint, skipped absent note, and emits quick boarding', () => {
    const fixture = TestBed.createComponent(DriverRouteSheetComponent);
    fixture.componentRef.setInput('isDriver', true);
    fixture.componentRef.setInput('tripDirection', 'to_school');
    fixture.componentRef.setInput('computation', mockComputation());
    fixture.componentRef.setInput('absentNames', ['Marianne Sylvia']);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Active Route Queue');
    expect(el.querySelector('[data-testid="driver-next-stop"]')?.textContent).toContain('Kalayaan Avenue');
    expect(el.querySelector('[data-testid="driver-absent-skipped"]')?.textContent).toContain('Marianne Sylvia');

    let emitted: { studentId: string; type: string } | undefined;
    fixture.componentInstance.markBoarding.subscribe((e) => (emitted = e));

    (el.querySelector('[data-testid="driver-quick-pickup"]') as HTMLButtonElement).click();
    expect(emitted?.studentId).toBe('u-student-1');
    expect(emitted?.type).toBe('pickup');
  });
});

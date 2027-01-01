import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoSafetyStoreService } from './demo-safety-store.service';
import { SafetyOfflineQueueService } from './safety-offline-queue.service';
import { SafetyService } from './safety.service';
import { SafetyTelemetryCollectorService } from './safety-telemetry-collector.service';

describe('Safety services (store, collector, offline queue, orchestration)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('tracks sudden braking replay as warning-only with zero active SOS', () => {
    const safety = TestBed.inject(SafetyService);
    const { decision, incident } = safety.runScenarioSimulation('sudden-braking');

    expect(decision.severity).toBe('warning');
    expect(decision.brakingOnlyCapped).toBe(true);
    expect(incident?.severity).toBe('warning');
    expect(safety.stats().activeWarnings).toBe(1);
    expect(safety.stats().activeSos).toBe(0);
  });

  it('escalates rear-end collision replay to active SOS with 17 occupants and supports admin lifecycle', async () => {
    const safety = TestBed.inject(SafetyService);
    const { incident } = safety.runScenarioSimulation('rear-end-collision-sos');

    expect(incident).toBeTruthy();
    expect(incident?.severity).toBe('sos');
    expect(incident?.occupants.total).toBe(17);
    expect(safety.stats().unacknowledgedSos).toBe(1);
    expect(safety.stats().occupantsAtRisk).toBe(17);

    await safety.transitionIncident(incident!.id, 'acknowledged', 'Coordinator notified emergency unit');
    expect(safety.stats().unacknowledgedSos).toBe(0);
    expect(safety.stats().activeSos).toBe(1);

    await safety.transitionIncident(incident!.id, 'dispatched', 'Rescue dispatched to SCTEX KM 22');
    await safety.transitionIncident(incident!.id, 'resolved', 'All occupants accounted for');
    expect(safety.stats().activeSos).toBe(0);
    expect(safety.stats().resolvedToday).toBe(1);
  });

  it('buffers telemetry samples cleanly inside ring limit without Apple APIs', () => {
    const collector = TestBed.inject(SafetyTelemetryCollectorService);
    collector.clearBuffer();
    const start = Date.parse('2027-01-01T07:00:00.000Z');
    for (let i = 0; i < 105; i += 1) {
      collector.pushSample({
        userId: 'd1',
        role: 'driver',
        lat: 14.9 + i * 0.0001,
        lng: 120.45,
        recordedAt: new Date(start + i * 1000).toISOString(),
      });
    }
    expect(collector.bufferSize()).toBe(90);
  });

  it('persists and drains offline telemetry and manual SOS queues', () => {
    const queue = TestBed.inject(SafetyOfflineQueueService);
    queue.enqueueSos({
      driverId: 'd1',
      lat: 14.901,
      lng: 120.456,
      note: 'Rear-end impact',
      teacherCount: 1,
      studentCount: 15,
    });
    expect(queue.pendingSos().length).toBe(1);
    const drained = queue.drainSos();
    expect(drained[0].studentCount).toBe(15);
    expect(queue.pendingSos().length).toBe(0);
  });

  it('resolves check-in safely when driver cancels countdown', () => {
    const safety = TestBed.inject(SafetyService);
    const store = TestBed.inject(DemoSafetyStoreService);
    const { incident } = safety.runScenarioSimulation('rear-end-collision-sos');
    store.transitionIncident({
      incidentId: incident!.id,
      nextStatus: 'false_alarm',
      actorId: 'u-admin-1',
      actorName: 'Admin',
      note: 'Drill test',
    });
    expect(store.stats().activeSos).toBe(0);
  });
});

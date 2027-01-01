import { Injectable, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import {
  HeuristicDecision,
  SafetyIncidentEvent,
  SafetyIncidentRecord,
  SafetyIncidentStatus,
  SafetyScenarioDefinition,
  SafetyStats,
  TelemetrySample,
} from '../safety/safety.model';
import { SAFETY_THRESHOLDS } from '../safety/safety-config';
import { evaluateSafetyTelemetry } from '../safety/safety-policy';
import { buildSafetyScenarios } from '../safety/safety-scenarios';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoSafetyStoreService } from './demo-safety-store.service';
import { SafetyOfflineQueueService } from './safety-offline-queue.service';
import { SafetyTelemetryCollectorService } from './safety-telemetry-collector.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class SafetyService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiClientService);
  private readonly demoSafety = inject(DemoSafetyStoreService);
  private readonly collector = inject(SafetyTelemetryCollectorService);
  private readonly offlineQueue = inject(SafetyOfflineQueueService);
  private readonly toast = inject(ToastService);

  private readonly remoteIncidents = signal<SafetyIncidentRecord[]>([]);
  private readonly remoteEventsByIncident = signal<Record<string, SafetyIncidentEvent[]>>({});
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  readonly lastDecision = signal<HeuristicDecision | null>(null);
  readonly activeCheckinIncidentId = signal<string | null>(null);
  readonly checkinSecondsLeft = signal<number>(0);
  readonly activeBrakingWarning = signal<string | null>(null);
  readonly simulatedScenarios = computed<SafetyScenarioDefinition[]>(() => {
    const driverId = this.auth.currentUser()?.id ?? 'u-driver-1';
    return buildSafetyScenarios(driverId);
  });

  readonly incidents = computed<SafetyIncidentRecord[]>(() => {
    const simItems = this.demoSafety.incidents().filter((i) => i.isSimulation);
    if (!this.api.isConfigured()) {
      return this.demoSafety.incidents();
    }
    return [...simItems, ...this.remoteIncidents()];
  });

  readonly stats = computed<SafetyStats>(() => {
    const items = this.incidents();
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeSosItems = items.filter(
      (i) => i.severity === 'sos' && ['sos_active', 'acknowledged', 'dispatched'].includes(i.status),
    );
    return {
      activeSos: activeSosItems.length,
      unacknowledgedSos: items.filter((i) => i.severity === 'sos' && i.status === 'sos_active').length,
      activeWarnings: items.filter(
        (i) => i.severity === 'warning' && ['warning', 'countdown'].includes(i.status),
      ).length,
      pendingCheckins: items.filter((i) => i.status === 'countdown').length,
      resolvedToday: items.filter(
        (i) =>
          ['resolved', 'false_alarm'].includes(i.status) &&
          (i.resolvedAt ?? '').slice(0, 10) === todayStr,
      ).length,
      occupantsAtRisk: activeSosItems.reduce((sum, i) => sum + (i.occupants?.total ?? 1), 0),
    };
  });

  readonly activeSosIncidents = computed<SafetyIncidentRecord[]>(() =>
    this.incidents().filter(
      (i) => i.severity === 'sos' && ['sos_active', 'acknowledged', 'dispatched'].includes(i.status),
    ),
  );

  readonly unacknowledgedSosIncidents = computed<SafetyIncidentRecord[]>(() =>
    this.incidents().filter((i) => i.severity === 'sos' && i.status === 'sos_active'),
  );

  readonly driverManifest = computed(() => {
    const user = this.auth.currentUser();
    const driverId =
      user?.role === 'driver'
        ? user.id
        : (this.auth.assignedDriver()?.driverId ?? 'u-driver-1');
    const saved = this.demoSafety.getManifest(driverId);
    const rosterCount = this.auth
      .assignedStudents()
      .filter((s) => !s.isAbsentToday).length;
    const students = saved.studentsOverride ?? rosterCount;
    const teachers = saved.teachers;
    return { driver: 1, students, teachers, total: 1 + students + teachers };
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user && this.api.isConfigured()) {
        void this.refreshRemoteIncidents();
        void this.flushOfflineQueues();
      } else if (!user && this.api.isConfigured()) {
        this.remoteIncidents.set([]);
        this.remoteEventsByIncident.set({});
      }
      if (user && (user.role === 'driver' || user.role === 'student')) {
        this.collector.startOptionalMotionSensor();
      } else {
        this.collector.stopOptionalMotionSensor();
      }
    });
  }

  ngOnDestroy(): void {
    this.clearCountdownTimer();
  }

  getEventsForIncident(incidentId: string): SafetyIncidentEvent[] {
    const isDemo = this.demoSafety.incidents().some((i) => i.id === incidentId);
    return isDemo || !this.api.isConfigured()
      ? this.demoSafety.getEventsFor(incidentId)
      : (this.remoteEventsByIncident()[incidentId] ?? []);
  }

  async refreshRemoteIncidents(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<{ incidents: SafetyIncidentRecord[] }>('incidents');
      this.remoteIncidents.set(res.incidents ?? []);
    } catch {
      // Transient refresh errors ignored; cached state stays intact
    }
  }

  async loadIncidentDetail(incidentId: string): Promise<void> {
    if (this.demoSafety.incidents().some((i) => i.id === incidentId)) return;
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<{
        incident: SafetyIncidentRecord;
        events: SafetyIncidentEvent[];
      }>(`incidents/${incidentId}`);
      this.remoteEventsByIncident.update((prev) => ({
        ...prev,
        [incidentId]: res.events ?? [],
      }));
    } catch {
      // Ignore transient load error
    }
  }

  async ingestPosition(params: {
    lat: number;
    lng: number;
    accuracyM?: number | null;
    speedMps?: number | null;
    headingDeg?: number | null;
    source?: 'gps' | 'hybrid' | 'simulated';
    recordedAt?: string;
  }): Promise<HeuristicDecision | null> {
    const user = this.auth.currentUser();
    if (!user || (user.role !== 'driver' && user.role !== 'student')) return null;

    const ring = this.collector.pushSample({
      userId: user.id,
      role: user.role,
      lat: params.lat,
      lng: params.lng,
      accuracyM: params.accuracyM ?? 10,
      speedMps: params.speedMps ?? null,
      headingDeg: params.headingDeg ?? null,
      recordedAt: params.recordedAt ?? new Date().toISOString(),
      source: params.source ?? 'gps',
    });

    const driverId =
      user.role === 'driver' ? user.id : (this.auth.assignedDriver()?.driverId ?? user.id);
    const driverName =
      user.role === 'driver' ? user.fullName : (this.auth.assignedDriver()?.fullName ?? 'Shuttle Driver');
    const decision = evaluateSafetyTelemetry({
      driverId,
      driverSamples: ring,
      manifest: this.driverManifest(),
    });
    this.lastDecision.set(decision);

    if (decision.severity === 'warning' && decision.brakingOnlyCapped) {
      this.activeBrakingWarning.set(decision.summary);
      this.toast.show('Sudden braking detected — warning sent (no SOS triggered).', 'info');
    } else if (decision.severity === 'normal') {
      this.activeBrakingWarning.set(null);
    }

    if (!this.api.isConfigured()) {
      const incident = this.demoSafety.recordDecision({
        driverId,
        driverName,
        reportedByUserId: user.id,
        decision,
        driverSamples: ring,
      });
      if (incident && decision.shouldStartCheckinCountdown) {
        this.startCheckinCountdown(incident.id, decision.checkinCountdownSec);
      }
      return decision;
    }

    try {
      const res = await this.api.request<{ decision: HeuristicDecision; incidentId: string | null }>(
        'incidents/telemetry',
        {
          method: 'POST',
          body: {
            driverId,
            lat: params.lat,
            lng: params.lng,
            accuracyM: params.accuracyM ?? 10,
            speedMps: params.speedMps ?? null,
            headingDeg: params.headingDeg ?? null,
            source: params.source ?? 'gps',
            devicePlatform: this.collector.detectPlatformLabel(),
            recordedAt: ring[ring.length - 1]?.recordedAt,
          },
        },
      );
      if (res.incidentId && res.decision.shouldStartCheckinCountdown) {
        this.startCheckinCountdown(res.incidentId, res.decision.checkinCountdownSec);
      }
      if (res.incidentId) void this.refreshRemoteIncidents();
      return res.decision;
    } catch {
      this.offlineQueue.enqueueTelemetry(ring[ring.length - 1]);
      return decision;
    }
  }

  async triggerManualSos(note?: string, coords?: { lat: number; lng: number }): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    const driverId =
      user.role === 'driver' ? user.id : (this.auth.assignedDriver()?.driverId ?? 'u-driver-1');
    const driverName =
      user.role === 'driver' ? user.fullName : (this.auth.assignedDriver()?.fullName ?? 'Juan Dela Cruz');
    const manifest = this.driverManifest();
    const ring = this.collector.getRingBuffer();
    const latest = coords ?? (ring.length > 0 ? { lat: ring[ring.length - 1].lat, lng: ring[ring.length - 1].lng } : { lat: 14.9012, lng: 120.4565 });

    const sample: TelemetrySample = {
      userId: driverId,
      role: 'driver',
      lat: latest.lat,
      lng: latest.lng,
      recordedAt: new Date().toISOString(),
      source: 'gps',
      devicePlatform: this.collector.detectPlatformLabel(),
    };
    const decision = evaluateSafetyTelemetry({
      driverId,
      driverSamples: ring.length > 0 ? ring : [sample],
      manifest,
      manualSos: true,
    });
    if (note?.trim()) {
      decision.summary = `${decision.summary} Note: ${note.trim()}`;
    }
    this.lastDecision.set(decision);

    if (!this.api.isConfigured()) {
      this.demoSafety.recordDecision({
        driverId,
        driverName,
        reportedByUserId: user.id,
        decision,
        driverSamples: ring.length > 0 ? ring : [sample],
      });
      this.clearCountdownTimer();
      this.activeCheckinIncidentId.set(null);
      this.toast.show('Emergency SOS dispatched to school administrators.', 'error');
      return;
    }

    try {
      await this.api.request('incidents/sos', {
        method: 'POST',
        body: {
          driverId,
          lat: latest.lat,
          lng: latest.lng,
          note,
          teacherCount: manifest.teachers,
          studentCount: manifest.students,
        },
      });
      await this.refreshRemoteIncidents();
      this.toast.show('Emergency SOS dispatched to school administrators.', 'error');
    } catch {
      this.offlineQueue.enqueueSos({
        driverId,
        lat: latest.lat,
        lng: latest.lng,
        note,
        teacherCount: manifest.teachers,
        studentCount: manifest.students,
      });
      this.toast.show('Offline — SOS queued and will dispatch automatically on reconnect.', 'error');
    }
  }

  async respondToCheckin(
    incidentId: string,
    response: 'safe' | 'need_help' | 'timeout',
    note?: string,
  ): Promise<void> {
    const user = this.auth.currentUser();
    this.clearCountdownTimer();
    this.activeCheckinIncidentId.set(null);

    if (!this.api.isConfigured()) {
      this.demoSafety.respondCheckin(
        incidentId,
        response,
        user?.id ?? 'u-driver-1',
        user?.fullName ?? 'Driver',
        note,
      );
      this.toast.show(
        response === 'safe'
          ? 'Marked safe — check-in cleared.'
          : 'SOS escalated immediately to administrators.',
        response === 'safe' ? 'success' : 'error',
      );
      return;
    }

    await this.api.request(`incidents/${incidentId}/checkin`, {
      method: 'POST',
      body: { response, note },
    });
    await this.refreshRemoteIncidents();
  }

  async updateManifest(teachers: number, studentsOverride: number | null): Promise<void> {
    const user = this.auth.currentUser();
    const driverId = user?.role === 'driver' ? user.id : 'u-driver-1';
    this.demoSafety.setManifest(driverId, teachers, studentsOverride);

    if (this.api.isConfigured() && user?.role === 'driver') {
      try {
        await this.api.request('incidents/manifest', {
          method: 'PATCH',
          body: { chaperoneCount: teachers, onboardStudentsOverride: studentsOverride },
        });
      } catch {
        // Keep local manifest active
      }
    }
    this.toast.show(
      `Manifest updated: ${this.driverManifest().students} students, ${this.driverManifest().teachers} teacher(s).`,
      'success',
    );
  }

  async transitionIncident(
    incidentId: string,
    nextStatus: SafetyIncidentStatus,
    note?: string,
  ): Promise<void> {
    const user = this.auth.currentUser();
    const isDemo = this.demoSafety.incidents().some((i) => i.id === incidentId);
    if (isDemo || !this.api.isConfigured()) {
      this.demoSafety.transitionIncident({
        incidentId,
        nextStatus,
        actorId: user?.id ?? 'u-admin-1',
        actorName: user?.fullName ?? 'RService Coordinator',
        note,
      });
      this.toast.show(`Incident updated to ${nextStatus.replace('_', ' ')}`, 'success');
      return;
    }

    await this.api.request(`incidents/${incidentId}/transition`, {
      method: 'POST',
      body: { status: nextStatus, note },
    });
    await Promise.all([this.refreshRemoteIncidents(), this.loadIncidentDetail(incidentId)]);
    this.toast.show(`Incident updated to ${nextStatus.replace('_', ' ')}`, 'success');
  }

  runScenarioSimulation(scenarioId: string): {
    decision: HeuristicDecision;
    incident: SafetyIncidentRecord | null;
  } {
    const scenario = this.simulatedScenarios().find((s) => s.id === scenarioId);
    if (!scenario) {
      throw new Error(`Unknown safety scenario: ${scenarioId}`);
    }
    const decision = evaluateSafetyTelemetry({
      driverId: 'u-driver-1',
      driverSamples: scenario.driverSamples,
      cohortTracks: scenario.cohortTracks,
      activeRoutePolyline: scenario.corridorPolyline,
      manifest: scenario.manifest,
      nowMs: scenario.nowMs,
      checkinTimedOut: scenario.checkinTimedOut,
    });
    this.lastDecision.set(decision);

    const incident = this.demoSafety.recordDecision({
      driverId: 'u-driver-1',
      driverName: 'Juan Dela Cruz',
      reportedByUserId: this.auth.currentUser()?.id ?? 'u-admin-1',
      decision,
      driverSamples: scenario.driverSamples,
      isSimulation: true,
    });

    if (decision.severity === 'normal') {
      this.toast.show('Normal expressway run — 0 alerts raised.', 'success');
    } else if (decision.severity === 'warning') {
      this.toast.show(
        decision.brakingOnlyCapped
          ? 'Sudden braking replay: WARNING ONLY (no SOS sent).'
          : 'Safety warning replay recorded.',
        'info',
      );
    } else {
      this.toast.show(
        `SOS triggered: ${decision.cohortSummary.estimatedOccupants.total} occupants at risk!`,
        'error',
      );
    }

    return { decision, incident };
  }

  clearSimulatedIncidents(): void {
    this.demoSafety.clearSimulations();
    this.toast.show('Cleared simulated safety incidents', 'info');
  }

  startCheckinCountdown(incidentId: string, seconds: number = SAFETY_THRESHOLDS.checkinCountdownSec): void {
    this.clearCountdownTimer();
    this.activeCheckinIncidentId.set(incidentId);
    this.checkinSecondsLeft.set(seconds);
    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) {
      return;
    }
    this.countdownTimer = setInterval(() => {
      const next = this.checkinSecondsLeft() - 1;
      if (next <= 0) {
        this.checkinSecondsLeft.set(0);
        void this.respondToCheckin(incidentId, 'timeout');
      } else {
        this.checkinSecondsLeft.set(next);
      }
    }, 1000);
  }

  async flushOfflineQueues(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;

    const samples = this.offlineQueue.drainTelemetry();
    if (samples.length > 0) {
      const user = this.auth.currentUser();
      const driverId =
        user?.role === 'driver' ? user.id : (this.auth.assignedDriver()?.driverId ?? samples[0].userId);
      try {
        await this.api.request('incidents/telemetry/batch', {
          method: 'POST',
          body: { driverId, samples },
        });
      } catch {
        samples.forEach((s) => this.offlineQueue.enqueueTelemetry(s));
      }
    }

    const sosQueue = this.offlineQueue.drainSos();
    for (const item of sosQueue) {
      try {
        await this.api.request('incidents/sos', {
          method: 'POST',
          body: {
            driverId: item.driverId,
            lat: item.lat,
            lng: item.lng,
            note: item.note,
            teacherCount: item.teacherCount,
            studentCount: item.studentCount,
          },
        });
      } catch {
        this.offlineQueue.enqueueSos(item);
      }
    }
  }

  private clearCountdownTimer(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }
}

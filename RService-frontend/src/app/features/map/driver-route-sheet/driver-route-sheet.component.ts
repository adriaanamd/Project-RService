import { Component, computed, input, output, signal } from '@angular/core';
import { RideEventType } from '../../../core/models/ride.model';
import { RouteOption } from '../../../core/routing/bmssp/bmssp.types';
import { formatDistance, formatDuration } from '../../../core/routing/bmssp/geo.util';
import {
  colorForStopKind,
  formatStopKindLabel,
  TripDirection,
} from '../../../core/routing/routing-stops';
import { RoutingAssignment, RoutingComputation } from '../../../core/routing/routing.service';

@Component({
  selector: 'app-driver-route-sheet',
  standalone: true,
  templateUrl: './driver-route-sheet.component.html',
  styleUrl: './driver-route-sheet.component.scss',
})
export class DriverRouteSheetComponent {
  readonly isDriver = input(false);
  readonly tripDirection = input<TripDirection>('to_school');
  readonly computation = input<RoutingComputation | null>(null);
  readonly routeOptions = input<readonly RouteOption[]>([]);
  readonly selectedRouteOptionId = input<string | null>(null);
  readonly loading = input(false);
  readonly absentNames = input<readonly string[]>([]);
  readonly completedIds = input<ReadonlySet<string>>(new Set<string>());

  readonly tripDirectionChange = output<TripDirection>();
  readonly selectRouteOption = output<string>();
  readonly refreshViewport = output<void>();
  readonly closeSheet = output<void>();
  readonly markBoarding = output<{
    studentId: string;
    label: string;
    type: RideEventType;
  }>();
  readonly selectAssignment = output<RoutingAssignment>();

  readonly expandedId = signal<string | null>(null);
  readonly formatDist = formatDistance;
  readonly formatDur = formatDuration;
  readonly stopLabel = formatStopKindLabel;
  readonly stopColor = colorForStopKind;

  readonly orderedQueue = computed<RoutingAssignment[]>(() => {
    const comp = this.computation();
    if (!comp) return [];
    const done = this.completedIds();
    // Skip zero-distance self-origin campus pin if other active stops exist.
    const list = comp.orderedAssignments.filter(
      (a) => !(a.path.distanceMeters === 0 && comp.orderedAssignments.length > 1),
    );
    return list.sort((a, b) => {
      const aDone = a.target.studentId ? done.has(a.target.studentId) : false;
      const bDone = b.target.studentId ? done.has(b.target.studentId) : false;
      if (aDone !== bDone) return aDone ? 1 : -1;
      return a.path.totalCost - b.path.totalCost;
    });
  });

  readonly nextStop = computed<RoutingAssignment | null>(() => {
    const done = this.completedIds();
    return (
      this.orderedQueue().find((item) => !item.target.studentId || !done.has(item.target.studentId)) ??
      null
    );
  });

  readonly activeOption = computed<RouteOption | null>(() => {
    const opts = this.routeOptions();
    if (opts.length === 0) return null;
    const sel = this.selectedRouteOptionId();
    return opts.find((o) => o.id === sel) ?? opts[0];
  });

  readonly nextTurnSummary = computed<string>(() => {
    const activeOpt = this.activeOption();
    if (activeOpt && activeOpt.steps.length > 0) {
      return activeOpt.steps
        .slice(0, 2)
        .map((s) => s.roadName)
        .join(' → ');
    }
    const next = this.nextStop();
    if (!next || next.path.steps.length === 0) return '';
    return next.path.steps
      .slice(0, 2)
      .map((s) => s.roadName)
      .join(' → ');
  });

  formatDelta(option: RouteOption): string {
    if (option.isRecommended && option.deltaDurationSeconds < 1) return 'Fastest';
    const dSec = Math.round(option.deltaDurationSeconds);
    return dSec <= 0 ? 'Same ETA' : `+${formatDuration(dSec)}`;
  }

  isCompleted(item: RoutingAssignment): boolean {
    return item.target.studentId ? this.completedIds().has(item.target.studentId) : false;
  }

  toggleExpand(id: string): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
  }

  triggerBoarding(item: RoutingAssignment, type: RideEventType): void {
    if (!item.target.studentId) return;
    this.markBoarding.emit({
      studentId: item.target.studentId,
      label: item.target.label,
      type,
    });
  }
}

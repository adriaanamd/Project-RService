import { Component, computed, input } from '@angular/core';
import { TelemetrySnapshotPoint } from '../../../../core/safety/safety.model';

interface SparklineChart {
  label: string;
  unit: string;
  stroke: string;
  points: string;
  minVal: number;
  maxVal: number;
  latestVal: number;
}

@Component({
  selector: 'app-telemetry-sparklines',
  standalone: true,
  template: `
    <div class="rs-spark-grid" data-testid="telemetry-sparklines">
      @for (chart of charts(); track chart.label) {
        <article class="rs-spark-card">
          <div class="rs-spark-head">
            <span>{{ chart.label }}</span>
            <strong class="rs-num-tabular">{{ chart.latestVal.toFixed(1) }} {{ chart.unit }}</strong>
          </div>
          <svg viewBox="0 0 220 52" preserveAspectRatio="none" aria-hidden="true">
            <polyline
              fill="none"
              [attr.stroke]="chart.stroke"
              stroke-width="2.2"
              stroke-linejoin="round"
              stroke-linecap="round"
              [attr.points]="chart.points"
            />
          </svg>
          <div class="rs-spark-foot rs-num-tabular">
            <span>Min {{ chart.minVal.toFixed(1) }}</span>
            <span>Max {{ chart.maxVal.toFixed(1) }}</span>
          </div>
        </article>
      } @empty {
        <p class="rs-spark-empty">No telemetry curve recorded for this incident.</p>
      }
    </div>
  `,
  styles: `
    .rs-spark-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 10px;
    }

    .rs-spark-card {
      border: 1px solid #e2e6ea;
      border-radius: 6px;
      padding: 10px 12px;
      background: #fafcfd;

      svg {
        width: 100%;
        height: 46px;
        display: block;
        margin: 6px 0 4px;
      }
    }

    .rs-spark-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;

      span {
        font-size: 11px;
        font-weight: 700;
        color: #556370;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      strong {
        font-size: 12.5px;
        color: var(--rs-deep-blue);
      }
    }

    .rs-spark-foot {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #78828c;
    }

    .rs-spark-empty {
      font-size: 12px;
      color: #6b7885;
      margin: 0;
    }
  `,
})
export class TelemetrySparklinesComponent {
  readonly snapshot = input<TelemetrySnapshotPoint[]>([]);

  readonly charts = computed<SparklineChart[]>(() => {
    const pts = this.snapshot();
    if (pts.length < 2) return [];

    const speeds = pts.map((p) => p.speedKmh);
    const headings = pts.map((p) => p.headingDeg ?? 0);
    const accels: number[] = [];
    for (let i = 1; i < pts.length; i += 1) {
      const dt = Math.max(0.5, (Date.parse(pts[i].recordedAt) - Date.parse(pts[i - 1].recordedAt)) / 1000);
      accels.push(((pts[i].speedKmh - pts[i - 1].speedKmh) / 3.6) / dt);
    }

    return [
      this.buildChart('Speed', 'km/h', '#18707c', speeds),
      this.buildChart('Longitudinal Accel', 'm/s²', '#c62828', accels),
      this.buildChart('Heading', 'deg', '#d98200', headings),
    ];
  });

  private buildChart(label: string, unit: string, stroke: string, values: number[]): SparklineChart {
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1e-3, maxVal - minVal);
    const points = values
      .map((v, idx) => {
        const x = values.length === 1 ? 110 : (idx / (values.length - 1)) * 212 + 4;
        const y = 46 - ((v - minVal) / span) * 40;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return {
      label,
      unit,
      stroke,
      points,
      minVal,
      maxVal,
      latestVal: values[values.length - 1] ?? 0,
    };
  }
}

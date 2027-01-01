import { Component, computed, inject, output } from '@angular/core';
import { SafetyService } from '../../../../core/services/safety.service';

interface DonutSegment {
  label: string;
  count: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

interface DailySafetyBar {
  label: string;
  sos: number;
  warnings: number;
  x: number;
  sosY: number;
  sosH: number;
  warnY: number;
  warnH: number;
}

interface SignalBar {
  label: string;
  count: number;
  pct: number;
  color: string;
}

@Component({
  selector: 'app-admin-safety-overview-charts',
  standalone: true,
  template: `
    <section class="rs-card rs-safety-overview" data-testid="admin-safety-overview">
      <div class="rs-card-head">
        <div>
          <h2>Safety &amp; Incident Analytics</h2>
          <p>Active alerts, severity distribution, 7-day trend, and detected signal breakdown across all road classes.</p>
        </div>
        <button
          type="button"
          class="rs-btn-xs"
          data-testid="overview-open-safety-btn"
          (click)="openSafety.emit()"
        >
          Open Safety &amp; SOS
        </button>
      </div>

      <div class="rs-ov-sf-metrics rs-num-tabular">
        <div class="rs-ov-sf-tile" [class.is-danger]="safety.stats().activeSos > 0">
          <span>Active SOS</span>
          <strong>{{ safety.stats().activeSos }}</strong>
          <small>{{ safety.stats().unacknowledgedSos }} unacknowledged</small>
        </div>
        <div class="rs-ov-sf-tile is-warn">
          <span>Active Warnings</span>
          <strong>{{ safety.stats().activeWarnings }}</strong>
          <small>Braking &amp; advisories</small>
        </div>
        <div class="rs-ov-sf-tile">
          <span>Pending Check-Ins</span>
          <strong>{{ safety.stats().pendingCheckins }}</strong>
          <small>Awaiting response</small>
        </div>
        <div class="rs-ov-sf-tile">
          <span>Occupants at Risk</span>
          <strong>{{ safety.stats().occupantsAtRisk }}</strong>
          <small>Students + teachers + drivers</small>
        </div>
        <div class="rs-ov-sf-tile is-ok">
          <span>Resolved Today</span>
          <strong>{{ safety.stats().resolvedToday }}</strong>
          <small>Closed or false alarm</small>
        </div>
      </div>

      <div class="rs-sf-charts-grid">
        <!-- Graph 1: Incident Severity Donut -->
        <article class="rs-sf-chart-box">
          <div class="rs-sf-chart-head">
            <div>
              <h3>Severity Mix</h3>
              <p>All recorded warnings &amp; SOS alerts</p>
            </div>
            <span class="rs-badge rs-badge--neutral rs-num-tabular">{{ totalIncidents() }} Total</span>
          </div>

          <div class="rs-sf-donut-layout">
            <svg class="rs-sf-donut-svg" viewBox="0 0 116 116" role="img" aria-label="Safety Incident Severity Chart">
              <circle cx="58" cy="58" r="42" fill="none" stroke="#edf1f4" stroke-width="14" />
              @for (seg of severitySegments(); track seg.label) {
                @if (seg.count > 0) {
                  <circle
                    cx="58"
                    cy="58"
                    r="42"
                    fill="none"
                    [attr.stroke]="seg.color"
                    stroke-width="14"
                    [attr.stroke-dasharray]="seg.dashArray"
                    [attr.stroke-dashoffset]="seg.dashOffset"
                    transform="rotate(-90 58 58)"
                  />
                }
              }
              <text x="58" y="55" text-anchor="middle" class="rs-sf-donut-total">
                {{ totalIncidents() }}
              </text>
              <text x="58" y="70" text-anchor="middle" class="rs-sf-donut-sub">
                INCIDENTS
              </text>
            </svg>

            <ul class="rs-sf-legend">
              @for (seg of severitySegments(); track seg.label) {
                <li>
                  <span class="rs-sf-dot" [style.background]="seg.color"></span>
                  <span class="rs-sf-name">{{ seg.label }}</span>
                  <strong class="rs-num-tabular">{{ seg.count }}</strong>
                  <span class="rs-sf-pct rs-num-tabular">{{ seg.pct }}%</span>
                </li>
              }
            </ul>
          </div>
        </article>

        <!-- Graph 2: 7-Day Safety Trend Column Chart -->
        <article class="rs-sf-chart-box">
          <div class="rs-sf-chart-head">
            <div>
              <h3>7-Day Incident Trend</h3>
              <p>Daily warnings vs. SOS escalations</p>
            </div>
            <div class="rs-sf-mini-legend">
              <span><i style="background:#f2b705"></i>Warn</span>
              <span><i style="background:#c62828"></i>SOS</span>
            </div>
          </div>

          <div class="rs-sf-trend-wrap">
            <svg viewBox="0 0 280 124" class="rs-sf-trend-svg" role="img" aria-label="7-Day Safety Trend Chart">
              <line x1="12" y1="22" x2="268" y2="22" class="rs-sf-grid-line" />
              <line x1="12" y1="60" x2="268" y2="60" class="rs-sf-grid-line" />
              <line x1="12" y1="98" x2="268" y2="98" class="rs-sf-axis-line" />

              @for (day of sevenDayBars(); track day.label) {
                <rect
                  [attr.x]="day.x"
                  [attr.y]="day.warnY"
                  width="12"
                  [attr.height]="day.warnH"
                  rx="2"
                  fill="#f2b705"
                />
                <rect
                  [attr.x]="day.x + 14"
                  [attr.y]="day.sosY"
                  width="12"
                  [attr.height]="day.sosH"
                  rx="2"
                  fill="#c62828"
                />
                <text [attr.x]="day.x + 13" y="114" text-anchor="middle" class="rs-sf-axis-label">
                  {{ day.label }}
                </text>
              }
            </svg>
          </div>
        </article>

        <!-- Graph 3: Signal Breakdown Horizontal Bars -->
        <article class="rs-sf-chart-box">
          <div class="rs-sf-chart-head">
            <div>
              <h3>Signal Breakdown</h3>
              <p>Triggers detected by heuristic category</p>
            </div>
            <span class="rs-badge rs-badge--warning rs-num-tabular">Braking = Warn</span>
          </div>

          <div class="rs-sf-bar-list">
            @for (bar of signalBars(); track bar.label) {
              <div class="rs-sf-bar-row">
                <div class="rs-sf-bar-meta">
                  <span>{{ bar.label }}</span>
                  <strong class="rs-num-tabular">{{ bar.count }}</strong>
                </div>
                <div class="rs-sf-bar-track">
                  <div
                    class="rs-sf-bar-fill"
                    [style.width.%]="bar.pct"
                    [style.background]="bar.color"
                  ></div>
                </div>
              </div>
            }
          </div>
        </article>
      </div>
    </section>
  `,
  styles: `
    @use '../../styles/admin-shared';

    .rs-safety-overview {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .rs-ov-sf-metrics {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 10px;
    }

    .rs-ov-sf-tile {
      border: 1px solid #e2e6ea;
      border-radius: 5px;
      padding: 10px 12px;
      background: #f9fbfc;

      span {
        display: block;
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: #5b6977;
      }

      strong {
        display: block;
        margin: 2px 0;
        font-size: 20px;
        font-weight: 800;
        color: var(--rs-deep-blue);
      }

      small {
        font-size: 11px;
        color: #6d7b88;
      }

      &.is-danger {
        background: #fff5f5;
        border-color: #e05252;

        strong { color: #b71c1c; }
      }

      &.is-warn strong { color: #b56c00; }
      &.is-ok strong { color: #2e9b63; }
    }

    .rs-sf-charts-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }

    .rs-sf-chart-box {
      border: 1px solid #e2e6ea;
      border-radius: 6px;
      padding: 14px;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .rs-sf-chart-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid #edf0f3;

      h3 {
        margin: 0;
        font-size: 13.5px;
        font-weight: 700;
        color: var(--rs-deep-blue);
      }

      p {
        margin: 2px 0 0;
        font-size: 11px;
        color: #606e7b;
      }
    }

    .rs-sf-donut-layout {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .rs-sf-donut-svg {
      width: 108px;
      height: 108px;
      flex-shrink: 0;
    }

    .rs-sf-donut-total {
      font-size: 20px;
      font-weight: 800;
      fill: var(--rs-deep-blue);
      font-variant-numeric: tabular-nums;
    }

    .rs-sf-donut-sub {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.06em;
      fill: #6b7680;
    }

    .rs-sf-legend {
      list-style: none;
      margin: 0;
      padding: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;

      li {
        display: grid;
        grid-template-columns: 9px minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 7px;
        font-size: 11.5px;
      }
    }

    .rs-sf-dot {
      width: 9px;
      height: 9px;
      border-radius: 2px;
    }

    .rs-sf-name {
      color: #364552;
      font-weight: 600;
    }

    .rs-sf-pct {
      color: #6b7680;
      font-size: 10.5px;
      min-width: 28px;
      text-align: right;
    }

    .rs-sf-mini-legend {
      display: inline-flex;
      gap: 8px;
      font-size: 10.5px;
      font-weight: 700;
      color: #54616e;

      span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }

      i {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 2px;
      }
    }

    .rs-sf-trend-wrap {
      flex: 1;
      display: flex;
      align-items: center;
    }

    .rs-sf-trend-svg {
      width: 100%;
      height: auto;
      max-height: 136px;
    }

    .rs-sf-grid-line {
      stroke: #edf0f3;
      stroke-width: 1;
      stroke-dasharray: 3 3;
    }

    .rs-sf-axis-line {
      stroke: #cfd8df;
      stroke-width: 1.5;
    }

    .rs-sf-axis-label {
      font-size: 10px;
      font-weight: 600;
      fill: #54616e;
    }

    .rs-sf-bar-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .rs-sf-bar-meta {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      margin-bottom: 3px;

      span { color: #364552; font-weight: 600; }
      strong { color: var(--rs-deep-blue); }
    }

    .rs-sf-bar-track {
      height: 7px;
      border-radius: 999px;
      background: #eaeff3;
      overflow: hidden;
    }

    .rs-sf-bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.2s ease;
    }

    @media (max-width: 1120px) {
      .rs-ov-sf-metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .rs-sf-charts-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 700px) {
      .rs-ov-sf-metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .rs-sf-charts-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AdminSafetyOverviewChartsComponent {
  readonly safety = inject(SafetyService);
  readonly openSafety = output<void>();

  private readonly radius = 42;
  readonly circumference = 2 * Math.PI * this.radius;

  readonly totalIncidents = computed(() => this.safety.incidents().length);

  readonly severitySegments = computed<DonutSegment[]>(() => {
    const items = this.safety.incidents();
    const total = items.length;
    const specs = [
      {
        label: 'Active SOS',
        count: items.filter(
          (i) => i.severity === 'sos' && ['sos_active', 'acknowledged', 'dispatched'].includes(i.status),
        ).length,
        color: '#c62828',
      },
      {
        label: 'Warnings',
        count: items.filter(
          (i) => i.severity === 'warning' && ['warning', 'countdown'].includes(i.status),
        ).length,
        color: '#f2b705',
      },
      {
        label: 'Resolved',
        count: items.filter((i) => i.status === 'resolved').length,
        color: '#2e9b63',
      },
      {
        label: 'False Alarm',
        count: items.filter((i) => i.status === 'false_alarm').length,
        color: '#78828c',
      },
    ];

    let cumulative = 0;
    return specs.map((s) => {
      const share = total > 0 ? s.count / total : 0;
      const segLen = share * this.circumference;
      const seg: DonutSegment = {
        label: s.label,
        count: s.count,
        pct: Math.round(share * 100),
        color: s.color,
        dashArray: `${segLen} ${this.circumference - segLen}`,
        dashOffset: -cumulative,
      };
      cumulative += segLen;
      return seg;
    });
  });

  readonly sevenDayBars = computed<DailySafetyBar[]>(() => {
    const items = this.safety.incidents();
    const now = new Date();
    const days: Array<{ key: string; label: string; sos: number; warnings: number }> = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now.getTime() - offset * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3);
      days.push({
        key,
        label,
        sos: items.filter((i) => i.severity === 'sos' && i.detectedAt.slice(0, 10) === key).length,
        warnings: items.filter((i) => i.severity === 'warning' && i.detectedAt.slice(0, 10) === key).length,
      });
    }

    const maxVal = Math.max(1, ...days.flatMap((d) => [d.sos, d.warnings]));
    const maxHeight = 72;
    const baselineY = 98;
    const startX = 18;
    const stepX = 36;

    return days.map((d, idx) => {
      const warnH = d.warnings > 0 ? Math.max(6, Math.round((d.warnings / maxVal) * maxHeight)) : 2;
      const sosH = d.sos > 0 ? Math.max(6, Math.round((d.sos / maxVal) * maxHeight)) : 2;
      return {
        label: d.label,
        sos: d.sos,
        warnings: d.warnings,
        x: startX + idx * stepX,
        warnY: baselineY - warnH,
        warnH,
        sosY: baselineY - sosH,
        sosH,
      };
    });
  });

  readonly signalBars = computed<SignalBar[]>(() => {
    const items = this.safety.incidents();
    const countType = (types: string[]) =>
      items.filter(
        (i) => types.includes(i.incidentType) || i.evidence.some((e) => types.includes(e.type)),
      ).length;

    const raw = [
      { label: 'Sudden Braking', count: countType(['sudden_braking']), color: '#f2b705' },
      { label: 'Rear-End Impact', count: countType(['rear_impact_surge', 'collision_suspected']), color: '#c62828' },
      { label: 'Loss of Control', count: countType(['loss_of_control', 'harsh_turn']), color: '#d9534f' },
      { label: 'Off-Road / Deviation', count: countType(['route_deviation']), color: '#d98200' },
      { label: 'Standstill / Dropout', count: countType(['unusual_standstill', 'signal_dropout']), color: '#205873' },
      { label: 'Cohort / Manual SOS', count: countType(['cohort_crash_correlation', 'manual_sos']), color: '#8f1616' },
    ];
    const maxVal = Math.max(1, ...raw.map((r) => r.count));
    return raw.map((r) => ({
      ...r,
      pct: r.count > 0 ? Math.max(8, Math.round((r.count / maxVal) * 100)) : 0,
    }));
  });
}

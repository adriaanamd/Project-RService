import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RoutingComputation } from '../../../../core/routing/routing.service';

@Component({
  selector: 'app-routing-metrics',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    @if (computation(); as comp) {
      <section class="rl-metrics-card" data-testid="routing-metrics">
        <div class="rl-metrics-head">
          <div>
            <h3>BMSSP vs Dijkstra Verification</h3>
            <p>
              k={{ comp.bmsspMetrics.parameters.k }} · t={{ comp.bmsspMetrics.parameters.t }} ·
              l<sub>max</sub>={{ comp.bmsspMetrics.parameters.maxLevel }} ·
              {{ comp.bmsspMetrics.sourceCount }} source(s)
            </p>
          </div>
          <div class="rl-badges">
            <span class="rl-tag" [class.is-edge]="comp.executionEngine === 'edge-function'">
              {{ comp.executionEngine === 'edge-function' ? 'Supabase Edge Fn' : 'Local Fallback' }}
            </span>
            @if (comp.parity; as p) {
              <span
                class="rl-tag"
                [class.is-ok]="p.exactMatch"
                [class.is-fail]="!p.exactMatch"
                data-testid="parity-badge"
              >
                {{
                  p.exactMatch
                    ? 'Exact Parity (' + p.checkedVertices + ' nodes)'
                    : p.mismatchedVertices + ' mismatch'
                }}
              </span>
            }
          </div>
        </div>

        <div class="rl-table-wrap">
          <table class="rl-metrics-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>BMSSP (Duan et al. 2025)</th>
                <th>Dijkstra (Binary Heap)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Execution time</td>
                <td>{{ comp.bmsspMetrics.executionMs | number: '1.2-2' }} ms</td>
                <td>
                  {{ comp.dijkstraMetrics ? (comp.dijkstraMetrics.executionMs | number: '1.2-2') + ' ms' : '—' }}
                </td>
              </tr>
              <tr>
                <td>Edge relaxations</td>
                <td>{{ comp.bmsspMetrics.relaxations.toLocaleString() }}</td>
                <td>{{ comp.dijkstraMetrics?.relaxations?.toLocaleString() ?? '—' }}</td>
              </tr>
              <tr>
                <td>Queue Insert / Pull</td>
                <td>
                  {{ comp.bmsspMetrics.insertOps.toLocaleString() }} /
                  {{ comp.bmsspMetrics.pullOps.toLocaleString() }}
                </td>
                <td>
                  {{ comp.dijkstraMetrics?.insertOps?.toLocaleString() ?? '—' }} /
                  {{ comp.dijkstraMetrics?.pullOps?.toLocaleString() ?? '—' }}
                </td>
              </tr>
              <tr>
                <td>BatchPrepend ops</td>
                <td>{{ comp.bmsspMetrics.batchPrependOps.toLocaleString() }}</td>
                <td>0</td>
              </tr>
              <tr>
                <td>FindPivots / Pivots selected</td>
                <td>
                  {{ comp.bmsspMetrics.pivotCalls.toLocaleString() }} /
                  {{ comp.bmsspMetrics.pivotsSelected.toLocaleString() }}
                </td>
                <td>—</td>
              </tr>
              <tr>
                <td>BaseCase calls / Max depth</td>
                <td>
                  {{ comp.bmsspMetrics.baseCaseCalls.toLocaleString() }} /
                  {{ comp.bmsspMetrics.maxRecursionDepth }}
                </td>
                <td>—</td>
              </tr>
              <tr>
                <td>Vertices reached</td>
                <td>{{ comp.bmsspMetrics.verticesReached.toLocaleString() }}</td>
                <td>{{ comp.dijkstraMetrics?.verticesReached?.toLocaleString() ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: `
    .rl-metrics-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #fff;
      padding: 14px;
    }
    .rl-metrics-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 10px;
    }
    .rl-metrics-head h3 {
      margin: 0;
      font-size: 14px;
      color: #0f172a;
    }
    .rl-metrics-head p {
      margin: 2px 0 0;
      font-size: 11.5px;
      color: #64748b;
      font-variant-numeric: tabular-nums;
    }
    .rl-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .rl-tag {
      padding: 3px 9px;
      border-radius: 999px;
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 700;
    }
    .rl-tag.is-edge {
      background: #dbeafe;
      color: #1d4ed8;
    }
    .rl-tag.is-ok {
      background: #dcfce7;
      color: #166534;
    }
    .rl-tag.is-fail {
      background: #fee2e2;
      color: #991b1b;
    }
    .rl-table-wrap {
      overflow-x: auto;
    }
    .rl-metrics-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .rl-metrics-table th,
    .rl-metrics-table td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid #f1f5f9;
    }
    .rl-metrics-table th {
      font-size: 11px;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.03em;
    }
    .rl-metrics-table td:first-child {
      color: #334155;
      font-weight: 600;
    }
  `,
})
export class RoutingMetricsComponent {
  readonly computation = input<RoutingComputation | null>(null);
}

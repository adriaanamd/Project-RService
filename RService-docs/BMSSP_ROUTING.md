# BMSSP World Road-Network Routing in RService

RService implements the deterministic **Bounded Multi-Source Shortest Path (BMSSP)** algorithm from Duan, Mao, Mao, Shu, and Yin (2025), *"Breaking the Sorting Barrier for Directed Single-Source Shortest Paths"* ([arXiv:2504.17033](https://arxiv.org/abs/2504.17033)), executing over **real OpenStreetMap road networks worldwide** rendered on **Leaflet**.

## Architecture

Following RService's pure Supabase Edge Function architecture:

| Layer | Location | Role |
| --- | --- | --- |
| **Authoritative Backend (Deno Edge Function)** | `RService-backend/supabase/functions/routing/` | Serves `GET /routing/regions`, `GET /routing/network`, `POST /routing/bmssp`, and `POST /routing/compare` with JWT auth, CORS, Overpass API mirror failover, isolate LRU caching, and server-side BMSSP + Dijkstra parity verification. |
| **Frontend Routing Client & Offline Fallback** | `RService-frontend/src/app/core/routing/` | `RoutingService` and `RoadNetworkService` call the `routing` Edge Function through `ApiClientService` when `VITE_API_BASE_URL` and a session are configured. In unconfigured demo/offline mode (matching `DemoStoreService`), they fall back cleanly to the identical pure-TS BMSSP engine, direct Overpass mirrors, IndexedDB cache, and bundled real OSM snapshot. |
| **Bundled Real OSM Snapshot** | `RService-frontend/public/assets/routing/rshs3-olongapo-osm.json` | Genuine OpenStreetMap Overpass extract covering Regional Science High School III, Kalayaan Heights, and Subic Bay Freeport (`1,200` OSM nodes, `302` driveable ways; © OpenStreetMap contributors, ODbL). |
| **Coordinator BMSSP Route Lab** | `RService-frontend/src/app/features/admin/components/route-lab/` | Dedicated `/admin` tab with interactive Leaflet map, world region switcher, **"Load Roads Here"** live viewport Overpass loader, multi-source/target pin picking, bound `B` slider, Voronoi coloring, pivot markers, step-by-step trace playback, constant-degree toggle, side-by-side BMSSP vs Dijkstra metrics, and OSM street directions. |
| **Mobile Map (S4) Drawer** | `RService-frontend/src/app/features/map/` | Collapsible **BMSSP Routes** drawer overlaying road-following shuttle-to-student shortest paths and Voronoi coloring directly on the existing S4 Leaflet map without altering its default Capstone appearance. |

## Algorithm Components

All core components are pure, dependency-free TypeScript using strict CSR adjacency arrays (`head`, `to`, `from`, `distances`, `durations`):

- **Total-Order Key (`BmsspKey`)**: Ordered lexicographically by `(dist, hops, vertexId)` so every shortest-path tree edge strictly increases the key even with equal-weight paths or zero-weight cycles.
- **Deterministic Selection (`bfprt-select.ts`)**: Worst-case linear-time median-of-medians with three-way partitioning.
- **Balanced Block Index (`avl-tree.ts`)**: Deterministic AVL tree indexing `D1` block upper bounds in worst-case $O(\log |D_1|)$ time.
- **Lemma 3.3 Data Structure (`partial-sort-queue.ts`)**: Dual block sequences `D0` (prepend-only batches) and `D1` (sorted-bound blocks with BFPRT splitting) supporting `Insert`, `BatchPrepend`, and `Pull` with exact separator bounds across both heads.
- **Algorithm 1 (`find-pivots.ts`)**: Bounded $k$-step Bellman-Ford relaxation constructing the tight-edge forest and selecting roots with subtree size $\ge k$ (early-exiting to `S` if $|W| > k |S|$).
- **Algorithm 2 (`base-case.ts`)**: Localized bounded multi-source Dijkstra using an indexed binary min-heap (`min-heap.ts`).
- **Algorithm 3 (`bmssp-solver.ts`)**: Recursive BMSSP with parameters $k = \lfloor \log_2^{1/3} n \rfloor$, $t = \lfloor \log_2^{2/3} n \rfloor$, and $l_{\max} = \lceil \log_2 n / t \rceil$, full operation instrumentation, and optional trace recording.
- **Constant-Degree Transform (`constant-degree.ts`)**: Section 2 reduction replacing high-degree vertices with zero-weight directed cycles ($\deg_{\text{out}} \le 2$, $\deg_{\text{in}} \le 2$) while preserving exact shortest-path distances.
- **Dijkstra Reference (`dijkstra-reference.ts`)**: Standard binary-heap oracle verifying exact distance parity on every comparison run.

## Global OpenStreetMap Road Data

- Parses real OSM `node` and `way` elements (`motorway`, `trunk`, `primary`, `secondary`, `tertiary`, `unclassified`, `residential`, `living_street`, `service`, and `*_link` ramps), filtering out `access=private/no`.
- Respects `oneway=yes`, `oneway=-1`, `junction=roundabout`, `motorway` defaults, and `maxspeed` (`km/h` and `mph`).
- Computes true great-circle Haversine edge lengths (meters) and speed-derived travel times (seconds), preserving full polyline geometry and extracting the largest weakly connected component for reliable GPS snapping via `SpatialGridIndex`.
- Built-in area presets cover **Bataan** (Balanga, Dinalupihan), **Zambales** (RSHS III · Olongapo, Subic Town, Iba), and **Pampanga** (San Fernando, Angeles & Clark), plus live **Load Roads Here** Overpass fetching anywhere inside those provincial borders.

## Service Area Borders (Bataan, Zambales, and Pampanga)

Routing and Leaflet map panning are strictly bounded by the real OpenStreetMap administrative boundary polygons (`admin_level=4` + Olongapo City HUC enclave `admin_level=6`):

- **Bataan** (`relation/1504680`)
- **Zambales** (`relation/1504691`) + **Olongapo City** (`relation/14128978`, grouped under Zambales because Olongapo/RSHS III is administratively enclaved inside Zambales' outer border)
- **Pampanga** (`relation/1504669`, outer ring covering Angeles City & Clark Freeport)

Both the `routing` Edge Function (`service-area.ts`) and Leaflet maps (`maxBounds`, border overlays, viewport clipping, and click validation) enforce point-in-polygon containment inside these real province borders.

## Destinations & Trip Modes

RSHS III is not the only routable destination. Both the `routing` Edge Function and Leaflet clients support typed stops across every trip direction:

- **Stop categories**: `shuttle` (live driver GPS), `campus` (RSHS III gate or custom school), `student_home` (student residences & live student pins), `pickup_zone` (morning waiting bays), and `dropoff_zone` (afternoon corridor drop-off points).
- **Trip directions**:
  - `multi_stop` (**All Stops**): Routes active shuttles (`S`) to campus, student homes, pickup zones, and drop-off zones simultaneously.
  - `to_school` (**Pickup → School**): Morning pickup routing from shuttles toward pickup zones, student homes, and RSHS III campus.
  - `to_home` (**Dismissal → Homes**): Afternoon dismissal routing from RSHS III campus and shuttles directly to student homes and drop-off zones.
- **Persistence**: Custom student homes, pickup zones, and drop-off zones clicked onto the Leaflet map persist locally in `localStorage` (`rservice_saved_routing_stops_v1`) and can be removed directly from the assignment list. Default RSHS III stops are also served from `GET /routing/stops?regionId=rshs3-olongapo`.

## Multi-Weight Route Options (Waze / Google Maps Style)

Rather than returning only a single distance, BMSSP runs across four real OSM road-weight profiles plus a penalized-corridor alternate pass (`POST /routing/alternatives` / `route-options.ts`):

- **Fastest (`duration`)**: Minimizes travel time from OSM `maxspeed` / highway class defaults.
- **Shortest (`distance`)**: Minimizes Haversine road length in meters.
- **Safest (`safest`)**: Favors wider `primary`/`secondary`/`tertiary` roads and penalizes narrow `service`/`living_street` shortcuts for school vans.
- **Balanced (`balanced`)**: Blends ETA, fuel distance, and road comfort.
- **Alternate**: Penalizes the primary chosen corridor by `1.75×` and re-runs BMSSP to surface a distinct bypass road when available.

Identical road corridors collapse cleanly while keeping all winning badges (`Fastest · Balanced`), show ETA deltas (`Fastest`, `+35 s`), and render as **clickable polylines on Leaflet** so drivers can tap either an alternate road on the map or its option card.

## Verification

- **Frontend unit + fuzz + real OSM tests**: `npm --prefix RService-frontend test -- --watch=false`
  - Includes 40 randomized sparse/dense directed graph differential fuzz tests against Dijkstra, forced recursion depth overrides, zero-weight cycles, multi-source bounds, constant-degree parity, `PartialSortQueue` block splitting/pull bounds, and exact parity on the real 1,200-node RSHS III Olongapo OSM snapshot.
- **Backend contract & Deno Edge Function tests**: `npm --prefix RService-backend run test:rls` and `npm --prefix RService-backend run test:edge` (when Deno is installed).
- **Playwright E2E**: `RService-frontend/e2e/bmssp-route-lab.spec.ts`.

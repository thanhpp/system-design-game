# Authoring a problem

This guide lists the fields that the game reads. Add a component to `public/components.js` and a problem to `public/problems/`. The builder reads every lesson rule from these files; put no lesson rule in `builder.js`.

## Layers

| File | Holds |
| --- | --- |
| `public/components.js` | `componentDefinitions`, `createComponent`, `cacheReadReplay`. |
| `public/problems/registry.js` | `registerProblem(problem)` and the `registeredProblems` list it fills. |
| `public/problems/<id>.js` | One lesson: board, traffic, goals, walkthrough. One `registerProblem` call. |
| `public/catalog.js` | `sections` and `problems` from `registeredProblems`, plus `problemUrl` and `problemNavigation`. |
| `public/library.js` | The field-guide cards from `problems` and `sections`; `problems[0]` is the cover link. |
| `public/guide.js` | The `data-flow` and `data-icon` diagrams on `index.html`. |
| `public/engine.js` | `evaluate(design, problem)` and the result shape. |
| `public/panel.js` | `#status-panel` from the `design-evaluated` event. |
| `public/builder.js` | Board, tray, settings, links, deploy, steps. It holds no lesson data. |

## Script order

The exact script lists:

```html
<!-- public/index.html -->
<script src="./components.js" defer></script>
<script src="./guide.js" defer></script>
<script src="./problems/registry.js" defer></script>
<script src="./problems/request-journey.js" defer></script>
<script src="./problems/second-read.js" defer></script>
<script src="./problems/morning-rush.js" defer></script>
<script src="./catalog.js" defer></script>
<script src="./library.js" defer></script>

<!-- public/problem.html -->
<script src="./components.js" defer></script>
<script src="./engine.js" defer></script>
<script src="./problems/registry.js" defer></script>
<script src="./problems/request-journey.js" defer></script>
<script src="./problems/second-read.js" defer></script>
<script src="./problems/morning-rush.js" defer></script>
<script src="./catalog.js" defer></script>
<script src="./panel.js" defer></script>
<script src="./builder.js" defer></script>
```

Deferred scripts run in document order. `components.js` must run first. `problems/registry.js` must run before every problem file, and every problem file before `catalog.js`. `panel.js` must run before `builder.js`: `startBuilder()` dispatches the first `design-evaluated` event, and `panel.js` subscribes at the end of its script.

`catalog.js` builds `sections` and `problems` from `registeredProblems` and keeps those global names. A section starts at its first problem in load order; problems inside a section sort by `order`. `problems` is `sections.flatMap(section => section.problems)`. `problemUrl(problem)` uses `problem.route` when present, else `problem.html?id=<id>`. `problemNavigation(problem)` gives `heading`, `href`, and `label` for the next problem.

A new problem adds its `<script src="./problems/<id>.js" defer></script>` tag to both pages, after the other problem files and before `./catalog.js`.
Keep the level stubs: `public/levels/N/index.html` redirects to `problem.html?id=request-journey` (1), `second-read` (2), and `morning-rush` (3). A new level adds the next stub, one problem file, and the problem script tag in both pages.

## Component definition

One entry in `componentDefinitions`:

```js
loadBalancer: {
  label: 'Load balancer', description: 'Splits traffic across backends',
  icon: '<path d="M24 6v10m0 16v10M6 24h12m12 0h12"/>',
  color: '#5b7fd1',
  settings: { targets: { label: 'Backend targets', kind: 'number', min: 1, max: 6, step: 1, default: 1, unit: 'servers' } },
  load: settings => ({ capacity: 300 * settings.targets, baseLatencyMs: 2, flags: {} })
}
```

The map key is the setting id, and a problem setting entry uses the same id.
A setting holds `label`, `kind` (`number` or `select`), `min`/`max`/`step` (number only), `options` (select only), `default`, and `unit` (a short display suffix such as `'s'`; use `''` for none).

`load(settings, traffic)` is pure: no clock, no random, no DOM. `traffic` is the problem `traffic` object, so a component can read a traffic detail; the cache reads `sampleReads`. It returns `capacity` (requests per second; `Infinity` is allowed), `baseLatencyMs` (milliseconds when idle), `flags` (copied into the component result for the panel and `check`; use `{}` for none), `buffers` (`true` when the component holds work; default `false`), and `forwardRatio` (a value from 0 to 1; default 1). Each outgoing link receives `servedRps * forwardRatio`, split evenly over the links.

`cacheReadReplay(ttlSeconds, traffic)` in `components.js` is the shared cache model. It replays `traffic.sampleReads.timesSeconds` and returns `{ reads, misses, staleReplies, missRatio, outcomes }`. A read misses when it is at or after the last fetch plus the lifetime. A reply is stale when the read is at or after `changeAtSeconds` and the copy on hand was fetched before `changeAtSeconds`. `outcomes[i]` is `'hit'` or `'miss'` for sample read `i`. The cache `forwardRatio` is that `missRatio`, and its `flags.sampleOutcomes` is `outcomes`. Without `sampleReads` the miss ratio is 1.

`createComponent` adds the classes `block block-<type>` to the block element and sets `--block-color` to `definition.color`. The `.block` rule in `styles.css` paints with `var(--block-color)`. No `.block-<type>` CSS rule is needed; the class is present if a later rule wants it.

## Component numbers

| Type | `capacity` | `baseLatencyMs` | `load` extras | Settings |
| --- | --- | --- | --- | --- |
| `user` | `Infinity` | 0 | — | none |
| `server` | 300 | 40 | — | none |
| `database` | 300 | 60 | — | none |
| `cache` | 100 | 10 | `forwardRatio: cacheReadReplay(settings.ttlSeconds, traffic).missRatio`; `flags.sampleOutcomes` | `ttlSeconds`: select `[0, 2, 5, 10, 30, 60]`, default 0, unit `'s'` |
| `queue` | `Infinity` | 5 | `buffers: true` | none |
| `worker` | `0.5 * settings.instances` | 50 | — | `instances`: number 1–6, step 1, default 1, unit `'workers'` |
| `loadBalancer` | `300 * settings.targets` | 2 | — | `targets`: number 1–6, step 1, default 1, unit `'servers'` |

## Problem file

One file per problem: `public/problems/<id>.js`.

```js
const secondReadTraffic = { rps: 4, sampleReads: { timesSeconds: [0, 2, 4, 12], changeAtSeconds: 8 } };

registerProblem({
  id: 'second-read', title: 'The second read', icon: 'cache',
  tags: ['Caching', 'Storage'], summary: 'Reuse a profile without keeping an old copy.',
  section: 'Capacity and performance', order: 2,
  lesson: { brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds. A cached copy stays valid until its fetch time plus the cache lifetime.', task: 'Place a Server, Cache, and Database. Choose a cache lifetime. Return no stale profile and keep the database reads to two of the four.' },
  components: { allowed: ['server', 'cache', 'database'], start: ['server'] },
  settings: [{ type: 'cache', id: 'ttlSeconds', options: [0, 2, 5, 10, 30, 60] }],
  requiredLinks: [{ from: 'server', to: 'cache' }, { from: 'cache', to: 'database' }],
  traffic: secondReadTraffic,
  goals: [{ id: 'reads', label: 'Database reads', metric: 'metrics.databaseReads', max: 2, totalFrom: 'metrics.sampleReads' }, { id: 'stale', label: 'Stale replies', metric: 'metrics.staleReplies', max: 0, unit: 'replies' }],
  steps: [{ active: 'server', from: 'server', to: 'cache', text: 'The server checks the cache.' }],
  resultText: { pass: 'Two readers reused the copy.', fail: 'The design did not pass the checks.' },
  check(design, result) {
    const cache = design.components.find(component => component.type === 'cache');
    const database = result.components.find(component => component.type === 'database');
    if (!cache || !database) return {};
    const replay = cacheReadReplay(cache.settings.ttlSeconds, secondReadTraffic);
    return { metrics: { databaseRps: database.servedRps, databaseReads: replay.misses, sampleReads: replay.reads, staleReplies: replay.staleReplies } };
  }
});
```

| Field | Rule |
| --- | --- |
| `id` | Lowercase words with hyphens. It is the URL value `problem.html?id=<id>`. |
| `route` | Optional. `problemUrl` uses it instead of the `id` URL. |
| `title`, `icon`, `tags`, `summary` | The catalog card. `icon` is a component type. `tags` also fills the Topic filter. |
| `section`, `order` | A section starts at its first problem in load order; `order` sorts the problems inside it. |
| `lesson.brief`, `lesson.task` | The mission text; the builder joins them with a space. |
| `components.allowed` | The palette. A design may hold any subset. |
| `components.start` | Types placed at load, at 34% of the board height in list order. Optional. |
| `settings[]` | Exposes one component setting; see below. |
| `requiredLinks[]` | Every entry must be present before the run. Extra links are allowed. |
| `traffic` | `rps` (required), `burst` `{ rps, seconds }` (optional), `sampleReads` `{ timesSeconds, changeAtSeconds }` (optional), `deadlineSeconds` (optional; default `Infinity`). The peak rps is `burst.rps` when `burst` exists, else `rps`. |
| `goals[]` | `{ id, label, metric, max, min, unit, totalFrom }`. Give `max`, `min`, or both. `totalFrom` is an optional second path; when it resolves, the result holds `total` and the panel shows `<actual> of <total>`. |
| `steps[]` | The deploy walkthrough. Each step highlights `active` and the link `from` to `to`, and shows `text` for 1.8 s. Optional. |
| `resultText.pass` | The result card text after a pass; see Builder. |
| `resultText.fail` | The leading text of the failure message in the check card; see Builder. |
| `check(design, result)` | Adds metrics, messages, or a failure; see below. |

Three forms of a `settings` entry: `{ type, id, options }` narrows a select, `{ type, id, min, max }` narrows a number, and `{ type, id, value }` fixes a value and shows no control. An entry can add `default`. The start value is the entry `value` when present, else the entry `default` when it fits the narrowed form, else the component `default` when it fits, else the first narrowed option or `min`. A narrowed entry keeps the component `kind`, `label`, `step`, and `unit`. A setting that no entry exposes keeps the component `default` and is not editable. A control is shown only while its component is on the board. An out-of-range number is clamped on change with an explanation; an empty or otherwise invalid number blocks deploy and uses the start value for evaluation.

A goal reads a path into the result: `system.<field>`, `component.<id>.<field>`, or `metrics.<key>` from `check`. `component.<id>.<field>` finds the component by `id` in `result.components`. A path that resolves to `undefined` fails that goal, and its `message` names the path. `totalFrom` reads a path the same way; a missing total gives `total: null` and hides the `of <total>` text. Goals compare unrounded values; rounding happens only at display. Each result goal holds `{ id, label, pass, actual, target, message, unit, total }`. `target` is `'≤ <max><unit>'` when `max` exists, else `'≥ <min><unit>'`; with both, the target shows `max`. `total` is the resolved number, else `null`.

`unit` is the display suffix. A `%` goal holds a ratio: the engine multiplies it by 100, so `max: 1` gives `actual: 100` and `target: '≤ 100%'`. The engine writes `1 reply` for a `replies` unit. A goal without `unit` prints the plain number.

`check(design, result)` runs after the traffic model and before the goals. It returns some or all of `{ metrics, messages, pass }`: `metrics` adds keys that goals read as `metrics.<key>`, `messages` adds lines to `result.messages`, and `pass: false` fails the run. `check` must be pure and must use only its arguments and constant data that the same problem file defines. A design may lack the component that `check` reads, so guard for it: `second-read` returns `{}` when no cache or database is placed, and its goals then fail. The same replay gives the cache miss ratio, the `reads` goal, and the panel marks, so they cannot disagree. `request-journey` returns `pass: false` and one message when a link goes from a `user` to a `database`.

## Builder

The tray holds one button per `components.allowed` type; a placed type's button is disabled. Choose a type, then click or tap the board, or press Enter on it, to place the block.

A settings row appears for each entry except a fixed `value`. A number row shows its `min to max` range and takes the component `step`. A setting change resets the run and evaluates again.

Drag from an output connector to a block, or activate an output and then a destination block or input connector. Input and output connectors are distinct. A self-link and a duplicate `from → to` link are refused with a message. `#undo` removes the last link; select a link and use `#remove-connection` to delete it. A non-start block can be removed with its remove button, which also removes its incident links. Extra links are allowed unless the problem forbids them; every `requiredLinks` entry must exist.

`#deploy` resets the run, evaluates cycles, then checks `validateDesign()` and `validateSettings()`. If either returns a message, the check card shows it, `#error-heading` reads "Design needs changes", and `#step-count` reads `NEEDS CHANGES`. Otherwise `reevaluateDesign()` runs `evaluate`:

- Pass: `steps` play in order, 1.8 s each (`#step-count` reads `STEP n / N`). Then `#result` shows the `DEPLOYED` tag, `resultText.pass`, and the continue link; `#step-count` reads `COMPLETE`; `#deploy-label` reads "Deploy again".
- Fail: no steps play. `#status` holds `resultText.fail` first, then each failed goal `message`, then `result.messages`, joined by spaces; `#step-count` reads `NEEDS CHANGES`. A cycle takes this path with the one engine message.

`reevaluateDesign()` sets `window.lastDesignResult` to the result or `null`, dispatches `design-evaluated` with `{ detail: result }`, and returns the result. It runs on load, on a placement, on a link change, on undo, on reset, on a setting change, and on deploy. The detail is `null` when the design is incomplete or settings are invalid, except that a cycle is reported as an invalid result even when the design is incomplete.

`designMissingParts()` is a global function. It returns `{ blocks, links }`: the labels of the `allowed` types that are not placed, and the `from → to` label pairs of the missing required links. `#reset` removes every block and link, restores every setting to its start value, places the start types again, and evaluates again.

## Load engine

`evaluate(design, problem)` reads `design.components`, `design.links`, and the problem `traffic`, `requiredLinks`, `goals`, and `check`. The board keys one instance per type, so its `id` equals `type`; the engine accepts any `id`.

```js
{ components: [{ id: 'server', type: 'server', settings: {} },
               { id: 'queue', type: 'queue', settings: {} },
               { id: 'worker', type: 'worker', settings: { instances: 2 } }],
  links: [{ from: 'server', to: 'queue' }, { from: 'queue', to: 'worker' }] }
```

1. Order the components so that each link's `from` comes before its `to`. A link cycle stops the run with one message and `system.status: 'invalid'`; `components` and `goals` are empty, `system.rpsIn` is the peak rps, and the other system numbers are 0.
2. Sources are the components with no incoming link that are the `from` of a required link. Each source receives the peak rps divided by the number of sources (0 when there is no source); `system.rpsIn` is the peak rps. Every other component with no incoming link receives 0.
3. `incomingRps` is the sum of the rates on the links into the component.
4. Without `buffers`: `utilization = incomingRps / capacity` and `servedRps = min(incomingRps, capacity)`. The excess is dropped and `queue` is 0.
5. With `buffers`: the component accepts all `incomingRps`, and `servedRps = min(incomingRps, downstreamCapacity)`, where `downstreamCapacity` is the sum of the `capacity` of its distinct downstream components. `queue = max(0, incomingRps - downstreamCapacity) * burstSeconds`, with `burstSeconds = burst ? burst.seconds : 1`. Its `utilization` is 0.
6. Each outgoing link receives `servedRps * forwardRatio`, divided evenly over the outgoing links.
7. `latencyMs = baseLatencyMs * (1 + utilization)`.
8. Status. A buffering component with `backlogRatio` above 0 takes its status from that ratio: `healthy` at 1 or below, `strained` above 1, whatever its `servedRps`. Otherwise: `idle` when `servedRps` is 0, `overloaded` above 1 `utilization`, `strained` from 0.7 up to 1, and `healthy` below 0.7. `backlogRatio` is 0 when `drainSeconds` is 0; it is `drainSeconds / deadlineSeconds` when the deadline is finite; with an `Infinity` deadline it is 0 for a finite drain and `Infinity` for an infinite drain. `system.status` is the highest status over linked components; the order is `idle < healthy < strained < overloaded`.
9. System fields. `system.rpsIn` is the peak rps. `system.rpsServed` is `peakRps` minus the drops at linked non-buffering components (`max(0, incomingRps - servedRps)` each), clamped at 0; a buffering component never drops, so a queue that still holds work does not lower it. `system.rpsCompleted` is the sum over linked components of `answeredRps`, plus `servedRps` at each linked component with no outgoing link. `system.latencyMs` is the largest `latencyMs` sum along a link path that ends at a linked component with no outgoing link; it is 0 when there is no such component. `system.worstUtilization` is the largest `utilization` over linked components. `system.drainSeconds` is the largest `drainSeconds` over buffering components, else 0.
10. A placed component that no link touches gets no link traffic and shows `idle` when it is not a source. The system fields use linked components only, except `system.rpsIn` (the peak rps) and `system.drainSeconds` (the largest value over every placed buffering component).

Every component result holds `id`, `type`, `settings`, `flags` (the `flags` object its `load` returned), `limitRps` (the capacity shown beside `servedRps`: the component capacity, or the downstream capacity for a buffering component), `buffers`, `answeredRps` (`servedRps * (1 - forwardRatio)`), `utilization`, `servedRps`, `queue`, `drainSeconds`, `backlogRatio`, `latencyMs`, and `status`. `drainSeconds` is 0 for no queue and `Infinity` when `queue` is above 0 and `downstreamCapacity` is 0.

For the `morning-rush` problem and the design above, the result is:

```js
{
  components: [
    { id: 'server', type: 'server', settings: {}, flags: {}, limitRps: 300, buffers: false, answeredRps: 0, utilization: 0.04, servedRps: 12, queue: 0, drainSeconds: 0, backlogRatio: 0, latencyMs: 41.6, status: 'healthy' },
    { id: 'queue', type: 'queue', settings: {}, flags: {}, limitRps: 1, buffers: true, answeredRps: 0, utilization: 0, servedRps: 1, queue: 11, drainSeconds: 11, backlogRatio: 0.9167, latencyMs: 5, status: 'healthy' },
    { id: 'worker', type: 'worker', settings: { instances: 2 }, flags: {}, limitRps: 1, buffers: false, answeredRps: 0, utilization: 1, servedRps: 1, queue: 0, drainSeconds: 0, backlogRatio: 0, latencyMs: 100, status: 'strained' }
  ],
  system: { rpsIn: 12, rpsServed: 12, rpsCompleted: 1, latencyMs: 146.6, worstUtilization: 1, drainSeconds: 11, status: 'strained' },
  metrics: {},
  goals: [{ id: 'drain', label: 'Drain before the deadline', pass: true, actual: 11, target: '≤ 12 s', message: '', unit: 's', total: null }],
  pass: true,
  messages: []
}
```

The result also feeds the status panel, so keep every field present.

## Status panel

`public/panel.js` builds `#status-panel` and reads one event:

| Event | `event.detail` |
| --- | --- |
| `design-evaluated` | The `evaluate()` result, or `null` when a block or a required link is missing. |

A `null` detail means `evaluate()` did not run: the panel shows the `Incomplete` badge, the title "The design is not complete.", and the list from `designMissingParts()`.

The header holds two badges: `Goals: Met` or `Goals: Not met`, and `Load:` with the system status (`Idle`, `Healthy`, `Strained`, `Overloaded`, or `Invalid`). The goals badge is hidden when the result holds no goal, and the Load badge then drops its `Load: ` prefix. The goals badge carries the `Preview · ` prefix while the builder deployment state is preview. Deployment-state changes re-render the panel independently of step-count text. The badge region is `aria-live="polite"` and `aria-atomic="true"`. A cycle shows one `Invalid` badge, the engine messages, and no section for the empty components or goals.

The goals are the first block of the scrollable body. A goal row holds `✓ Pass` or `✗ Fail` and the label, then the value right-aligned and unwrapped. Without a `total`, the panel appends the unit to the actual once and removes that suffix from the target: `102 ms · target ≤ 400`. A goal with a `total` shows `<actual> of <total>` and keeps the target unit: `2 of 4 · target ≤ 2`. The panel drops a `replies` unit when the label already holds the plural (`Stale replies`). The panel reads labels from `componentDefinitions` and goals from the result, so a new component or goal needs no `panel.js` change.

The system rows are `Arrival` (`rpsIn`), `Service` (`rpsCompleted`), `Queued` (the sum of every `queue`, shown above 0), and `Service latency` (`latencyMs`). A `drainSeconds` above 0 adds ` + up to <drainSeconds> s in queue` to the latency row. A component row holds a swatch in the component colour, the label, the status word, a load bar with its percent, and `served / limit req/s`. A buffering row names the bar `Backlog vs deadline`; a row with `queue` above 0 adds `<count> queued`, and a row with `answeredRps` above 0 adds `<rate> req/s answered here`. A component whose `flags.sampleOutcomes` is an array lists its sample read marks after the load line.

A rate shows one decimal at 1 and above, two below 1, and `no limit` for `Infinity`. A queue count shows one decimal. A row word follows its own scale: a non-buffering row reads `Healthy` below 70% load, `Strained` from 70% to 100%, and `Overloaded` above 100%; a buffering row reads `On time` up to 100% backlog and `Late` above it; both read `Idle` when the component is idle. The fixed legend in `panel.js` defines `req/s`, `load %`, `backlog %`, both band sets, and `Backlog vs deadline`, at 11 pixels.

The panel is 300 pixels wide at desktop, with 12-pixel body text and 13-pixel row labels. It is collapsible and starts collapsed at 550 pixels of width or less. Its maximum height is the space between the palette and the panel bottom, so the two panels do not overlap. In collapsed mode the badge region keeps both badges and adds the first failed goal label, which wraps instead of ending in an ellipsis.

## Port plan

| Level | Board | Traffic and settings | Goals | Passing numbers |
| --- | --- | --- | --- | --- |
| 1 `request-journey` | allowed `user`, `server`, `database`; required `user→server`, `server→database` | `{ rps: 5 }`; no settings | `system.latencyMs` ≤ 400 ms; `system.worstUtilization` ≤ 1 shown as `≤ 100%`; a direct `user→database` link fails the run | 5 rps: server 5/300 = 1.7%, database 5/300 = 1.7%, latency 101.7 ms, arrival 5.0 req/s, service 5.0 req/s |
| 2 `second-read` | allowed `server`, `cache`, `database`; start `server`; required `server→cache`, `cache→database` | `{ rps: 4, sampleReads: { timesSeconds: [0, 2, 4, 12], changeAtSeconds: 8 } }`; `cache.ttlSeconds` options `[0, 2, 5, 10, 30, 60]`, start 0 | `metrics.databaseReads` ≤ 2 of `metrics.sampleReads`; `metrics.staleReplies` ≤ 0 | TTL 5 or 10: 2 misses of 4, 0 stale; cache 4/100, database 2/300, server 4/300, arrival 4.0 req/s, service 4.0 req/s, sample marks `miss hit hit miss` |
| 3 `morning-rush` | allowed `server`, `queue`, `worker`; start `server`; required `server→queue`, `queue→worker` | `{ rps: 1, burst: { rps: 12, seconds: 1 }, deadlineSeconds: 12 }`; `worker.instances` 1–2, start 1 | `system.drainSeconds` ≤ 12 s | 2 workers: downstream 1 req/s; queue holds (12 − 1) × 1 = 11 jobs, drains 11/1 = 11 s; server 12/300 = 0.04; worker 1/1 = 1.0 strained, not overloaded; arrival 12.0 req/s, service 1.0 req/s, 11.0 queued |

Level 2 uses one replay for both numbers. TTL 0 or 2 misses every read, so the database serves 4 req/s and `reads` fails at 4 of 4. TTL 5 or 10 misses 2 of 4, so the database serves 2 req/s with no stale reply and the run passes. TTL 30 or 60 misses 1 of 4 (1 req/s) and returns 1 stale reply, so `stale` fails. A failing design at TTL 0 keeps a healthy load and a failed goal.

Level 3: 1 worker drains 11.5/0.5 = 23 s and fails. 2 workers drain 11 s and pass. At 2 workers the queue word reads `On time`; the worker is `strained`, not `overloaded`. Without the queue the required links are missing and the run stops.

## Worked example

Add the load balancer above and one problem that uses it.

Step 1. Add the `loadBalancer` entry to `componentDefinitions`. The generic palette, settings, block colour, and engine code then handle the block. `builder.js` does not change.

Step 2. Add `public/problems/sale-peak.js`:

```js
registerProblem({
  id: 'sale-peak', title: 'The sale peak', icon: 'loadBalancer',
  tags: ['Capacity', 'Traffic'], summary: 'Keep one balancer under the strain of a sale.',
  section: 'Capacity and performance', order: 4,
  lesson: { brief: 'A sale sends 240 requests per second to one server.', task: 'Place the balancer in front of the server and raise its targets until its load is under 0.7.' },
  components: { allowed: ['user', 'loadBalancer', 'server', 'database'] },
  settings: [{ type: 'loadBalancer', id: 'targets', min: 1, max: 6 }],
  requiredLinks: [{ from: 'user', to: 'loadBalancer' }, { from: 'loadBalancer', to: 'server' }, { from: 'server', to: 'database' }],
  traffic: { rps: 240 },
  goals: [{ id: 'balancer', label: 'Balancer load', metric: 'component.loadBalancer.utilization', max: 0.7, unit: '%' }],
  steps: [{ active: 'loadBalancer', from: 'user', to: 'loadBalancer', text: 'The balancer receives the sale traffic.' }, { active: 'loadBalancer', from: 'loadBalancer', to: 'server', text: 'It sends the traffic on with the capacity of its targets.' }],
  resultText: { pass: 'The extra targets hold the balancer under 0.7.', fail: 'The balancer is strained. Raise its targets.' }
});
```

One target gives 240/300 = 0.8 and the goal fails. Two targets give 240/600 = 0.4 and pass; more targets also pass. The balancer raises its own capacity only: the server and the database stay at 240/300 = 0.8, and the system status stays `Strained`.

Step 3. Add `<script src="./problems/sale-peak.js" defer></script>` to both pages before `./catalog.js`, and add `public/levels/4/index.html` with a redirect to `problem.html?id=sale-peak`.

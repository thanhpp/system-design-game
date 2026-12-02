# Authoring a problem

This guide fixes the field names of the level framework. Later code must match it.
The builder reads every lesson rule from these files. Do not add a lesson rule to `builder.js`.

## Layers

| File | Holds |
| --- | --- |
| `public/components.js` | `componentDefinitions` and `createComponent`: label, icon, colour, settings, load. |
| `public/problems/registry.js` | `registerProblem(problem)` and `registeredProblems`, the list it fills. |
| `public/problems/<id>.js` | One lesson: board, traffic, goals, walkthrough. One `registerProblem` call. |
| `public/catalog.js` | Builds `sections` and `problems` from `registeredProblems`. |
| `public/library.js` | Renders the field guide from `problems` and `sections`; `problems[0]` is the cover link. |
| `public/engine.js` | `evaluate(design, problem)` returns the result shape. |
| `public/builder.js` | Uses the files above. It holds no lesson data. |

## Script order

`experiments.js` is deleted and removed from both pages. The exact script lists:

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

Deferred scripts run in document order, so `registerProblem` must exist before a problem file runs and `catalog.js` must run after the last problem file.
`panel.js` must run before `builder.js`, because `builder.js` publishes the first `design-evaluated` event while it starts and `panel.js` must subscribe before that event.
`catalog.js` builds `sections` and `problems` from `registeredProblems` and keeps those global names, plus `problemUrl` and `problemNavigation`. A section starts at its first problem in load order; problems inside a section sort by `order`. `problems` is `sections.flatMap(section => section.problems)`.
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

The map key is the setting id, and a problem uses the same id.
A setting holds `label`, `kind` (`number` or `select`), `min`/`max`/`step` (number only), `options` (select only), `default`, and `unit` (a short display suffix such as `'s'`; use `''` for none).
`load(settings, traffic)` is pure: no clock, no random, no DOM. `traffic` is the problem `traffic` object, so a component can read a traffic detail; the cache reads `sampleReads`. It returns `capacity` (requests per second; `Infinity` is allowed), `baseLatencyMs` (milliseconds when idle), `flags` (named values for the engine or `check`; use `{}` for none), `buffers` (`true` when the component holds work; default `false`), and `forwardRatio` (0 to 1; default 1; the share of `servedRps` that moves downstream).

`cacheReadReplay(ttlSeconds, traffic)` in `components.js` is the shared cache model. It replays `traffic.sampleReads.timesSeconds` against the lifetime and returns `{ reads, misses, staleReplies, missRatio }`. The cache `forwardRatio` is that `missRatio`, and a problem `check` reads the same replay, so the panel database rate and a reads goal cannot disagree. Without `sampleReads` the miss ratio is 1.
`createComponent` sets `block.style.setProperty('--block-color', definition.color)`. A shared `.block` rule paints the block with `var(--block-color)`. No `.block-<type>` colour rule is needed.

## Component numbers

| Type | `capacity` | `baseLatencyMs` | `load` extras | Settings |
| --- | --- | --- | --- | --- |
| `user` | `Infinity` | 0 | — | none |
| `server` | 300 | 40 | — | none |
| `database` | 300 | 60 | — | none |
| `cache` | 100 | 10 | `forwardRatio: cacheReadReplay(settings.ttlSeconds, traffic).missRatio` (miss ratio) | `ttlSeconds`: select `[0, 2, 5, 10, 30, 60]`, default 0, unit `'s'` |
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
  lesson: { brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds.', task: 'Place a Server, Cache, and Database. Choose a cache lifetime. Return no stale profile with at most two database reads per second.' },
  components: { allowed: ['server', 'cache', 'database'], start: ['server'] },
  settings: [{ type: 'cache', id: 'ttlSeconds', options: [0, 2, 5, 10, 30, 60] }],
  requiredLinks: [{ from: 'server', to: 'cache' }, { from: 'cache', to: 'database' }],
  traffic: secondReadTraffic,
  goals: [{ id: 'reads', label: 'Database reads', metric: 'metrics.databaseRps', max: 2, unit: 'req/s' }, { id: 'stale', label: 'Stale replies', metric: 'metrics.staleReplies', max: 0, unit: 'replies' }],
  steps: [{ active: 'server', from: 'server', to: 'cache', text: 'The server checks the cache.' }],
  resultText: { pass: 'Two readers reused the copy.', fail: 'The design missed a goal. Read the goal list.' },
  check(design, result) {
    const cache = design.components.find(component => component.type === 'cache');
    const database = result.components.find(component => component.type === 'database');
    if (!cache || !database) return {};
    const replay = cacheReadReplay(cache.settings.ttlSeconds, secondReadTraffic);
    return { metrics: { databaseRps: database.servedRps, staleReplies: replay.staleReplies } };
  }
});
```

| Field | Rule |
| --- | --- |
| `id` | Lowercase words with hyphens. It is the URL value `problem.html?id=<id>`. |
| `title`, `icon`, `tags`, `summary` | The catalog card. `icon` is a component type. |
| `section`, `order` | A section starts at its first problem in load order. Inside a section, `order` sorts the problems. |
| `lesson.brief`, `lesson.task` | The mission text. |
| `components.allowed` | The palette. A design may hold any subset. |
| `components.start` | Types placed on the board at load. Optional. |
| `settings[]` | Exposes one component setting. A setting that is absent uses the component `default` and is not editable. |
| `requiredLinks[]` | Every entry must be present before the run. Extra links are allowed. |
| `traffic` | `rps` (required), `burst` `{ rps, seconds }` (optional), `mix` `{ read, write }` (optional, `check` only), `sampleReads` `{ timesSeconds, changeAtSeconds }` (optional, the cache miss ratio and `check`), `deadlineSeconds` (optional, queue status only; default `Infinity`). The peak rps is `burst.rps` when `burst` exists, else `rps`. |
| `goals[]` | `{ id, label, metric, max, min, unit }`. At least one of `max` and `min` is required. |
| `steps[]` | The deploy animation. Each step highlights `active` and the link `from` to `to`. |
| `resultText.pass`, `resultText.fail` | The result card text. |

Three forms of a `settings` entry: `{ type, id, options }` narrows a select, `{ type, id, min, max }` narrows a number, and `{ type, id, value }` fixes a value. The start value is the entry `default` when present, else the component `default` when it is inside the narrowed range, else the first `options` value or `min`. A narrowed entry keeps the component `kind`, `step`, and `unit`.

A goal reads a path into the result: `system.<field>`, `component.<id>.<field>`, or `metrics.<key>` from `check`. `component.<id>.<field>` finds the component by `id` in `result.components`. A path that resolves to `undefined` fails that goal, and its `message` names the path. Goals compare unrounded values; rounding happens only at display. Each result goal holds `{ id, label, pass, actual, target, message, unit }`; `target` is `'≤ <max><unit>'` when `max` exists, else `'≥ <min><unit>'`.

`unit` is the display suffix: `ms`, `s`, `%`, `req/s`, `replies`. A `%` goal holds a ratio: the engine shows it as a percent, so `max: 1` prints `≤ 100%` and gives `actual: 100`, and the panel rows show utilization as a percent too. A goal without `unit` prints the plain number.

`check(design, result)` runs after the traffic model and before the goals. It returns some or all of `{ metrics, messages, pass }`: `metrics` adds keys that goals read as `metrics.<key>`, `messages` adds lines to `result.messages`, and `pass: false` fails the run. `check` must be pure and must use only its arguments and constant data that the same problem file defines. A design may lack the component that `check` reads, so guard for it: `second-read` returns `{}` when no cache or database is placed, and its goals then fail. The second-read staleness replay and its reads rate come from `cacheReadReplay` and the database component, so the goals grade the engine numbers.

On deploy, the builder plays `steps[]` only after a passing evaluation, then shows `resultText.pass`. On a failure it shows `resultText.fail`, every failed goal `message`, and the `check` messages; it plays no steps.

## Load engine

`evaluate(design, problem)` takes this design and returns the result shape:

```js
{ components: [{ id: 'server', type: 'server', settings: {} }],
  links: [{ from: 'server', to: 'cache' }],
  traffic: { rps: 4 } }
```

The board keys one instance per type, so `id` equals `type`. The engine accepts any `id`.

1. Order the components along links from the sources. A link cycle stops the run with one message and `system.status: 'invalid'`; `components` and `goals` are empty and the other system numbers are 0.
2. Sources are the components with no incoming link that are the `from` of a required link. Each source receives `peakRps / sourceCount`; `system.rpsIn` is `peakRps`. Every other component with no incoming link receives 0.
3. `incomingRps` is the sum of the rates on the links into the component.
4. Without `buffers`: `utilization = incomingRps / capacity` and `servedRps = min(incomingRps, capacity)`. The excess is dropped and `queue` is 0.
5. With `buffers`: the component accepts all `incomingRps`, and `servedRps = min(incomingRps, downstreamCapacity)`, where `downstreamCapacity` is the sum of the `capacity` of its direct downstream components. `queue = max(0, incomingRps - downstreamCapacity) * burstSeconds`, with `burstSeconds = burst ? burst.seconds : 1`. Its `utilization` is 0.
6. Each outgoing link receives `servedRps * forwardRatio / linkCount`.
7. `latencyMs = baseLatencyMs * (1 + utilization)`.
8. Status is `idle` when `servedRps` is 0. A buffering component with `queue` above 0 takes its status from the backlog: `healthy` when `queue / downstreamCapacity <= traffic.deadlineSeconds`, else `strained`, whatever its `servedRps`. Any other component is `healthy` below 0.7 `utilization`, `strained` from 0.7 to 1, and `overloaded` above 1. The order is `idle < healthy < strained < overloaded`. A cycle gives `system.status: 'invalid'`.
9. `system.rpsServed` is `system.rpsIn` minus the requests dropped at linked non-buffering components (`incomingRps - servedRps` for each). It counts the requests that reach the source, so a queue that still holds work does not reduce it. `system.latencyMs` is the largest sum of `latencyMs` on a source-to-sink path. `system.worstUtilization` is the largest component `utilization`. `system.status` is the highest component status over linked components. `system.drainSeconds` is the largest component `drainSeconds` over buffering components; it is 0 when there is no buffering component or the largest `queue` is 0, and `Infinity` when `queue` is above 0 and `downstreamCapacity` is 0.

Every component result also holds `limitRps` (the capacity shown beside `servedRps`: the component capacity, or the downstream capacity for a buffering component), `buffers`, `answeredRps` (the share of `servedRps` answered at the component, `servedRps * (1 - forwardRatio)`), `drainSeconds`, and `backlogRatio` (`drainSeconds / traffic.deadlineSeconds`, 0 when there is no queue).
10. Placed components with no links are left out of the system sums and show `idle`.

```js
{
  components: [
    { id: 'server', type: 'server', settings: {}, limitRps: 300, buffers: false, answeredRps: 0, utilization: 0.04, servedRps: 12, queue: 0, drainSeconds: 0, backlogRatio: 0, latencyMs: 41.6, status: 'healthy' },
    { id: 'queue', type: 'queue', settings: {}, limitRps: 1, buffers: true, answeredRps: 0, utilization: 0, servedRps: 1, queue: 11, drainSeconds: 11, backlogRatio: 0.9167, latencyMs: 5, status: 'healthy' },
    { id: 'worker', type: 'worker', settings: { instances: 2 }, limitRps: 1, buffers: false, answeredRps: 0, utilization: 1, servedRps: 1, queue: 0, drainSeconds: 0, backlogRatio: 0, latencyMs: 100, status: 'strained' }
  ],
  system: { rpsIn: 12, rpsServed: 12, latencyMs: 146.6, worstUtilization: 1, drainSeconds: 11, status: 'strained' },
  metrics: {},
  goals: [{ id: 'drain', label: 'Drain before the deadline', pass: true, actual: 11, target: '≤ 12 s', message: '', unit: 's' }],
  pass: true,
  messages: []
}
```

The result shape also feeds the bottom-right status panel, so keep every field present.

## Status panel

`public/panel.js` fills `#status-panel` in `problem.html`. It reads one event:

| Event | `event.detail` |
| --- | --- |
| `design-evaluated` | The `evaluate()` result: `{ components, system, metrics, goals, pass, messages }`. |

The event fires on load, on a placement, on a link change, on undo, on reset, and on a setting change. A `null` payload means that a block or a required link is missing, and `evaluate()` did not run. The panel then shows `Incomplete` and lists the missing items.

`designMissingParts()` in `builder.js` is the global function behind that list. It returns `{ blocks: string[], links: string[] }`, with the component labels and the `from → to` label pairs.

The panel reads the component labels from `componentDefinitions` and the goals from the result. A new component, a new problem, or a new goal therefore needs no change to `panel.js`.

The panel shows two badges: `Goals: Met` or `Goals: Not met`, and `Load:` with the system status (`Idle`, `Healthy`, `Strained`, `Overloaded`, or `Invalid`). The badge region is the polite live region; a badge keeps its text and its colour. A cycle shows one `Invalid` badge, the engine messages, and no empty sections. The goals sit at the top of the scrollable panel body, so they stay visible when the panel is short; the system numbers, the component rows, and the one-line legend follow. A row shows `served / limit req/s`, a queue row shows its backlog as `drain time / deadline` on the bar, and the system shows `Requests`, `Latency`, and `Drain time` as separate rows. Values below 1 show two decimals, queue counts one decimal, and a utilization goal and its row show a percent.

The panel is collapsible and starts collapsed under 550 pixels of width. Its maximum height follows the space below the palette, so the two panels do not overlap. In collapsed mode the header keeps both badges and adds the first failed goal label.

## Port plan

| Level | Board | Traffic and settings | Goals | Passing numbers |
| --- | --- | --- | --- | --- |
| 1 `request-journey` | allowed `user`, `server`, `database`; required `user→server`, `server→database` | `{ rps: 5 }`; no settings | `system.latencyMs` ≤ 400 ms; `system.worstUtilization` ≤ 1 shown as `≤ 100%` | 5 rps: server 5/300 = 1.7%, database 5/300 = 1.7%, latency ≈ 102 ms, requests 5 → 5 req/s |
| 2 `second-read` | allowed `server`, `cache`, `database`; start `server`; required `server→cache`, `cache→database` | `{ rps: 4, sampleReads: { timesSeconds: [0, 2, 4, 12], changeAtSeconds: 8 } }`; `cache.ttlSeconds` options `[0, 2, 5, 10, 30, 60]`, start 0 | `metrics.databaseRps` ≤ 2 req/s; `metrics.staleReplies` ≤ 0 | TTL 5 or 10: 2 database reads per second, 0 stale. TTL 5: the cache answers 2 rps and forwards 4 × 0.5 = 2 rps; database 2/300, cache 4/100, server 4/300, requests 4 → 4 req/s |
| 3 `morning-rush` | allowed `server`, `queue`, `worker`; start `server`; required `server→queue`, `queue→worker` | `{ rps: 1, burst: { rps: 12, seconds: 1 }, deadlineSeconds: 12 }`; `worker.instances` min 1, max 2, start 1 | `system.drainSeconds` ≤ 12 s | 2 workers: downstream 1 rps; queue holds (12 − 1) × 1 = 11, drains 11/1 = 11 s ≤ 12; server 12/300 = 0.04; worker 1/1 = 1.0 strained, not overloaded; requests 12 → 12 req/s |

Level 1 keeps its walkthrough `steps` and its `resultText.pass`.
Level 2 uses one replay for both numbers: `cacheReadReplay` gives the cache miss ratio and `check` reads the same replay. TTL 0 or 2 misses every read, so the database serves 4 req/s and `reads` fails. TTL 5 or 10 misses 2 of 4, so the database serves 2 req/s with no stale reply and the run passes. TTL 30 or 60 misses 1 of 4 (1 req/s) and returns 1 stale reply, so `stale` fails. A failing design at TTL 0 keeps a healthy load and a failed goal.
Level 3 moves the worker budget from a rule to the setting limit (`max: 2`). The required queue is the only buffer, so the workers show `healthy` or `strained`, never `overloaded`. Without the queue the required links are missing and the run stops; if the queue were optional, 12 rps would hit a 0.5 rps worker as a 24× overload.

## Worked example

Add the load balancer above and one problem that uses it.

Step 1. Add the `loadBalancer` entry to `componentDefinitions`. The palette, the settings panel, the block colour, and the engine then handle the block. `builder.js` does not change.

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
  resultText: { pass: 'Two targets hold the balancer under 0.7.', fail: 'The balancer is strained. Raise its targets.' }
});
```

One target gives 240/300 = 0.8 and fails. Two targets give 240/600 = 0.4 and pass. The server and the database stay at 240/300 = 0.8 (strained, not overloaded). This model is a simplification: the balancer stands in for the backend pool it frontends.

Step 3. Add `<script src="./problems/sale-peak.js" defer></script>` to both pages before `./catalog.js`, and add `public/levels/4/index.html` with a redirect to `problem.html?id=sale-peak`.

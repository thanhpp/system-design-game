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
`load(settings)` is pure: no clock, no random, no DOM. It returns `capacity` (requests per second; `Infinity` is allowed), `baseLatencyMs` (milliseconds when idle), `flags` (named values for the engine or `check`; use `{}` for none), `buffers` (`true` when the component holds work; default `false`), and `forwardRatio` (0 to 1; default 1; the share of `servedRps` that moves downstream).
`createComponent` sets `block.style.setProperty('--block-color', definition.color)`. A shared `.block` rule paints the block with `var(--block-color)`. No `.block-<type>` colour rule is needed.

## Component numbers

| Type | `capacity` | `baseLatencyMs` | `load` extras | Settings |
| --- | --- | --- | --- | --- |
| `user` | `Infinity` | 0 | — | none |
| `server` | 300 | 40 | — | none |
| `database` | 300 | 60 | — | none |
| `cache` | 100 | 10 | `forwardRatio: 1 / (1 + settings.ttlSeconds)` (miss ratio) | `ttlSeconds`: select `[0, 2, 5, 10, 30, 60]`, default 0, unit `'s'` |
| `queue` | `Infinity` | 5 | `buffers: true` | none |
| `worker` | `0.5 * settings.instances` | 50 | — | `instances`: number 1–6, step 1, default 1, unit `'workers'` |
| `loadBalancer` | `300 * settings.targets` | 2 | — | `targets`: number 1–6, step 1, default 1, unit `'servers'` |

## Problem file

One file per problem: `public/problems/<id>.js`.

```js
registerProblem({
  id: 'second-read', title: 'The second read', icon: 'cache',
  tags: ['Caching', 'Storage'], summary: 'Reuse a profile without keeping an old copy.',
  section: 'Capacity and performance', order: 2,
  lesson: { brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds.', task: 'Place a Server, Cache, and Database. Choose a cache lifetime. Return no stale profile with at most two database reads.' },
  components: { allowed: ['server', 'cache', 'database'], start: ['server'] },
  settings: [{ type: 'cache', id: 'ttlSeconds', options: [0, 2, 5, 10, 30, 60] }],
  requiredLinks: [{ from: 'server', to: 'cache' }, { from: 'cache', to: 'database' }],
  traffic: { rps: 4 },
  goals: [{ id: 'reads', label: 'Database reads', metric: 'metrics.databaseReads', max: 2 }, { id: 'stale', label: 'Stale replies', metric: 'metrics.staleReplies', max: 0 }],
  steps: [{ active: 'server', from: 'server', to: 'cache', text: 'The server checks the cache.' }],
  resultText: { pass: 'Two readers reused the copy.', fail: 'The design missed a goal. Read the goal list.' },
  check(design, result) {
    const cache = design.components.find(component => component.type === 'cache');
    if (!cache) return {};
    const ttl = cache.settings.ttlSeconds;
    let fetched = -Infinity, databaseReads = 0, staleReplies = 0;
    for (const time of [0, 2, 4, 12]) {
      if (time >= fetched + ttl) { fetched = time; databaseReads += 1; }
      if (time >= 8 && fetched < 8) staleReplies += 1;
    }
    return { metrics: { databaseReads, staleReplies } };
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
| `traffic` | `rps` (required), `burst` `{ rps, seconds }` (optional), `mix` `{ read, write }` (optional, `check` only), `deadlineSeconds` (optional, queue status only; default `Infinity`). The peak rps is `burst.rps` when `burst` exists, else `rps`. |
| `goals[]` | `{ id, label, metric, max, min }`. At least one of `max` and `min` is required. |
| `steps[]` | The deploy animation. Each step highlights `active` and the link `from` to `to`. |
| `resultText.pass`, `resultText.fail` | The result card text. |

Three forms of a `settings` entry: `{ type, id, options }` narrows a select, `{ type, id, min, max }` narrows a number, and `{ type, id, value }` fixes a value. The start value is the entry `default` when present, else the component `default` when it is inside the narrowed range, else the first `options` value or `min`. A narrowed entry keeps the component `kind`, `step`, and `unit`.

A goal reads a path into the result: `system.<field>`, `component.<id>.<field>`, or `metrics.<key>` from `check`. `component.<id>.<field>` finds the component by `id` in `result.components`. A path that resolves to `undefined` fails that goal, and its `message` names the path. Goals compare unrounded values; rounding happens only at display. Each result goal holds `{ id, label, pass, actual, target, message }`; `target` is `'≤ <max>'` when `max` exists, else `'≥ <min>'`.

`check(design, result)` runs after the traffic model and before the goals. It returns some or all of `{ metrics, messages, pass }`: `metrics` adds keys that goals read as `metrics.<key>`, `messages` adds lines to `result.messages`, and `pass: false` fails the run. `check` must be pure and must use only its arguments. A design may lack the component that `check` reads, so guard for it: `second-read` returns `{}` when no cache is placed, and its goals then fail. The second-read staleness replay lives here.

On deploy, the builder plays `steps[]` only after a passing evaluation, then shows `resultText.pass`. On a failure it shows `resultText.fail`, every failed goal `message`, and the `check` messages; it plays no steps.

## Load engine

`evaluate(design, problem)` takes this design and returns the result shape:

```js
{ components: [{ id: 'server', type: 'server', settings: {} }],
  links: [{ from: 'server', to: 'cache' }],
  traffic: { rps: 4 } }
```

The board keys one instance per type, so `id` equals `type`. The engine accepts any `id`.

1. Order the components along links from the sources. A link cycle stops the run with one message.
2. Sources are the components with no incoming link that are the `from` of a required link. Each source receives `peakRps / sourceCount`; `system.rpsIn` is `peakRps`. Every other component with no incoming link receives 0.
3. `incomingRps` is the sum of the rates on the links into the component.
4. Without `buffers`: `utilization = incomingRps / capacity` and `servedRps = min(incomingRps, capacity)`. The excess is dropped and `queue` is 0.
5. With `buffers`: the component accepts all `incomingRps`, and `servedRps = min(incomingRps, downstreamCapacity)`, where `downstreamCapacity` is the sum of the `capacity` of its direct downstream components. `queue = max(0, incomingRps - downstreamCapacity) * burstSeconds`, with `burstSeconds = burst ? burst.seconds : 1`. Its `utilization` is 0.
6. Each outgoing link receives `servedRps * forwardRatio / linkCount`.
7. `latencyMs = baseLatencyMs * (1 + utilization)`.
8. Status is `idle` when `servedRps` is 0, except a buffering component with `queue` above 0, whose status comes from the backlog: `healthy` when `queue / downstreamCapacity <= traffic.deadlineSeconds`, else `strained`. Any component with `servedRps` above 0 is `healthy` below 0.7 `utilization`, `strained` from 0.7 to 1, and `overloaded` above 1. The order is `idle < healthy < strained < overloaded`.
9. `system.rpsServed` is the sum of `servedRps` at components with no outgoing link. `system.latencyMs` is the largest sum of `latencyMs` on a source-to-sink path. `system.worstUtilization` is the largest component `utilization`. `system.status` is the highest component status over linked components. `system.drainSeconds` is the largest `queue / downstreamCapacity` over buffering components; it is 0 when there is no buffering component or the largest `queue` is 0, and `Infinity` when `queue` is above 0 and `downstreamCapacity` is 0.
10. Placed components with no links are left out of the system sums and show `idle`.

```js
{
  components: [
    { id: 'server', type: 'server', settings: {}, utilization: 0.04, servedRps: 12, queue: 0, latencyMs: 41.6, status: 'healthy' },
    { id: 'queue', type: 'queue', settings: {}, utilization: 0, servedRps: 1, queue: 11, latencyMs: 5, status: 'healthy' },
    { id: 'worker', type: 'worker', settings: { instances: 2 }, utilization: 1, servedRps: 1, queue: 0, latencyMs: 100, status: 'strained' }
  ],
  system: { rpsIn: 12, rpsServed: 1, latencyMs: 146.6, worstUtilization: 1, drainSeconds: 11, status: 'strained' },
  metrics: {},
  goals: [{ id: 'drain', label: 'Drain before the deadline', pass: true, actual: 11, target: '≤ 12', message: '' }],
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

The panel is collapsible and starts collapsed under 550 pixels of width. Its maximum height follows the space below the palette, so the two panels do not overlap.

## Port plan

| Level | Board | Traffic and settings | Goals | Passing numbers |
| --- | --- | --- | --- | --- |
| 1 `request-journey` | allowed `user`, `server`, `database`; required `user→server`, `server→database` | `{ rps: 5 }`; no settings | `system.latencyMs` ≤ 400; `system.worstUtilization` ≤ 1 | 5 rps: server 5/300 = 0.017, database 5/300 = 0.017, latency ≈ 102 ms |
| 2 `second-read` | allowed `server`, `cache`, `database`; start `server`; required `server→cache`, `cache→database` | `{ rps: 4 }`; `cache.ttlSeconds` options `[0, 2, 5, 10, 30, 60]`, start 0 | `metrics.databaseReads` ≤ 2; `metrics.staleReplies` ≤ 0 | TTL 5 or 10: 2 reads, 0 stale. TTL 5: cache forwards 4 × 1/6 = 0.67 rps; database 0.67/300, cache 4/100, server 4/300 |
| 3 `morning-rush` | allowed `server`, `queue`, `worker`; start `server`; required `server→queue`, `queue→worker` | `{ rps: 1, burst: { rps: 12, seconds: 1 }, deadlineSeconds: 12 }`; `worker.instances` min 1, max 2, start 1 | `system.drainSeconds` ≤ 12 | 2 workers: downstream 1 rps; queue holds (12 − 1) × 1 = 11, drains 11/1 = 11 s ≤ 12; server 12/300 = 0.04; worker 1/1 = 1.0 strained, not overloaded |

Level 1 keeps its walkthrough `steps` and its `resultText.pass`.
Level 2 keeps the read replay in `check`: TTL 0 or 2 gives 4 reads; TTL 5 or 10 gives 2 reads and no stale reply; TTL 30 or 60 gives 1 read and 1 stale reply.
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
  goals: [{ id: 'balancer', label: 'Balancer load', metric: 'component.loadBalancer.utilization', max: 0.7 }],
  steps: [{ active: 'loadBalancer', from: 'user', to: 'loadBalancer', text: 'The balancer receives the sale traffic.' }, { active: 'loadBalancer', from: 'loadBalancer', to: 'server', text: 'It sends the traffic on with the capacity of its targets.' }],
  resultText: { pass: 'Two targets hold the balancer under 0.7.', fail: 'The balancer is strained. Raise its targets.' }
});
```

One target gives 240/300 = 0.8 and fails. Two targets give 240/600 = 0.4 and pass. The server and the database stay at 240/300 = 0.8 (strained, not overloaded). This model is a simplification: the balancer stands in for the backend pool it frontends.

Step 3. Add `<script src="./problems/sale-peak.js" defer></script>` to both pages before `./catalog.js`, and add `public/levels/4/index.html` with a redirect to `problem.html?id=sale-peak`.

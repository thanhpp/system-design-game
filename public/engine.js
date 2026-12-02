const statusOrder = ['idle', 'healthy', 'strained', 'overloaded'];

function loadOf(component, traffic) {
  const load = componentDefinitions[component.type].load(component.settings || {}, traffic);
  return {
    capacity: load.capacity,
    baseLatencyMs: load.baseLatencyMs,
    buffers: load.buffers === true,
    flags: load.flags || {},
    forwardRatio: load.forwardRatio ?? 1,
    forwardLimitRps: load.forwardLimitRps ?? Infinity
  };
}

function orderedGraph(design) {
  const byId = new Map(design.components.map(component => [component.id, component]));
  const links = design.links.filter(link => byId.has(link.from) && byId.has(link.to));
  const incoming = new Map(design.components.map(component => [component.id, []]));
  const outgoing = new Map(design.components.map(component => [component.id, []]));
  for (const link of links) {
    incoming.get(link.to).push(link);
    outgoing.get(link.from).push(link);
  }
  const pending = new Map(design.components.map(component => [component.id, incoming.get(component.id).length]));
  const ready = design.components.filter(component => pending.get(component.id) === 0).map(component => component.id);
  const order = [];
  while (ready.length) {
    const id = ready.shift();
    order.push(id);
    for (const link of outgoing.get(id)) {
      pending.set(link.to, pending.get(link.to) - 1);
      if (pending.get(link.to) === 0) ready.push(link.to);
    }
  }
  return { byId, links, incoming, outgoing, order };
}

function drainSecondsFor(queue, downstreamCapacity) {
  if (queue <= 0) return 0;
  return downstreamCapacity === 0 ? Infinity : queue / downstreamCapacity;
}

function backlogRatioFor(drainSeconds, deadlineSeconds) {
  if (drainSeconds === 0) return 0;
  if (!Number.isFinite(deadlineSeconds)) return Number.isFinite(drainSeconds) ? 0 : Infinity;
  return drainSeconds / deadlineSeconds;
}

function statusFor(buffers, servedRps, utilization, backlogRatio) {
  if (buffers && backlogRatio > 0) return backlogRatio <= 1 ? 'healthy' : 'strained';
  if (servedRps === 0) return 'idle';
  if (utilization > 1) return 'overloaded';
  return utilization >= 0.7 ? 'strained' : 'healthy';
}

function trafficFor(load, incomingRps, downstreamCapacity, burstSeconds, deadlineSeconds) {
  const utilization = load.buffers ? 0 : incomingRps / load.capacity;
  const servedRps = load.buffers ? Math.min(incomingRps, downstreamCapacity) : Math.min(incomingRps, load.capacity);
  const queue = load.buffers ? Math.max(0, incomingRps - downstreamCapacity) * burstSeconds : 0;
  const drainSeconds = drainSecondsFor(queue, downstreamCapacity);
  const backlogRatio = backlogRatioFor(drainSeconds, deadlineSeconds);
  return {
    limitRps: load.buffers ? downstreamCapacity : load.capacity,
    buffers: load.buffers,
    utilization,
    servedRps,
    queue,
    drainSeconds,
    backlogRatio,
    latencyMs: load.baseLatencyMs * (1 + utilization),
    status: statusFor(load.buffers, servedRps, utilization, backlogRatio)
  };
}

function cycleResult(peakRps) {
  return {
    components: [],
    system: { rpsIn: peakRps, rpsServed: 0, rpsCompleted: 0, latencyMs: 0, worstUtilization: 0, drainSeconds: 0, status: 'invalid' },
    metrics: {},
    goals: [],
    pass: false,
    messages: ['Design invalid: the connections form a cycle. Remove one connection in the loop and deploy again.']
  };
}

function readGoalMetric(path, result) {
  const parts = path.split('.');
  if (parts[0] === 'system') return result.system[parts[1]];
  if (parts[0] === 'metrics') return result.metrics[parts[1]];
  if (parts[0] !== 'component') return undefined;
  const component = result.components.find(entry => entry.id === parts[1]);
  return component ? component[parts[2]] : undefined;
}

function goalText(goal, value) {
  if (!Number.isFinite(value)) return 'no limit';
  const scaled = goal.unit === '%' ? value * 100 : value;
  const rounded = Math.round(scaled * 10) / 10;
  if (goal.unit === '%') return `${rounded}%`;
  if (!goal.unit) return String(rounded);
  return `${rounded} ${goal.unit === 'replies' && rounded === 1 ? 'reply' : goal.unit}`;
}

function goalMessage(goal, actual, target) {
  if (actual === undefined) return `${goal.label} needs ${goal.metric}, which the result does not hold.`;
  return `${goal.label}: ${goalText(goal, actual)}; the target is ${target}.`;
}

function evaluateGoal(goal, result) {
  const measured = readGoalMetric(goal.metric, result);
  const total = goal.totalFrom ? readGoalMetric(goal.totalFrom, result) : undefined;
  const limit = goal.max === undefined ? goal.min : goal.max;
  const target = `${goal.max === undefined ? '≥' : '≤'} ${goalText(goal, limit)}`;
  const pass = measured !== undefined && (goal.max === undefined || measured <= goal.max) && (goal.min === undefined || measured >= goal.min);
  const actual = measured === undefined ? undefined : measured * (goal.unit === '%' ? 100 : 1);
  return { id: goal.id, label: goal.label, pass, actual, target, message: pass ? '' : goalMessage(goal, measured, target), unit: goal.unit || '', total: total === undefined ? null : total };
}

function evaluate(design, problem) {
  const traffic = problem.traffic;
  const peakRps = traffic.burst ? traffic.burst.rps : traffic.rps;
  const burstSeconds = traffic.burst ? traffic.burst.seconds : 1;
  const deadlineSeconds = traffic.deadlineSeconds === undefined ? Infinity : traffic.deadlineSeconds;
  const graph = orderedGraph(design);
  if (graph.order.length < design.components.length) return cycleResult(peakRps);
  const loads = new Map(design.components.map(component => [component.id, loadOf(component, traffic)]));
  const downstreamCapacity = new Map(design.components.map(component => {
    const targets = new Set(graph.outgoing.get(component.id).map(link => link.to));
    return [component.id, [...targets].reduce((sum, id) => sum + loads.get(id).capacity, 0)];
  }));
  const sourceIds = design.components
    .filter(component => graph.incoming.get(component.id).length === 0 && problem.requiredLinks.some(link => link.from === component.id))
    .map(component => component.id);
  const sourceRps = sourceIds.length ? peakRps / sourceIds.length : 0;
  const linkRates = new Map();
  const incomingRates = new Map();
  const results = new Map();
  for (const id of graph.order) {
    const component = graph.byId.get(id);
    const load = loads.get(id);
    const incomingRps = graph.incoming.get(id).reduce((sum, link) => sum + linkRates.get(link), sourceIds.includes(id) ? sourceRps : 0);
    const outcome = trafficFor(load, incomingRps, downstreamCapacity.get(id), burstSeconds, deadlineSeconds);
    incomingRates.set(id, incomingRps);
    const forwardedRps = Math.min(outcome.servedRps * load.forwardRatio, load.forwardLimitRps);
    const answeredRps = outcome.servedRps - forwardedRps;
    results.set(id, { id, type: component.type, settings: component.settings || {}, flags: load.flags, answeredRps, ...outcome });
    const outLinks = graph.outgoing.get(id);
    for (const link of outLinks) linkRates.set(link, forwardedRps / outLinks.length);
  }
  const linked = new Set(graph.links.flatMap(link => [link.from, link.to]));
  const linkedResults = [...linked].map(id => results.get(id));
  const pathLatency = new Map();
  for (const id of graph.order) {
    const previous = graph.incoming.get(id).reduce((max, link) => Math.max(max, pathLatency.get(link.from)), 0);
    pathLatency.set(id, previous + results.get(id).latencyMs);
  }
  const droppedRps = [...linked].reduce((sum, id) => {
    if (loads.get(id).buffers) return sum;
    return sum + Math.max(0, incomingRates.get(id) - results.get(id).servedRps);
  }, 0);
  const linkedSinks = design.components.filter(component => graph.outgoing.get(component.id).length === 0 && linked.has(component.id));
  const system = {
    rpsIn: peakRps,
    rpsServed: Math.max(0, peakRps - droppedRps),
    rpsCompleted: 0,
    latencyMs: linkedSinks.length ? Math.max(...linkedSinks.map(component => pathLatency.get(component.id))) : 0,
    worstUtilization: linkedResults.length ? Math.max(...linkedResults.map(entry => entry.utilization)) : 0,
    drainSeconds: 0,
    status: linkedResults.reduce((highest, entry) => statusOrder.indexOf(entry.status) > statusOrder.indexOf(highest) ? entry.status : highest, 'idle')
  };
  system.rpsCompleted = [...linked].reduce((sum, id) => {
    const entry = results.get(id);
    return sum + (graph.outgoing.get(id).length === 0 ? entry.servedRps : entry.answeredRps);
  }, 0);
  for (const component of design.components) {
    const entry = results.get(component.id);
    if (loads.get(component.id).buffers) system.drainSeconds = Math.max(system.drainSeconds, entry.drainSeconds);
  }
  const result = {
    components: design.components.map(component => results.get(component.id)),
    system,
    metrics: {},
    goals: [],
    pass: false,
    messages: []
  };
  const extra = problem.check ? problem.check(design, result) : {};
  result.metrics = extra.metrics || {};
  result.messages = extra.messages || [];
  result.goals = problem.goals.map(goal => evaluateGoal(goal, result));
  result.pass = result.goals.every(goal => goal.pass) && extra.pass !== false;
  return result;
}

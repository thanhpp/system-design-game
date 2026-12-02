// Original artwork shared by individual system component blocks.
function cacheReadReplay(ttlSeconds, traffic) {
  const sample = traffic && traffic.sampleReads;
  const times = sample ? sample.timesSeconds : [];
  const changeAt = sample ? sample.changeAtSeconds : Infinity;
  let fetchedAt = -Infinity;
  let misses = 0;
  let staleReplies = 0;
  const outcomes = [];
  for (const time of times) {
    const miss = time >= fetchedAt + ttlSeconds;
    if (miss) { fetchedAt = time; misses += 1; }
    outcomes.push(miss ? 'miss' : 'hit');
    if (time >= changeAt && fetchedAt < changeAt) staleReplies += 1;
  }
  return { reads: times.length, misses, staleReplies, missRatio: times.length ? misses / times.length : 1, outcomes };
}

const componentDefinitions = {
  user: {
    label: 'User', description: 'The browser',
    icon: '<rect x="5" y="8" width="38" height="30" rx="4"/><path d="M5 16h38M11 12h1m4 0h1M17 44h14m-7-6v6"/><circle cx="24" cy="24" r="3"/><path d="M18 33c1-4 3-5 6-5s5 1 6 5"/>',
    color: '#d8ebcf',
    settings: {},
    load: () => ({ capacity: Infinity, baseLatencyMs: 0, flags: {} })
  },
  server: {
    label: 'Server', description: "The app's logic",
    icon: '<rect x="8" y="7" width="32" height="15" rx="3"/><rect x="8" y="26" width="32" height="15" rx="3"/><path d="M15 14h1m-1 19h1m6-19h11m-11 19h11"/>',
    color: '#f6e8bc',
    settings: {},
    load: () => ({ capacity: 300, baseLatencyMs: 40, flags: {} })
  },
  database: {
    label: 'Database', description: 'The stored data',
    icon: '<ellipse cx="24" cy="12" rx="15" ry="6"/><path d="M9 12v12c0 3 7 6 15 6s15-3 15-6V12M9 24v12c0 3 7 6 15 6s15-3 15-6V24"/>',
    color: '#d8e7ed',
    settings: {},
    load: () => ({ capacity: 300, baseLatencyMs: 60, flags: {} })
  },
  cache: {
    label: 'Cache', description: 'Recent results',
    icon: '<path d="M27 5 12 27h11l-2 16 16-25H25z"/>',
    color: '#f2c6cf',
    settings: {
      ttlSeconds: { label: 'Cache lifetime', kind: 'select', options: [0, 2, 5, 10, 30, 60], default: 0, unit: 's' }
    },
    load: (settings, traffic) => {
      const replay = cacheReadReplay(settings.ttlSeconds, traffic);
      return { capacity: 100, baseLatencyMs: 10, flags: { sampleOutcomes: replay.outcomes }, forwardRatio: replay.missRatio };
    }
  },
  queue: {
    label: 'Queue', description: 'Waiting jobs',
    icon: '<rect x="7" y="8" width="34" height="8" rx="3"/><rect x="7" y="20" width="27" height="8" rx="3"/><rect x="7" y="32" width="20" height="8" rx="3"/>',
    color: '#d9cff2',
    settings: {},
    load: () => ({ capacity: Infinity, baseLatencyMs: 5, flags: {}, buffers: true })
  },
  worker: {
    label: 'Worker', description: 'Background jobs',
    icon: '<rect x="12" y="12" width="24" height="24" rx="4"/><path d="M20 6v6m8-6v6m-8 24v6m8-6v6M6 20h6m-6 8h6m24-8h6m-6 8h6m-21-7 8 4-8 4z"/>',
    color: '#bfe0d5',
    settings: {
      instances: { label: 'Worker instances', kind: 'number', min: 1, max: 6, step: 1, default: 1, unit: 'workers' }
    },
    load: settings => ({ capacity: 0.5 * settings.instances, baseLatencyMs: 50, flags: {} })
  },
  loadBalancer: {
    label: 'Load balancer', description: 'Splits traffic across backends',
    icon: '<path d="M24 6v10m0 16v10M6 24h12m12 0h12"/>',
    color: '#5b7fd1',
    settings: {
      targets: { label: 'Backend targets', kind: 'number', min: 1, max: 6, step: 1, default: 1, unit: 'servers' }
    },
    load: settings => ({ capacity: 300 * settings.targets, baseLatencyMs: 2, flags: {} })
  },
  appPool: {
    label: 'App pool', description: 'Identical app servers',
    icon: '<rect x="5" y="10" width="10" height="27" rx="2"/><rect x="19" y="10" width="10" height="27" rx="2"/><rect x="33" y="10" width="10" height="27" rx="2"/><path d="M9 16h2m12 0h2m12 0h2M9 31h2m12 0h2m12 0h2"/>',
    color: '#f4cda3',
    settings: {
      instances: { label: 'App pool size', kind: 'number', min: 1, max: 6, step: 1, default: 1, unit: 'servers' }
    },
    load: settings => ({ capacity: 300 * settings.instances, baseLatencyMs: 40 })
  },
  objectStore: {
    label: 'Object store', description: 'Stores files and images',
    icon: '<path d="M8 16 15 8h18l7 8v22H8zM8 16h32m-20 7h8"/><path d="M15 32h18"/>',
    color: '#c5e5ee',
    settings: {
      writesPerSecond: { label: 'Storage write limit', kind: 'select', options: [2, 3], default: 2, unit: 'writes/s' }
    },
    load: settings => ({ capacity: settings.writesPerSecond, baseLatencyMs: 30 })
  },
  rateLimiter: {
    label: 'Rate limiter', description: 'Refuses excess requests',
    icon: '<path d="M7 9h34L28 25v12l-8 4V25zM16 15h16"/><circle cx="38" cy="33" r="6"/><path d="M35 33h6"/>',
    color: '#ebd9a3',
    settings: {
      limitRps: { label: 'Admission limit', kind: 'select', options: [200, 240, 280, 320, 360], default: 320, unit: 'req/s' }
    },
    load: settings => ({ capacity: 600, baseLatencyMs: 3, forwardLimitRps: settings.limitRps, flags: { localResponseLabel: 'refused here' } })
  }
};

function createComponent(type) {
  const definition = componentDefinitions[type];
  if (!definition) throw new Error(`Unknown component: ${type}`);
  const component = document.createElement('div');
  component.className = 'component';
  component.innerHTML = `<div class="block block-${type}"><svg viewBox="0 0 48 48" aria-hidden="true">${definition.icon}</svg></div><h3>${definition.label}</h3><p>${definition.description}</p>`;
  const block = component.querySelector('.block');
  block.style.setProperty('--block-color', definition.color);
  return component;
}

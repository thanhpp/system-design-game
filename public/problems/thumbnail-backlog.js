const thumbnailStorageCost = { 2: 3, 3: 5 };

registerProblem({
  id: 'thumbnail-backlog', title: 'The thumbnail backlog', icon: 'objectStore',
  tags: ['Queues', 'Storage', 'Capacity'], summary: 'Process a burst of uploads without losing the finished images.',
  section: 'Background processing', order: 5,
  lesson: {
    brief: 'Uploads arrive at 6 per second for 4 seconds, then stop. Each upload needs one thumbnail and one file write. Each worker handles one job every 2 seconds and costs 1 credit. Storage with 2 writes per second costs 3 credits. Storage with 3 writes per second costs 5 credits.',
    task: 'Store every thumbnail. A write that exceeds the storage limit does not retry. Empty the backlog within 6 seconds after the burst. Spend no more than 10 credits.',
    hint: 'Connect Server → Queue → Worker → Object store. Use five workers and a storage limit of 3 writes per second.'
  },
  components: { allowed: ['server', 'queue', 'worker', 'objectStore'], start: ['server'] },
  settings: [{ type: 'worker', id: 'instances' }, { type: 'objectStore', id: 'writesPerSecond' }],
  requiredLinks: [{ from: 'server', to: 'queue' }, { from: 'queue', to: 'worker' }, { from: 'worker', to: 'objectStore' }],
  allowExtraLinks: false,
  traffic: { rps: 0, burst: { rps: 6, seconds: 4 }, deadlineSeconds: 6 },
  goals: [
    { id: 'drain', label: 'Backlog drain time', metric: 'system.drainSeconds', max: 6, unit: 's' },
    { id: 'drops', label: 'Dropped jobs', metric: 'metrics.droppedRps', max: 0, unit: 'jobs/s' },
    { id: 'budget', label: 'Total cost', metric: 'metrics.cost', max: 10, unit: 'credits' }
  ],
  check(design, result) {
    const workers = design.components.find(component => component.type === 'worker');
    const store = design.components.find(component => component.type === 'objectStore');
    if (!workers || !store) return {};
    return {
      metrics: {
        droppedRps: result.system.rpsIn - result.system.rpsServed,
        cost: workers.settings.instances + thumbnailStorageCost[store.settings.writesPerSecond]
      }
    };
  },
  steps: [
    { active: 'queue', from: 'server', to: 'queue', text: 'The queue holds jobs that the workers cannot start during the burst.' },
    { active: 'worker', from: 'queue', to: 'worker', text: 'The workers create the thumbnails at a steady rate.' },
    { active: 'objectStore', from: 'worker', to: 'objectStore', text: 'The object store saves each completed thumbnail.' }
  ],
  resultText: {
    pass: 'The backlog drains in 5.6 seconds. Storage keeps up with the workers, and the design costs 10 credits.',
    fail: 'More workers can drain the backlog sooner, but storage must keep up with their writes.'
  }
});

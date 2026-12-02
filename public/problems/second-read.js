registerProblem({
  id: 'second-read', title: 'The second read', icon: 'cache',
  tags: ['Caching', 'Storage'], summary: 'Reuse a profile without keeping an old copy.',
  section: 'Capacity and performance', order: 2,
  lesson: {
    brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds.',
    task: 'Place a Server, Cache, and Database. Choose a cache lifetime. Return no stale profile with at most two database reads.'
  },
  components: { allowed: ['server', 'cache', 'database'], start: ['server'] },
  settings: [{ type: 'cache', id: 'ttlSeconds', options: [0, 2, 5, 10, 30, 60] }],
  requiredLinks: [{ from: 'server', to: 'cache' }, { from: 'cache', to: 'database' }],
  traffic: { rps: 4 },
  goals: [
    { id: 'reads', label: 'Database reads', metric: 'metrics.databaseReads', max: 2 },
    { id: 'stale', label: 'Stale replies', metric: 'metrics.staleReplies', max: 0 }
  ],
  steps: [
    { active: 'server', from: 'server', to: 'cache', text: 'The server checks the cache.' },
    { active: 'cache', from: 'cache', to: 'database', text: 'On a miss, the cache reads the database.' },
    { active: 'database', from: 'cache', to: 'database', text: 'The database returns the profile to the cache.' },
    { active: 'cache', from: 'server', to: 'cache', text: 'The cache keeps a copy and returns the profile.' }
  ],
  resultText: {
    pass: 'Two readers reused the copy.',
    fail: 'The design missed a goal. Read the goal list.'
  },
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

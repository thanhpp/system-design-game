const secondReadTraffic = { rps: 4, sampleReads: { timesSeconds: [0, 2, 4, 12], changeAtSeconds: 8 } };

registerProblem({
  id: 'second-read', title: 'The second read', icon: 'cache',
  tags: ['Caching', 'Storage'], summary: 'Reuse a profile without keeping an old copy.',
  section: 'Capacity and performance', order: 2,
  lesson: {
    brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds. A cached copy stays valid until its fetch time plus the cache lifetime.',
    task: 'Place a Server, Cache, and Database. Choose a cache lifetime. Return no stale profile and keep the database reads to two of the four.'
  },
  components: { allowed: ['server', 'cache', 'database'], start: ['server'] },
  settings: [{ type: 'cache', id: 'ttlSeconds', options: [0, 2, 5, 10, 30, 60] }],
  requiredLinks: [{ from: 'server', to: 'cache' }, { from: 'cache', to: 'database' }],
  traffic: secondReadTraffic,
  goals: [
    { id: 'reads', label: 'Database reads', metric: 'metrics.databaseReads', max: 2, totalFrom: 'metrics.sampleReads' },
    { id: 'stale', label: 'Stale replies', metric: 'metrics.staleReplies', max: 0, unit: 'replies' }
  ],
  steps: [
    { active: 'server', from: 'server', to: 'cache', text: 'The server checks the cache.' },
    { active: 'cache', from: 'cache', to: 'database', text: 'On a miss, the cache reads the database.' },
    { active: 'database', from: 'cache', to: 'database', text: 'The database returns the profile to the cache.' },
    { active: 'cache', from: 'server', to: 'cache', text: 'The cache keeps a copy and returns the profile.' }
  ],
  resultText: {
    pass: 'Two readers reused the copy.',
    fail: 'The design did not pass the checks.'
  },
  check(design, result) {
    const cache = design.components.find(component => component.type === 'cache');
    const database = result.components.find(component => component.type === 'database');
    if (!cache || !database) return {};
    const replay = cacheReadReplay(cache.settings.ttlSeconds, secondReadTraffic);
    return { metrics: { databaseRps: database.servedRps, databaseReads: replay.misses, sampleReads: replay.reads, staleReplies: replay.staleReplies } };
  }
});

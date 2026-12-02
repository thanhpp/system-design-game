const experiments = {
  secondRead: {
    brief: 'Four readers request a profile at 0, 2, 4, and 12 seconds. The profile changes at 8 seconds. Use at most two database reads. Return no stale profiles.',
    path: ['server', 'cache', 'database'],
    setting: { type: 'cache', label: 'Cache lifetime (seconds)', options: [0, 2, 5, 10, 30, 60], initial: 0 },
    simulate(ttl) {
      let fetched = -Infinity, reads = 0, stale = 0;
      for (const time of [0, 2, 4, 12]) {
        if (time >= fetched + ttl) { fetched = time; reads++; }
        if (time >= 8 && fetched < 8) stale++;
      }
      const note = stale ? 'The cache served an old profile at 12 seconds. Shorten its lifetime.' : reads > 2 ? 'Keep the cached copy longer to reuse it for repeat reads.' : 'Two readers reused the copy. The last reader received the updated profile.';
      return { pass: reads <= 2 && !stale, text: `${reads} database reads · ${stale} stale replies. ${note}` };
    }
  },
  morningRush: {
    brief: 'Twelve print jobs arrive together. Each worker finishes one job every 2 seconds. Finish within 12 seconds using no more than two workers.',
    path: ['server', 'queue', 'worker'],
    setting: { type: 'worker', label: 'Worker instances', min: 1, max: 12, initial: 1 },
    simulate(workers) {
      const seconds = Math.ceil(12 / workers) * 2;
      const note = seconds > 12 ? 'The queue kept the jobs, but the workers missed the deadline. Increase the worker count.' : workers > 2 ? 'The jobs finished on time, but the worker count exceeded the budget.' : 'Each worker finished six jobs within the deadline.';
      return {pass: seconds <= 12 && workers <= 2, text: `${seconds} seconds · ${workers} worker ${workers === 1 ? 'instance' : 'instances'}. ${note}`};
    }
  }
};

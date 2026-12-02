registerProblem({
  id: 'morning-rush', title: 'The morning rush', icon: 'queue',
  tags: ['Queues', 'Capacity'], summary: 'Clear a burst of print jobs before the deadline.',
  section: 'Capacity and performance', order: 3,
  lesson: {
    brief: 'Twelve print jobs arrive together. Each worker finishes one job every 2 seconds.',
    task: 'Place a Server, Queue, and Worker. Choose the worker count that drains the burst within 12 seconds.'
  },
  components: { allowed: ['server', 'queue', 'worker'], start: ['server'] },
  settings: [{ type: 'worker', id: 'instances', min: 1, max: 2 }],
  requiredLinks: [{ from: 'server', to: 'queue' }, { from: 'queue', to: 'worker' }],
  traffic: { rps: 1, burst: { rps: 12, seconds: 1 }, deadlineSeconds: 12 },
  goals: [{ id: 'drain', label: 'Drain before the deadline', metric: 'system.drainSeconds', max: 12, unit: 's' }],
  steps: [
    { active: 'server', from: 'server', to: 'queue', text: 'The server adds the burst to the queue.' },
    { active: 'queue', from: 'queue', to: 'worker', text: 'The queue holds the jobs that the workers cannot take yet.' },
    { active: 'worker', from: 'queue', to: 'worker', text: 'Each worker finishes one job every two seconds.' }
  ],
  resultText: {
    pass: 'Two workers drain the burst before the deadline.',
    fail: 'The queue needs more time than the deadline allows. Add a worker.'
  }
});

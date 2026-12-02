registerProblem({
  id: 'seat-sale', title: 'The seat sale', icon: 'loadBalancer',
  tags: ['Capacity', 'Load balancing'], summary: 'Handle ticket requests within a server budget.',
  section: 'Capacity and performance', order: 4,
  lesson: {
    brief: 'A ticket sale brings 720 requests per second through one public endpoint. Each app server can handle 300 requests per second.',
    task: 'Serve all requests. Keep app load at or below 80% and use no more than three app servers.',
    hint: 'Connect User → Load balancer → App pool. Set the app pool to three servers.'
  },
  components: { allowed: ['user', 'loadBalancer', 'appPool'], start: ['user'] },
  settings: [{ type: 'loadBalancer', id: 'targets', value: 4 }, { type: 'appPool', id: 'instances', max: 4 }],
  requiredLinks: [{ from: 'user', to: 'loadBalancer' }, { from: 'loadBalancer', to: 'appPool' }],
  allowExtraLinks: false,
  traffic: { rps: 720 },
  goals: [
    { id: 'served', label: 'Requests served', metric: 'system.rpsCompleted', min: 720, unit: 'req/s' },
    { id: 'pool-load', label: 'App pool load', metric: 'component.appPool.utilization', max: 0.8, unit: '%' },
    { id: 'budget', label: 'Server budget', metric: 'metrics.servers', max: 3, unit: 'servers' }
  ],
  check(design) {
    return { metrics: { servers: design.components.find(component => component.type === 'appPool')?.settings.instances ?? 0 } };
  },
  steps: [
    { active: 'loadBalancer', from: 'user', to: 'loadBalancer', text: 'The load balancer receives requests at one public endpoint.' },
    { active: 'appPool', from: 'loadBalancer', to: 'appPool', text: 'It splits the requests evenly across the app servers.' }
  ],
  resultText: {
    pass: 'Three servers each handle 240 requests per second. That leaves 20% of app capacity free for traffic spikes.',
    fail: 'More servers reduce the load per server, but each server counts against the budget.'
  }
});

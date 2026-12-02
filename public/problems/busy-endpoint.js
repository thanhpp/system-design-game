registerProblem({
  id: 'busy-endpoint', title: 'The busy endpoint', icon: 'rateLimiter',
  tags: ['Capacity', 'Load shedding'], summary: 'Keep an API available when traffic exceeds its capacity.',
  section: 'Traffic protection', order: 6,
  lesson: {
    brief: 'An API receives 480 requests per second. Its server can handle up to 300 requests per second. You cannot add another server.',
    task: 'Serve at least 240 successful requests per second. Refuse excess requests before they reach the server. A refusal is not a success. Keep server load at or below 85%.',
    hint: 'Connect User → Rate limiter → Server. Set the admission limit to 240 requests per second.'
  },
  components: { allowed: ['user', 'rateLimiter', 'server'], start: ['user'] },
  settings: [{ type: 'rateLimiter', id: 'limitRps' }],
  requiredLinks: [{ from: 'user', to: 'rateLimiter' }, { from: 'rateLimiter', to: 'server' }],
  allowExtraLinks: false,
  traffic: { rps: 480 },
  goals: [
    { id: 'success', label: 'Successful requests', metric: 'component.server.servedRps', min: 240, unit: 'req/s' },
    { id: 'server-load', label: 'Server load', metric: 'component.server.utilization', max: 0.85, unit: '%' }
  ],
  steps: [
    { active: 'rateLimiter', from: 'user', to: 'rateLimiter', text: 'The rate limiter returns an HTTP 429 response for requests above the admission limit.' },
    { active: 'server', from: 'rateLimiter', to: 'server', text: 'The server spends its capacity only on admitted requests.' }
  ],
  resultText: {
    pass: 'The server handles 240 requests per second at 80% load. The rate limiter refuses the other 240.',
    fail: 'A high admission limit can overload the server. A low limit can turn away requests that the server could handle.'
  }
});

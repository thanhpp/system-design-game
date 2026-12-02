registerProblem({
  id: 'request-journey', title: 'A request’s journey', icon: 'server',
  tags: ['Requests', 'Storage'],
  summary: 'Connect a browser to a profile database through a server.',
  section: 'Request paths', order: 1,
  lesson: {
    brief: 'A browser asks the server for a profile.',
    task: 'Place a User, Server, and Database. Connect the request path, then deploy your design.'
  },
  components: { allowed: ['user', 'server', 'database'] },
  settings: [],
  requiredLinks: [{ from: 'user', to: 'server' }, { from: 'server', to: 'database' }],
  traffic: { rps: 5 },
  goals: [
    { id: 'latency', label: 'Response time', metric: 'system.latencyMs', max: 400, unit: 'ms' },
    { id: 'load', label: 'Worst load', metric: 'system.worstUtilization', max: 1, unit: '%' }
  ],
  steps: [
    { active: 'user', from: 'user', to: 'server', text: 'The browser sends a request to the server for a profile.' },
    { active: 'server', from: 'server', to: 'database', text: 'The server reads the database for the requested profile.' },
    { active: 'database', from: 'server', to: 'database', text: 'The database returns the profile record to the server.' },
    { active: 'server', from: 'user', to: 'server', text: 'The server returns the response to the browser.' }
  ],
  resultText: {
    pass: 'The browser received the sample profile. Journey complete!',
    fail: 'The design did not pass the checks.'
  },
  check(design) {
    const directRead = design.links.some(link => {
      const from = design.components.find(component => component.id === link.from);
      const to = design.components.find(component => component.id === link.to);
      return from && to && from.type === 'user' && to.type === 'database';
    });
    if (!directRead) return {};
    return { pass: false, messages: [`The browser reads the database through the server. Remove the direct ${componentDefinitions.user.label} → ${componentDefinitions.database.label} connection.`] };
  }
});

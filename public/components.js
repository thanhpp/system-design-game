// Original artwork shared by individual system component blocks.
const componentDefinitions = {
  cache: {
    label: 'Cache', description: 'Recent results',
    icon: '<path d="M27 5 12 27h11l-2 16 16-25H25z"/>'
  },
  queue: {
    label: 'Queue', description: 'Waiting jobs',
    icon: '<rect x="7" y="8" width="34" height="8" rx="3"/><rect x="7" y="20" width="27" height="8" rx="3"/><rect x="7" y="32" width="20" height="8" rx="3"/>'
  },
  worker: {
    label: 'Worker', description: 'Background jobs',
    icon: '<rect x="12" y="12" width="24" height="24" rx="4"/><path d="M20 6v6m8-6v6m-8 24v6m8-6v6M6 20h6m-6 8h6m24-8h6m-6 8h6m-21-7 8 4-8 4z"/>'
  },
  user: {
    label: 'User', description: 'The browser',
    icon: '<rect x="5" y="8" width="38" height="30" rx="4"/><path d="M5 16h38M11 12h1m4 0h1M17 44h14m-7-6v6"/><circle cx="24" cy="24" r="3"/><path d="M18 33c1-4 3-5 6-5s5 1 6 5"/>'
  },
  server: {
    label: 'Server', description: "The app's logic",
    icon: '<rect x="8" y="7" width="32" height="15" rx="3"/><rect x="8" y="26" width="32" height="15" rx="3"/><path d="M15 14h1m-1 19h1m6-19h11m-11 19h11"/>'
  },
  database: {
    label: 'Database', description: 'The stored data',
    icon: '<ellipse cx="24" cy="12" rx="15" ry="6"/><path d="M9 12v12c0 3 7 6 15 6s15-3 15-6V12M9 24v12c0 3 7 6 15 6s15-3 15-6V24"/>'
  }
};

function createComponent(type) {
  const definition = componentDefinitions[type];
  if (!definition) throw new Error(`Unknown component: ${type}`);
  const component = document.createElement('div');
  component.className = 'component';
  component.innerHTML = `<div class="block block-${type}"><svg viewBox="0 0 48 48" aria-hidden="true">${definition.icon}</svg></div><h3>${definition.label}</h3><p>${definition.description}</p>`;
  return component;
}

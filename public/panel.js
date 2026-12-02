// The status panel renders the design-evaluated event that builder.js dispatches.
const statusPanel = document.querySelector('#status-panel');
const statusPanelBadge = document.createElement('span');
const statusPanelBody = document.createElement('div');
const statusPanelToggle = document.createElement('button');
const compactScreen = window.matchMedia('(max-width: 550px)');
const statusWords = { idle: 'Idle', healthy: 'Healthy', strained: 'Strained', overloaded: 'Overloaded', incomplete: 'Incomplete' };

function formatStatusValue(value) {
  if (value === undefined || value === null) return '—';
  if (!Number.isFinite(value)) return '∞';
  if (Number.isInteger(value)) return String(value);
  return String(Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value));
}

function formatStatusPercent(utilization) {
  return `${Math.round(utilization * 100)}%`;
}

function statusPanelNode(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setStatusPanelExpanded(expanded) {
  statusPanel.classList.toggle('collapsed', !expanded);
  statusPanelToggle.setAttribute('aria-expanded', String(expanded));
  statusPanelToggle.querySelector('.status-panel-chevron').textContent = expanded ? '▾' : '▸';
}

function fitStatusPanel() {
  const palette = document.querySelector('#palette');
  const bottomOffset = window.innerHeight - statusPanel.getBoundingClientRect().bottom;
  const reservedTop = palette ? palette.getBoundingClientRect().bottom + 12 : 96;
  statusPanel.style.maxHeight = `${Math.max(160, Math.round(window.innerHeight - bottomOffset - reservedTop))}px`;
}

function statusMissingItems() {
  if (typeof designMissingParts !== 'function') return [];
  const missing = designMissingParts();
  return [...missing.blocks, ...missing.links];
}

function statusMissingSection() {
  const section = statusPanelNode('div', 'status-missing');
  section.append(statusPanelNode('p', 'status-missing-title', 'The design is not complete.'));
  const list = statusPanelNode('ul', 'status-missing-list');
  for (const item of statusMissingItems()) list.append(statusPanelNode('li', 'status-missing-item', item));
  section.append(list);
  return section;
}

function statusSystemSection(system) {
  const section = statusPanelNode('div', 'status-system');
  section.dataset.rpsIn = String(system.rpsIn);
  section.dataset.rpsServed = String(system.rpsServed);
  section.dataset.latencyMs = String(system.latencyMs);
  section.dataset.drainSeconds = String(system.drainSeconds);
  const rows = [['Requests', `${formatStatusValue(system.rpsIn)} → ${formatStatusValue(system.rpsServed)} req/s`]];
  const pace = [`${formatStatusValue(system.latencyMs)} ms`];
  if (system.drainSeconds > 0) pace.push(`drain ${formatStatusValue(system.drainSeconds)} s`);
  rows.push(['Latency', pace.join(' · ')]);
  for (const [name, value] of rows) {
    const row = statusPanelNode('div', 'status-system-row');
    row.append(statusPanelNode('span', 'status-system-name', name), statusPanelNode('span', 'status-system-value', value));
    section.append(row);
  }
  return section;
}

function statusComponentSection(components) {
  const list = statusPanelNode('ul', 'status-rows');
  for (const component of components) {
    const item = statusPanelNode('li', 'status-row');
    item.dataset.status = component.status;
    item.dataset.servedRps = String(component.servedRps);
    item.dataset.queue = String(component.queue);
    const top = statusPanelNode('div', 'status-row-top');
    top.append(statusPanelNode('span', 'status-row-label', componentDefinitions[component.type].label), statusPanelNode('span', 'status-word', statusWords[component.status]));
    const load = statusPanelNode('div', 'status-row-load');
    const bar = statusPanelNode('div', 'status-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = statusPanelNode('span', 'status-bar-fill');
    fill.style.width = `${Math.min(100, Math.round(component.utilization * 100))}%`;
    bar.append(fill);
    load.append(bar, statusPanelNode('span', 'status-percent', formatStatusPercent(component.utilization)), statusPanelNode('span', 'status-served', `${formatStatusValue(component.servedRps)} req/s`));
    if (component.queue > 0) load.append(statusPanelNode('span', 'status-queue', `${formatStatusValue(component.queue)} queued`));
    item.append(top, load);
    list.append(item);
  }
  return list;
}

function statusGoalSection(goals) {
  const section = statusPanelNode('div', 'status-goals');
  section.append(statusPanelNode('p', 'status-goals-title', 'Goals'));
  const list = statusPanelNode('ul', 'status-goal-list');
  for (const goal of goals) {
    const item = statusPanelNode('li', 'status-goal');
    item.dataset.id = goal.id;
    item.dataset.pass = String(goal.pass);
    item.append(
      statusPanelNode('span', 'status-goal-mark', goal.pass ? '✓ Pass' : '✗ Fail'),
      statusPanelNode('span', 'status-goal-label', goal.label),
      statusPanelNode('span', 'status-goal-value', `${formatStatusValue(goal.actual)} / ${goal.target}`)
    );
    list.append(item);
  }
  section.append(list);
  return section;
}

function renderStatusPanel(detail) {
  const state = detail ? detail.system.status : 'incomplete';
  statusPanelBadge.textContent = statusWords[state];
  statusPanelBadge.dataset.state = state;
  statusPanelBody.replaceChildren();
  if (detail) {
    statusPanelBody.append(statusSystemSection(detail.system), statusComponentSection(detail.components), statusGoalSection(detail.goals));
  } else {
    statusPanelBody.append(statusMissingSection());
  }
  fitStatusPanel();
}

function onDesignEvaluated(event) {
  renderStatusPanel(event.detail);
}

function buildStatusPanel() {
  const head = statusPanelNode('div', 'status-panel-head');
  statusPanelToggle.type = 'button';
  statusPanelToggle.className = 'status-panel-toggle';
  statusPanelToggle.setAttribute('aria-controls', 'status-panel-body');
  const chevron = statusPanelNode('span', 'status-panel-chevron');
  chevron.setAttribute('aria-hidden', 'true');
  statusPanelToggle.append(statusPanelNode('span', 'status-panel-title', 'Design status'), chevron);
  statusPanelBadge.className = 'status-badge';
  statusPanelBadge.dataset.state = 'incomplete';
  statusPanelBadge.setAttribute('aria-live', 'polite');
  statusPanelBadge.textContent = statusWords.incomplete;
  head.append(statusPanelToggle, statusPanelBadge);
  statusPanelBody.className = 'status-panel-body';
  statusPanelBody.id = 'status-panel-body';
  statusPanel.append(head, statusPanelBody);
  statusPanel.hidden = false;
  statusPanelToggle.addEventListener('click', () => setStatusPanelExpanded(statusPanelToggle.getAttribute('aria-expanded') !== 'true'));
  compactScreen.addEventListener('change', event => setStatusPanelExpanded(!event.matches));
  window.addEventListener('resize', fitStatusPanel);
  const palette = document.querySelector('#palette');
  if (palette) palette.addEventListener('toggle', fitStatusPanel);
  setStatusPanelExpanded(!compactScreen.matches);
  fitStatusPanel();
}

if (statusPanel) {
  buildStatusPanel();
  document.addEventListener('design-evaluated', onDesignEvaluated);
}

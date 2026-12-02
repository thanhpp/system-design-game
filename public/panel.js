const statusPanel = document.querySelector('#status-panel');
const statusPanelBadges = document.createElement('div');
const goalsBadge = document.createElement('span');
const loadBadge = document.createElement('span');
const firstFailure = document.createElement('span');
const statusPanelBody = document.createElement('div');
const statusPanelToggle = document.createElement('button');
const compactScreen = window.matchMedia('(max-width: 550px)');
const statusWords = { idle: 'Idle', healthy: 'Healthy', strained: 'Strained', overloaded: 'Overloaded', invalid: 'Invalid', incomplete: 'Incomplete' };

function formatStatusValue(value) {
  if (value === undefined || value === null) return '—';
  if (!Number.isFinite(value)) return '∞';
  if (Number.isInteger(value)) return String(value);
  if (Math.abs(value) < 1) return value.toFixed(2);
  return String(Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value));
}

function formatStatusPercent(ratio) {
  return `${Math.round(ratio * 100)}%`;
}

function formatStatusCount(count) {
  return count.toFixed(1);
}

function formatStatusGoal(goal) {
  const suffix = goal.unit === '%' ? '%' : goal.unit ? ` ${goal.unit}` : '';
  return `${formatStatusValue(goal.actual)}${suffix} / ${goal.target}`;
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

function statusMessageSection(messages) {
  const section = statusPanelNode('div', 'status-messages');
  for (const message of messages) section.append(statusPanelNode('p', 'status-message', message));
  return section;
}

function statusSystemSection(system) {
  const section = statusPanelNode('div', 'status-system');
  section.dataset.rpsIn = String(system.rpsIn);
  section.dataset.rpsServed = String(system.rpsServed);
  section.dataset.latencyMs = String(system.latencyMs);
  section.dataset.drainSeconds = String(system.drainSeconds);
  const rows = [
    ['Requests', `${formatStatusValue(system.rpsIn)} → ${formatStatusValue(system.rpsServed)} req/s`],
    ['Latency', `${formatStatusValue(system.latencyMs)} ms`]
  ];
  if (system.drainSeconds > 0) rows.push(['Drain time', `${formatStatusValue(system.drainSeconds)} s`]);
  for (const [name, value] of rows) {
    const row = statusPanelNode('div', 'status-system-row');
    row.append(statusPanelNode('span', 'status-system-name', name), statusPanelNode('span', 'status-system-value', value));
    section.append(row);
  }
  return section;
}

function statusRowRatio(component) {
  return component.buffers ? component.backlogRatio : component.utilization;
}

function statusComponentSection(components) {
  const list = statusPanelNode('ul', 'status-rows');
  for (const component of components) {
    const item = statusPanelNode('li', 'status-row');
    item.dataset.status = component.status;
    item.dataset.servedRps = String(component.servedRps);
    item.dataset.limitRps = String(component.limitRps);
    item.dataset.queue = String(component.queue);
    item.dataset.backlogRatio = String(component.backlogRatio);
    item.dataset.answeredRps = String(component.answeredRps);
    const top = statusPanelNode('div', 'status-row-top');
    top.append(statusPanelNode('span', 'status-row-label', componentDefinitions[component.type].label), statusPanelNode('span', 'status-word', statusWords[component.status]));
    const load = statusPanelNode('div', 'status-row-load');
    const bar = statusPanelNode('div', 'status-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = statusPanelNode('span', 'status-bar-fill');
    const percent = statusRowRatio(component);
    fill.style.width = `${Math.min(100, Math.round(percent * 100))}%`;
    bar.append(fill);
    load.append(bar, statusPanelNode('span', 'status-percent', formatStatusPercent(percent)));
    if (component.buffers) load.append(statusPanelNode('span', 'status-backlog', 'backlog'));
    load.append(statusPanelNode('span', 'status-served', `${formatStatusValue(component.servedRps)} / ${formatStatusValue(component.limitRps)} req/s`));
    if (component.queue > 0) load.append(statusPanelNode('span', 'status-queue', `${formatStatusCount(component.queue)} queued`));
    if (component.answeredRps > 0) load.append(statusPanelNode('span', 'status-note', `${formatStatusValue(component.answeredRps)} req/s answered here`));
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
      statusPanelNode('span', 'status-goal-value', formatStatusGoal(goal))
    );
    list.append(item);
  }
  section.append(list);
  return section;
}

function statusLegendSection() {
  return statusPanelNode('p', 'status-legend', 'Healthy < 70% · Strained 70–100% · Overloaded > 100% · Backlog = drain time vs deadline');
}

function renderStatusBadges(detail) {
  const goals = detail ? detail.goals : [];
  const failedGoal = goals.find(goal => !goal.pass);
  goalsBadge.hidden = goals.length === 0;
  if (goals.length) {
    const met = !failedGoal;
    goalsBadge.textContent = met ? 'Goals: Met' : 'Goals: Not met';
    goalsBadge.dataset.state = met ? 'met' : 'unmet';
  }
  const state = detail ? detail.system.status : 'incomplete';
  loadBadge.textContent = goals.length ? `Load: ${statusWords[state]}` : statusWords[state];
  loadBadge.dataset.state = state;
  firstFailure.textContent = failedGoal ? `✗ ${failedGoal.label}` : '';
}

function renderStatusPanel(detail) {
  renderStatusBadges(detail);
  statusPanelBody.replaceChildren();
  if (!detail) {
    statusPanelBody.append(statusMissingSection());
  } else if (detail.system.status === 'invalid') {
    statusPanelBody.append(statusMessageSection(detail.messages));
  } else {
    if (detail.goals.length) statusPanelBody.append(statusGoalSection(detail.goals));
    statusPanelBody.append(statusSystemSection(detail.system));
    if (detail.components.length) statusPanelBody.append(statusComponentSection(detail.components));
    statusPanelBody.append(statusLegendSection());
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
  head.append(statusPanelToggle);
  statusPanelBadges.className = 'status-panel-badges';
  statusPanelBadges.setAttribute('aria-live', 'polite');
  statusPanelBadges.setAttribute('aria-atomic', 'true');
  goalsBadge.className = 'status-badge';
  goalsBadge.dataset.state = 'met';
  goalsBadge.hidden = true;
  loadBadge.className = 'status-badge';
  loadBadge.dataset.state = 'incomplete';
  loadBadge.textContent = 'Incomplete';
  firstFailure.className = 'status-panel-fail';
  statusPanelBadges.append(goalsBadge, loadBadge, firstFailure);
  statusPanelBody.className = 'status-panel-body';
  statusPanelBody.id = 'status-panel-body';
  statusPanel.append(head, statusPanelBadges, statusPanelBody);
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

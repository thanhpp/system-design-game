const statusPanel = document.querySelector('#status-panel');
const statusPanelBadges = document.createElement('div');
const goalsBadge = document.createElement('span');
const loadBadge = document.createElement('span');
const statusPanelContent = document.createElement('div');
const statusPanelBody = document.createElement('div');
const statusPanelToggle = document.createElement('button');
const statusWords = { idle: 'Idle', healthy: 'Healthy', strained: 'Strained', overloaded: 'Overloaded', invalid: 'Invalid', incomplete: 'Incomplete' };
const backlogWords = { onTime: 'On time', late: 'Late' };
const countUnits = { replies: ['reply', 'replies'] };
const glossary = 'req/s = requests per second · load % = arrival rate ÷ capacity · backlog % = drain time ÷ deadline · Load: Healthy < 70%, Strained 70–100%, Overloaded > 100% · Backlog vs deadline: On time ≤ 100%, Late > 100%';
let lastStatusDetail = null;

function formatStatusRate(rate) {
  if (rate === Infinity) return 'no limit';
  if (!Number.isFinite(rate)) return '—';
  return Math.abs(rate) < 1 ? rate.toFixed(2) : rate.toFixed(1);
}

function formatStatusJobs(jobs) {
  return jobs.toFixed(1);
}

function formatStatusValue(value) {
  if (value === undefined || value === null) return '—';
  if (!Number.isFinite(value)) return 'no limit';
  if (Number.isInteger(value)) return String(value);
  if (Math.abs(value) < 1) return value.toFixed(2);
  return String(Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value));
}

function formatStatusPercent(ratio) {
  if (!Number.isFinite(ratio)) return 'no limit';
  return `${Math.round(ratio * 100)}%`;
}

function statusGoalUnit(goal, value) {
  if (!goal.unit) return '';
  if (goal.unit === '%') return '%';
  const forms = countUnits[goal.unit];
  if (!forms) return ` ${goal.unit}`;
  if (goal.label.toLowerCase().includes(forms[1])) return '';
  return ` ${Math.abs(value) === 1 ? forms[0] : forms[1]}`;
}

function statusGoalTarget(goal) {
  if (goal.total !== null && goal.total !== undefined) return goal.target;
  if (!goal.unit) return goal.target;
  const suffix = goal.unit === '%' ? '%' : ` ${goal.unit}`;
  return goal.target.endsWith(suffix) ? goal.target.slice(0, -suffix.length) : goal.target;
}

function formatStatusGoal(goal) {
  if (goal.total !== null && goal.total !== undefined) {
    return `${formatStatusValue(goal.actual)} of ${formatStatusValue(goal.total)} · target ${goal.target}`;
  }
  return `${formatStatusValue(goal.actual)}${statusGoalUnit(goal, goal.actual)} · target ${statusGoalTarget(goal)}`;
}

function statusPanelNode(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setStatusPanelExpanded(expanded) {
  statusPanelContent.hidden = !expanded;
  statusPanel.classList.toggle('collapsed', !expanded);
  statusPanelToggle.setAttribute('aria-expanded', String(expanded));
  statusPanelToggle.querySelector('.status-panel-title').textContent = expanded ? 'Hide hint' : 'Show hint';
  statusPanelToggle.querySelector('.status-panel-chevron').textContent = expanded ? '▾' : '▸';
  if (expanded) renderStatusPanel(lastStatusDetail);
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
  section.append(statusPanelNode('p', 'status-missing-title', 'Changes to the design path:'));
  const list = statusPanelNode('ul', 'status-missing-list');
  for (const item of statusMissingItems()) list.append(statusPanelNode('li', 'status-missing-item', item));
  for (const link of designExtraLinks()) list.append(statusPanelNode('li', 'status-missing-item', `Remove ${link}`));
  section.append(list);
  return section;
}

function statusMessageSection(messages) {
  const section = statusPanelNode('div', 'status-messages');
  for (const message of messages) section.append(statusPanelNode('p', 'status-message', message));
  return section;
}

function statusQueueWait(drainSeconds) {
  if (!(drainSeconds > 0)) return '';
  return ` + up to ${formatStatusValue(drainSeconds)} s in queue`;
}

function statusSystemSection(system, components) {
  const section = statusPanelNode('div', 'status-system');
  section.dataset.rpsIn = String(system.rpsIn);
  section.dataset.rpsServed = String(system.rpsServed);
  section.dataset.rpsCompleted = String(system.rpsCompleted);
  section.dataset.latencyMs = String(system.latencyMs);
  section.dataset.drainSeconds = String(system.drainSeconds);
  const queued = components.reduce((sum, component) => sum + component.queue, 0);
  const rows = [
    ['Arrival', `${formatStatusRate(system.rpsIn)} req/s`],
    ['Handled', `${formatStatusRate(system.rpsCompleted)} req/s`]
  ];
  if (queued > 0) rows.push(['Queued', `${formatStatusJobs(queued)} jobs`]);
  rows.push(['Service latency', `${formatStatusValue(system.latencyMs)} ms${statusQueueWait(system.drainSeconds)}`]);
  for (const [name, value] of rows) {
    const row = statusPanelNode('div', 'status-system-row');
    row.append(statusPanelNode('span', 'status-system-name', name), statusPanelNode('span', 'status-system-value', value));
    section.append(row);
  }
  return section;
}

function statusRowWord(component) {
  if (component.status === 'idle') return statusWords.idle;
  if (!component.buffers) return statusWords[component.status];
  return component.backlogRatio <= 1 ? backlogWords.onTime : backlogWords.late;
}

function statusSampleLine(outcomes) {
  const line = statusPanelNode('div', 'status-reads');
  line.append(statusPanelNode('span', 'status-reads-name', 'Sample reads:'));
  for (const outcome of outcomes) {
    const mark = statusPanelNode('span', 'status-read', outcome);
    mark.dataset.read = outcome;
    line.append(mark);
  }
  return line;
}

function statusComponentRow(component) {
  const definition = componentDefinitions[component.type];
  const item = statusPanelNode('li', 'status-row');
  item.dataset.status = component.status;
  item.dataset.servedRps = String(component.servedRps);
  item.dataset.limitRps = String(component.limitRps);
  item.dataset.queue = String(component.queue);
  item.dataset.backlogRatio = String(component.backlogRatio);
  item.dataset.answeredRps = String(component.answeredRps);
  const top = statusPanelNode('div', 'status-row-top');
  const swatch = statusPanelNode('span', 'status-swatch');
  swatch.style.setProperty('--swatch-color', definition.color);
  swatch.setAttribute('aria-hidden', 'true');
  top.append(swatch, statusPanelNode('span', 'status-row-label', definition.label), statusPanelNode('span', 'status-word', statusRowWord(component)));
  const load = statusPanelNode('div', 'status-row-load');
  const bar = statusPanelNode('div', 'status-bar');
  bar.setAttribute('aria-hidden', 'true');
  const fill = statusPanelNode('span', 'status-bar-fill');
  const ratio = component.buffers ? component.backlogRatio : component.utilization;
  fill.style.width = `${Math.min(100, Math.round(ratio * 100))}%`;
  bar.append(fill);
  if (component.buffers) load.append(statusPanelNode('span', 'status-bar-name', 'Backlog vs deadline'));
  load.append(bar, statusPanelNode('span', 'status-percent', formatStatusPercent(ratio)));
  load.append(statusPanelNode('span', 'status-served', `${formatStatusRate(component.servedRps)} / ${formatStatusRate(component.limitRps)} req/s`));
  if (component.queue > 0) load.append(statusPanelNode('span', 'status-queue', `${formatStatusJobs(component.queue)} queued`));
  if (component.answeredRps > 0) {
    const response = component.flags.localResponseLabel || 'answered here';
    load.append(statusPanelNode('span', 'status-note', `${formatStatusRate(component.answeredRps)} req/s ${response}`));
  }
  item.append(top, load);
  const outcomes = component.flags && component.flags.sampleOutcomes;
  if (Array.isArray(outcomes) && outcomes.length) item.append(statusSampleLine(outcomes));
  return item;
}

function statusComponentSection(components) {
  const list = statusPanelNode('ul', 'status-rows');
  for (const component of components) list.append(statusComponentRow(component));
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
    const head = statusPanelNode('span', 'status-goal-head');
    head.append(
      statusPanelNode('span', 'status-goal-mark', goal.pass ? '✓ Pass' : '✗ Fail'),
      statusPanelNode('span', 'status-goal-label', goal.label)
    );
    item.append(head, statusPanelNode('span', 'status-goal-value', formatStatusGoal(goal)));
    list.append(item);
  }
  section.append(list);
  return section;
}

function statusLegendSection() {
  return statusPanelNode('p', 'status-legend', glossary);
}

function statusBeforeDeploy() {
  const stage = document.querySelector('#step-count');
  return !stage || stage.textContent.trim() === 'READY';
}

function renderStatusBadges(detail) {
  const goals = detail ? detail.goals : [];
  const failedGoal = goals.find(goal => !goal.pass);
  goalsBadge.hidden = goals.length === 0;
  if (goals.length) {
    const met = !failedGoal;
    const preview = statusBeforeDeploy() ? 'Preview · ' : '';
    goalsBadge.textContent = `${preview}${met ? 'Goals: Met' : 'Goals: Not met'}`;
    goalsBadge.dataset.state = met ? 'met' : 'unmet';
  }
  const state = detail ? detail.system.status : 'incomplete';
  loadBadge.textContent = goals.length ? `Load: ${statusWords[state]}` : statusWords[state];
  loadBadge.dataset.state = state;
}

function renderStatusPanel(detail) {
  renderStatusBadges(detail);
  statusPanelBody.replaceChildren();
  const hint = builderProblem.lesson.hint;
  if (hint) statusPanelBody.append(statusPanelNode('p', 'status-settings-hint', hint));
  if (!detail) {
    statusPanelBody.append(statusMissingSection());
  } else if (detail.system.status === 'invalid') {
    statusPanelBody.append(statusMessageSection(detail.messages));
  } else {
    if (detail.messages.length) statusPanelBody.append(statusMessageSection(detail.messages));
    if (detail.goals.length) statusPanelBody.append(statusGoalSection(detail.goals));
    statusPanelBody.append(statusSystemSection(detail.system, detail.components));
    if (detail.components.length) statusPanelBody.append(statusComponentSection(detail.components));
    statusPanelBody.append(statusLegendSection());
  }
  fitStatusPanel();
}

function onDesignEvaluated(event) {
  lastStatusDetail = event.detail;
  if (!statusPanelContent.hidden) renderStatusPanel(lastStatusDetail);
}

function watchDeployStage() {
  const stage = document.querySelector('#step-count');
  if (!stage || typeof MutationObserver !== 'function') return;
  new MutationObserver(() => {
    if (!statusPanelContent.hidden) renderStatusBadges(lastStatusDetail);
  }).observe(stage, { childList: true, characterData: true, subtree: true });
}

function buildStatusPanel() {
  statusPanelToggle.type = 'button';
  statusPanelToggle.className = 'status-panel-toggle';
  statusPanelToggle.setAttribute('aria-controls', 'status-panel-content');
  const chevron = statusPanelNode('span', 'status-panel-chevron');
  chevron.setAttribute('aria-hidden', 'true');
  statusPanelToggle.append(statusPanelNode('span', 'status-panel-title'), chevron);
  statusPanelBadges.className = 'status-panel-badges';
  statusPanelBadges.setAttribute('aria-live', 'polite');
  statusPanelBadges.setAttribute('aria-atomic', 'true');
  goalsBadge.className = 'status-badge';
  goalsBadge.dataset.state = 'met';
  goalsBadge.hidden = true;
  loadBadge.className = 'status-badge';
  loadBadge.dataset.state = 'incomplete';
  loadBadge.textContent = 'Incomplete';
  statusPanelBadges.append(goalsBadge, loadBadge);
  statusPanelBody.className = 'status-panel-body';
  statusPanelContent.id = 'status-panel-content';
  statusPanelContent.className = 'status-panel-content';
  statusPanelContent.append(statusPanelBadges, statusPanelBody);
  statusPanel.append(statusPanelToggle, statusPanelContent);
  setStatusPanelExpanded(false);
  statusPanel.hidden = false;
  statusPanelToggle.addEventListener('click', () => setStatusPanelExpanded(statusPanelContent.hidden));
  window.addEventListener('resize', fitStatusPanel);
  const palette = document.querySelector('#palette');
  if (palette) palette.addEventListener('toggle', fitStatusPanel);
  fitStatusPanel();
  watchDeployStage();
}

if (statusPanel) {
  buildStatusPanel();
  document.addEventListener('design-evaluated', onDesignEvaluated);
}

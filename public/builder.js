const problemId = new URLSearchParams(location.search).get('id');
const builderProblem = problems.find(problem => problem.id === problemId);
const board = document.querySelector('#board');
const tray = document.querySelector('#tray');
const lines = document.querySelector('#connection-lines');
const linkList = document.querySelector('#link-list');
const feedback = document.querySelector('#feedback');
const deployButton = document.querySelector('#deploy');
const deployLabel = document.querySelector('#deploy-label');
const removeConnectionButton = document.querySelector('#remove-connection');
const palette = document.querySelector('#palette');
const lessonPanel = document.querySelector('#lesson-panel');
const settingsPanel = document.querySelector('#settings');
const status = document.querySelector('#status');
const statusCard = document.querySelector('#status-card');
const errorHeading = document.querySelector('#error-heading');
const count = document.querySelector('#step-count');
const result = document.querySelector('#result');
const narrowScreen = window.matchMedia('(max-width: 700px)');
const types = builderProblem ? builderProblem.components.allowed : [];
const requiredLinks = builderProblem ? builderProblem.requiredLinks : [];
const stepDurationMs = 1800;
const readyText = 'Deploy your design to run the checks.';
const edges = ['top', 'right', 'bottom', 'left'];
const normals = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const positions = {};
const links = [];
const settingRecords = new Map();
let selected = null;
let source = null;
let running = false;
let timer = null;
let runVersion = 0;
let drag = null;
let wireDrag = null;
let activeLink = null;
let pulseLink = null;
let selectedLink = null;
let pulseTimer = null;
let continueLink = null;
let deploymentState = 'preview';

function setDeploymentState(state) {
  deploymentState = state;
  document.dispatchEvent(new CustomEvent('deployment-state-changed', { detail: state }));
}

function showBoardOutcome(message, state) {
  const outcome = document.querySelector('#board-outcome');
  outcome.textContent = message;
  outcome.dataset.state = state;
  outcome.hidden = false;
}

function label(type) { return componentDefinitions[type].label; }

function say(message) { feedback.textContent = message; }

function clamp(value) { return Math.max(0, Math.min(1, value)); }

function blockFor(type) { return board.querySelector(`.placed[data-type="${type}"]`); }

function startBuilder() {
  document.title = `${builderProblem.title} · System Design Lab`;
  renderHeader();
  renderSettings();
  updateTray();
  updateLinks();
  placeStartComponents();
  wirePanels();
  wireBoard();
  wireActions();
  status.textContent = readyText;
  reevaluateDesign();
}

function showMissingProblem() {
  document.querySelector('main').innerHTML = '<p>Problem not found. <a href="./">Return to the field guide</a>.</p>';
}

function renderHeader() {
  const navigation = problemNavigation(builderProblem);
  document.querySelector('.lesson-panel .eyebrow').textContent = navigation.heading;
  document.querySelector('#problem-tags').textContent = builderProblem.tags.join(' · ');
  document.querySelector('#lesson-title').textContent = builderProblem.title;
  document.querySelector('#mission').textContent = `${builderProblem.lesson.brief} ${builderProblem.lesson.task}`;
  continueLink = document.createElement('a');
  continueLink.className = 'continue';
  continueLink.href = navigation.href;
  continueLink.textContent = `${navigation.label} →`;
}

function settingKey(entry) { return `${entry.type}.${entry.id}`; }

function definitionOf(entry) { return componentDefinitions[entry.type].settings[entry.id]; }

function rangeOf(entry, definition) {
  return {
    min: entry.min === undefined ? definition.min : entry.min,
    max: entry.max === undefined ? definition.max : entry.max
  };
}

function optionsOf(entry, definition) {
  return entry.options === undefined ? definition.options : entry.options;
}

function startValueOf(entry, definition) {
  if (entry.value !== undefined) return entry.value;
  const options = optionsOf(entry, definition);
  const { min, max } = rangeOf(entry, definition);
  const fits = value => options ? options.includes(value) : value >= min && value <= max;
  if (entry.default !== undefined && fits(entry.default)) return entry.default;
  if (definition.default !== undefined && fits(definition.default)) return definition.default;
  return options ? options[0] : min;
}

function renderSettings() {
  settingsPanel.replaceChildren();
  for (const entry of builderProblem.settings || []) {
    const definition = definitionOf(entry);
    const start = startValueOf(entry, definition);
    const input = entry.value === undefined ? createSettingInput(entry, definition, start) : null;
    const record = { entry, definition, start, input };
    settingRecords.set(settingKey(entry), record);
    if (input) { record.row = settingRow(record); settingsPanel.append(record.row); }
  }
  updateSettingStates();
}

function createSettingInput(entry, definition, start) {
  const input = document.createElement(definition.kind === 'select' ? 'select' : 'input');
  input.className = 'setting-control';
  if (definition.kind === 'select') {
    for (const option of optionsOf(entry, definition)) input.add(new Option(String(option), String(option)));
    input.addEventListener('change', onSettingChange);
  } else {
    const { min, max } = rangeOf(entry, definition);
    input.type = 'number';
    input.step = String(definition.step === undefined ? 1 : definition.step);
    input.min = String(min);
    input.max = String(max);
    input.required = true;
    input.addEventListener('input', onSettingChange);
    input.addEventListener('change', () => normalizeNumber(input, entry, definition));
  }
  input.value = String(start);
  return input;
}

function settingRow(record) {
  const row = document.createElement('label');
  row.className = 'setting';
  const name = document.createElement('strong');
  name.textContent = record.definition.unit ? `${record.definition.label} (${record.definition.unit})` : record.definition.label;
  row.append(name, record.input);
  if (record.definition.kind === 'number') {
    const { min, max } = rangeOf(record.entry, record.definition);
    const hint = document.createElement('small');
    hint.textContent = `${min} to ${max}`;
    hint.setAttribute('aria-live', 'polite');
    record.hint = hint;
    row.append(hint);
  }
  return row;
}

function updateSettingStates() {
  for (const record of settingRecords.values()) {
    if (record.input) record.row.hidden = !positions[record.entry.type];
  }
}

function normalizeNumber(input, entry, definition) {
  const record = settingRecords.get(settingKey(entry));
  const { min, max } = rangeOf(entry, definition);
  const raw = input.value;
  if (raw !== '' && Number.isFinite(Number(raw)) && (Number(raw) < min || Number(raw) > max)) {
    input.value = String(Math.max(min, Math.min(max, Number(raw))));
    record.hint.textContent = `Allowed range ${min} to ${max}; adjusted to ${input.value}.`;
    onSettingChange();
  } else {
    record.hint.textContent = raw === '' ? `Enter a value from ${min} to ${max}.` : `${min} to ${max}`;
  }
}

function onSettingChange() {
  resetRun();
  reevaluateDesign();
}

function controlValue(record) {
  if (!record.input) return record.start;
  const value = Number(record.input.value);
  return record.input.validity.valid ? value : record.start;
}

function settingValuesOf(type) {
  const values = {};
  for (const [id, definition] of Object.entries(componentDefinitions[type].settings)) values[id] = definition.default;
  for (const record of settingRecords.values()) {
    if (record.entry.type === type) values[record.entry.id] = controlValue(record);
  }
  return values;
}

function designSnapshot() {
  return {
    components: types.filter(type => positions[type]).map(type => ({ id: type, type, settings: settingValuesOf(type) })),
    links: links.map(link => ({ from: link.from, to: link.to })),
    traffic: builderProblem.traffic
  };
}

function reevaluateDesign() {
  const evaluated = evaluate(designSnapshot(), builderProblem);
  const outcome = evaluated.system.status === 'invalid' ? evaluated : (validateDesign() || validateSettings() ? null : evaluated);
  window.lastDesignResult = outcome;
  document.dispatchEvent(new CustomEvent('design-evaluated', { detail: outcome }));
  return outcome;
}

function placeStartComponents() {
  const startTypes = builderProblem.components.start || [];
  startTypes.forEach((type, index) => {
    const x = board.clientWidth * (index + 1) / (startTypes.length + 1);
    place(type, x, board.clientHeight * 0.34, false);
  });
}

function resetRun() {
  runVersion += 1;
  window.clearTimeout(timer);
  running = false;
  deployButton.setAttribute('aria-disabled', 'false');
  deployLabel.textContent = 'Deploy design';
  result.hidden = true;
  result.replaceChildren();
  document.querySelector('#board-outcome').hidden = true;
  setDeploymentState('preview');
  count.textContent = 'READY';
  statusCard.classList.remove('has-error');
  errorHeading.hidden = true;
  status.textContent = readyText;
  highlight();
}

function resetSettings() {
  for (const record of settingRecords.values()) {
    if (record.input) { record.input.value = String(record.start); if (record.hint) { const { min, max } = rangeOf(record.entry, record.definition); record.hint.textContent = `${min} to ${max}`; } }
  }
  updateSettingStates();
}

function resetBoard() {
  resetRun();
  for (const type of Object.keys(positions)) delete positions[type];
  links.length = 0;
  clearConnectionSelection();
  selected = null;
  cancelConnection();
  drag = null;
  board.querySelectorAll('.placed').forEach(block => block.remove());
  resetSettings();
  updateTray();
  placeStartComponents();
  updateLinks();
  reevaluateDesign();
  say('Board reset. Choose a block to begin.');
}

function updateTray() {
  document.querySelector('#empty-board-hint').hidden = Object.keys(positions).length > 0;
  tray.replaceChildren();
  for (const type of types) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.type = type;
    button.setAttribute('aria-label', label(type));
    button.append(createComponent(type));
    button.disabled = Boolean(positions[type]);
    button.setAttribute('aria-pressed', String(selected === type));
    button.addEventListener('click', () => selectType(type));
    tray.append(button);
  }
}

function selectType(type) {
  if (running) return;
  selected = type;
  cancelConnection();
  updateTray();
  if (narrowScreen.matches) { palette.open = false; board.focus(); }
  else tray.querySelector(`[data-type="${type}"]`).focus();
  say(`${label(type)} selected. Choose a place on the board.`);
}

function updateMode(destination = null) {
  board.querySelectorAll('.placed').forEach(block => {
    block.classList.toggle('source', Boolean(source && block.dataset.type === source.type));
    block.classList.toggle('destination', Boolean(destination && block.dataset.type === destination && validDestination(destination)));
  });
}

function cancelConnection() {
  source = null;
  wireDrag = null;
  updateMode();
  drawLinks();
}

function positionBlock(type) {
  const block = blockFor(type);
  if (!block) return;
  const maxX = Math.max(0, board.clientWidth - block.offsetWidth);
  const maxY = Math.max(0, board.clientHeight - block.offsetHeight);
  block.style.left = `${positions[type].x * maxX}px`;
  block.style.top = `${positions[type].y * maxY}px`;
}

function edgePoint(block, edge, role = 'output') {
  const x = block.offsetLeft, y = block.offsetTop, w = block.offsetWidth, h = block.offsetHeight;
  const offset = role === 'output' ? 12 : -12;
  return { top: { x: x + w / 2 + offset, y }, right: { x: x + w, y: y + h / 2 + offset }, bottom: { x: x + w / 2 + offset, y: y + h }, left: { x, y: y + h / 2 + offset } }[edge];
}

function nearestEdge(block, point) {
  return edges.reduce((best, edge) => {
    const p = edgePoint(block, edge);
    const distance = Math.hypot(p.x - point.x, p.y - point.y);
    return distance < best.distance ? { edge, distance } : best;
  }, { edge: 'top', distance: Infinity }).edge;
}

function curve(a, b, fromEdge, toEdge, link) {
  if (!link) {
    const distance = Math.max(35, Math.min(140, Math.hypot(b.x - a.x, b.y - a.y) * 0.45));
    const from = normals[fromEdge], to = normals[toEdge];
    return `M ${a.x} ${a.y} C ${a.x + from[0] * distance} ${a.y + from[1] * distance}, ${b.x + to[0] * distance} ${b.y + to[1] * distance}, ${b.x} ${b.y}`;
  }
  const pad = 18;
  const start = { x: a.x + normals[fromEdge][0] * pad, y: a.y + normals[fromEdge][1] * pad };
  const end = { x: b.x + normals[toEdge][0] * pad, y: b.y + normals[toEdge][1] * pad };
  const obstacles = [...board.querySelectorAll('.placed')].map(block => ({
    left: block.offsetLeft - 10, right: block.offsetLeft + block.offsetWidth + 10,
    top: block.offsetTop - 10, bottom: block.offsetTop + block.offsetHeight + 10
  }));
  const xs = [...new Set([start.x, end.x, ...obstacles.flatMap(r => [r.left, r.right])])].sort((x, y) => x - y);
  const ys = [...new Set([start.y, end.y, ...obstacles.flatMap(r => [r.top, r.bottom])])].sort((x, y) => x - y);
  const points = xs.flatMap(x => ys.map(y => ({ x, y }))).filter(p =>
    p.x >= 0 && p.x <= board.clientWidth && p.y >= 0 && p.y <= board.clientHeight &&
    !obstacles.some(r => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom));
  const clear = (p, q) => !obstacles.some(r => p.x === q.x
    ? p.x > r.left && p.x < r.right && Math.max(p.y, q.y) > r.top && Math.min(p.y, q.y) < r.bottom
    : p.y > r.top && p.y < r.bottom && Math.max(p.x, q.x) > r.left && Math.min(p.x, q.x) < r.right);
  const first = points.findIndex(p => p.x === start.x && p.y === start.y);
  const last = points.findIndex(p => p.x === end.x && p.y === end.y);
  if (first < 0 || last < 0) return curve(a, b, fromEdge, toEdge);
  const distances = points.map(() => Infinity), previous = points.map(() => -1), visited = new Set();
  distances[first] = 0;
  while (visited.size < points.length) {
    let current = -1;
    for (let i = 0; i < points.length; i++) if (!visited.has(i) && (current < 0 || distances[i] < distances[current])) current = i;
    if (current < 0 || !Number.isFinite(distances[current]) || current === last) break;
    visited.add(current);
    points.forEach((point, i) => {
      if (visited.has(i) || (point.x !== points[current].x && point.y !== points[current].y) || !clear(point, points[current])) return;
      const distance = distances[current] + Math.abs(point.x - points[current].x) + Math.abs(point.y - points[current].y);
      if (distance < distances[i]) { distances[i] = distance; previous[i] = current; }
    });
  }
  if (!Number.isFinite(distances[last])) return curve(a, b, fromEdge, toEdge);
  const route = [];
  for (let i = last; i !== -1; i = previous[i]) route.unshift(points[i]);
  return `M ${a.x} ${a.y} ${route.map(p => `L ${p.x} ${p.y}`).join(' ')} L ${b.x} ${b.y}`;
}

function addPath(a, b, fromEdge, toEdge, className, link) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', curve(a, b, fromEdge, toEdge, link));
  path.setAttribute('class', className);
  if (link) { path.dataset.from = link.from; path.dataset.to = link.to; }
  lines.append(path);
}

function drawLinks() {
  lines.replaceChildren();
  links.forEach(link => {
    const from = blockFor(link.from), to = blockFor(link.to);
    if (!from || !to) return;
    const active = activeLink && activeLink.from === link.from && activeLink.to === link.to;
    const pulse = pulseLink === link;
    const a = edgePoint(from, link.fromEdge), b = edgePoint(to, link.toEdge, 'input');
    addPath(a, b, link.fromEdge, link.toEdge, `connection${active ? ' active' : ''}${pulse ? ' pulse' : ''}${selectedLink === link ? ' selected' : ''}`, link);
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hit.setAttribute('d', curve(a, b, link.fromEdge, link.toEdge, link));
    hit.setAttribute('class', 'connection-hit');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', `Select ${label(link.from)} to ${label(link.to)} connection`);
    hit.setAttribute('aria-pressed', String(selectedLink === link));
    hit.addEventListener('click', event => { event.stopPropagation(); selectConnection(link); });
    hit.addEventListener('keydown', event => {
      if (!['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      selectConnection(link, true);
    });
    lines.append(hit);
  });
  if (source && wireDrag && wireDrag.point) {
    const from = blockFor(source.type);
    if (from) {
      const target = wireDrag.target && blockFor(wireDrag.target);
      const toEdge = target ? nearestEdge(target, wireDrag.point) : 'left';
      const end = target && validDestination(wireDrag.target) ? edgePoint(target, toEdge, 'input') : wireDrag.point;
      addPath(edgePoint(from, source.edge), end, source.edge, toEdge, 'connection preview');
    }
  }
}

function selectConnection(link, focus = false) {
  if (running || source || wireDrag) return;
  selectedLink = link;
  removeConnectionButton.hidden = false;
  removeConnectionButton.setAttribute('aria-label', `Remove ${label(link.from)} to ${label(link.to)} connection`);
  drawLinks();
  if (focus) {
    const index = links.indexOf(link);
    lines.querySelectorAll('.connection-hit')[index]?.focus();
  }
  say(`Selected ${label(link.from)} → ${label(link.to)}. Use Remove connection to delete it.`);
}

function clearConnectionSelection() {
  selectedLink = null;
  removeConnectionButton.hidden = true;
}

function updateLinks() {
  linkList.replaceChildren();
  if (!links.length) {
    const item = document.createElement('li');
    item.textContent = 'None yet.';
    linkList.append(item);
  }
  links.forEach(link => {
    const item = document.createElement('li');
    item.textContent = `${label(link.from)} → ${label(link.to)}`;
    linkList.append(item);
  });
  drawLinks();
}

function move(type, x, y) {
  const block = blockFor(type);
  const maxX = Math.max(0, board.clientWidth - block.offsetWidth);
  const maxY = Math.max(0, board.clientHeight - block.offsetHeight);
  positions[type] = { x: maxX ? clamp(x / maxX) : 0, y: maxY ? clamp(y / maxY) : 0 };
  positionBlock(type);
  drawLinks();
}

function validDestination(type) {
  return source && source.type !== type && !links.some(link => link.from === source.type && link.to === type);
}

function beginConnection(type, edge) {
  if (running) return;
  selected = null;
  source = { type, edge };
  updateTray();
  updateMode();
  say(`${label(type)} is the source. Choose a destination block or edge. Press Escape to cancel.`);
}

function finishConnection(type, edge) {
  if (!source || running) return;
  if (!validDestination(type)) {
    say(source.type === type ? 'A block cannot connect to itself. Choose a different destination.' : `${label(source.type)} → ${label(type)} already exists. Choose another destination.`);
    return;
  }
  resetRun();
  const link = { from: source.type, to: type, fromEdge: source.edge, toEdge: edge };
  links.push(link);
  pulseLink = link;
  window.clearTimeout(pulseTimer);
  pulseTimer = window.setTimeout(() => { pulseLink = null; lines.querySelectorAll('.pulse').forEach(path => path.classList.remove('pulse')); }, 900);
  say(`Connected ${label(link.from)} → ${label(link.to)}.`);
  source = null;
  wireDrag = null;
  updateMode();
  updateLinks();
  reevaluateDesign();
}

function boardPoint(event) {
  const rect = board.getBoundingClientRect();
  return { x: event.clientX - rect.left - board.clientLeft, y: event.clientY - rect.top - board.clientTop };
}

function targetAt(event) {
  const element = document.elementFromPoint(event.clientX, event.clientY);
  const block = element && element.closest('.placed');
  return block && board.contains(block) ? block : null;
}

function place(type, x, y, focus = true) {
  resetRun();
  const block = document.createElement('div');
  block.className = 'placed';
  block.dataset.type = type;
  const body = document.createElement('button');
  body.type = 'button';
  body.className = 'block-body';
  body.setAttribute('aria-label', `${label(type)}. Drag or use arrow keys to move. Activate as a connection destination.`);
  body.append(createComponent(type));
  block.append(body);
  edges.forEach(edge => ['input', 'output'].forEach(role => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `edge-dot edge-${edge} edge-${role}`;
    dot.setAttribute('aria-label', `${label(type)} ${edge} ${role} connector`);
    dot.addEventListener('click', event => {
      event.stopPropagation();
      if (dot.dataset.suppressClick) { delete dot.dataset.suppressClick; return; }
      if (running) return;
      if (source && role === 'input') finishConnection(type, edge); else if (!source && role === 'output') beginConnection(type, edge); else say(source ? 'Choose an input connector or destination block.' : 'Choose an output connector to start.');
    });
    dot.addEventListener('pointerdown', event => {
      if (running || event.button !== 0 || source || role !== 'output') return;
      event.stopPropagation();
      wireDrag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false, dot };
      dot.setPointerCapture(event.pointerId);
    });
    dot.addEventListener('pointermove', event => {
      if (!wireDrag || wireDrag.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - wireDrag.x, event.clientY - wireDrag.y) > 4) {
        if (!wireDrag.moved) beginConnection(type, edge);
        wireDrag.moved = true;
        wireDrag.point = boardPoint(event);
        const target = targetAt(event);
        wireDrag.target = target && target.dataset.type;
        updateMode(wireDrag.target);
        drawLinks();
      }
    });
    dot.addEventListener('pointerup', event => {
      if (!wireDrag || wireDrag.pointerId !== event.pointerId) {
        if (dot.dataset.suppressClick) window.setTimeout(() => { delete dot.dataset.suppressClick; }, 0);
        return;
      }
      if (wireDrag.moved) {
        dot.dataset.suppressClick = 'true';
        window.setTimeout(() => { delete dot.dataset.suppressClick; }, 0);
        const target = targetAt(event);
        if (target && validDestination(target.dataset.type)) finishConnection(target.dataset.type, nearestEdge(target, boardPoint(event)));
        else { cancelConnection(); say('Connection cancelled.'); }
      } else wireDrag = null;
    });
    dot.addEventListener('pointercancel', () => { cancelConnection(); say('Connection cancelled.'); });
    block.append(dot);
  }));
  if (!(builderProblem.components.start || []).includes(type)) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-block';
    remove.textContent = '×';
    remove.title = `Remove ${label(type)}`;
    remove.setAttribute('aria-label', remove.title);
    remove.addEventListener('click', () => removeBlock(type));
    block.append(remove);
  }
  board.append(block);
  positions[type] = { x: 0, y: 0 };
  move(type, x - block.offsetWidth / 2, y - block.offsetHeight / 2);
  body.addEventListener('click', () => {
    if (drag && drag.moved) return;
    if (source) finishConnection(type, nearestEdge(block, edgePoint(blockFor(source.type), source.edge)));
  });
  body.addEventListener('keydown', event => {
    if (running || source) return;
    const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (!delta) return;
    event.preventDefault();
    resetRun();
    reevaluateDesign();
    move(type, block.offsetLeft + delta[0], block.offsetTop + delta[1]);
    say(`${label(type)} moved.`);
  });
  body.addEventListener('pointerdown', event => {
    if (running || source || event.button !== 0) return;
    drag = { type, x: event.clientX, y: event.clientY, left: block.offsetLeft, top: block.offsetTop, moved: false };
    body.setPointerCapture(event.pointerId);
  });
  body.addEventListener('pointermove', event => {
    if (!drag || drag.type !== type) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (drag.moved) { if (!drag.reset) { resetRun(); reevaluateDesign(); drag.reset = true; } move(type, drag.left + dx, drag.top + dy); }
  });
  body.addEventListener('pointerup', () => {
    if (drag && drag.moved) say(`${label(type)} moved.`);
    window.setTimeout(() => { drag = null; }, 0);
  });
  body.addEventListener('pointercancel', () => { drag = null; });
  block.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const edge = nearestEdge(block, boardPoint(event));
    block.querySelectorAll('.edge-dot').forEach(dot => dot.classList.toggle('near', dot.classList.contains(`edge-${edge}`)));
  });
  block.addEventListener('pointerenter', () => { if (source && !wireDrag) updateMode(type); });
  block.addEventListener('pointerleave', () => {
    block.querySelectorAll('.edge-dot').forEach(dot => dot.classList.remove('near'));
    if (source && !wireDrag) updateMode();
  });
  selected = null;
  updateTray();
  updateSettingStates();
  reevaluateDesign();
  say(`${label(type)} placed. Move it or choose another block.`);
  if (focus) body.focus();
}

function removeBlock(type) {
  if (running) return;
  resetRun();
  cancelConnection();
  clearConnectionSelection();
  for (let i = links.length - 1; i >= 0; i--) {
    if (links[i].from === type || links[i].to === type) links.splice(i, 1);
  }
  delete positions[type];
  blockFor(type).remove();
  updateTray();
  updateSettingStates();
  updateLinks();
  reevaluateDesign();
  tray.querySelector(`[data-type="${type}"]`)?.focus();
  say(`${label(type)} removed, along with its connections.`);
}

function onBoardClick(event) {
  if (event.target !== board || running) return;
  if (source) { cancelConnection(); say('Connection cancelled.'); return; }
  if (!selected) return;
  const point = boardPoint(event);
  place(selected, point.x, point.y);
}

function onBoardKeydown(event) {
  if (event.target !== board || !selected || running || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  const width = narrowScreen.matches ? 100 : 150;
  const height = narrowScreen.matches ? 125 : 170;
  const candidates = [];
  for (let y = height / 2 + 110; y <= board.clientHeight - height / 2; y += height + 20) {
    for (let x = width / 2 + 16; x <= board.clientWidth - width / 2; x += width + 20) candidates.push({ x, y });
  }
  candidates.sort((a, b) => Math.abs(a.x - board.clientWidth / 2) - Math.abs(b.x - board.clientWidth / 2));
  const point = candidates.find(candidate => {
    const rect = board.getBoundingClientRect();
    const corners = [[-width / 2, -height / 2], [width / 2, -height / 2], [-width / 2, height / 2], [width / 2, height / 2], [0, 0]];
    return corners.every(([dx, dy]) => document.elementFromPoint(rect.left + candidate.x + dx, rect.top + candidate.y + dy) === board) &&
      types.every(type => {
        const block = blockFor(type);
        return !block || Math.abs(candidate.x - (block.offsetLeft + block.offsetWidth / 2)) >= width + 10 || Math.abs(candidate.y - (block.offsetTop + block.offsetHeight / 2)) >= height + 10;
      });
  });
  if (point) place(selected, point.x, point.y);
  else say('No clear space found. Close a panel or move a block, then try again.');
}

function onEscape(event) {
  if (event.key !== 'Escape' || (!source && !wireDrag)) return;
  if (wireDrag) wireDrag.dot.dataset.suppressClick = 'true';
  cancelConnection();
  say('Connection cancelled.');
}

function onResize() {
  types.filter(type => positions[type]).forEach(positionBlock);
  drawLinks();
}

function wirePanels() {
  if (narrowScreen.matches) { palette.open = false; lessonPanel.open = false; }
  palette.addEventListener('toggle', () => { if (narrowScreen.matches && palette.open) lessonPanel.open = false; });
  lessonPanel.addEventListener('toggle', () => { if (narrowScreen.matches && lessonPanel.open) palette.open = false; });
}

function wireBoard() {
  board.addEventListener('click', onBoardClick);
  board.addEventListener('keydown', onBoardKeydown);
  document.addEventListener('keydown', onEscape);
  window.addEventListener('resize', onResize);
}

function wireActions() {
  document.querySelector('#reset').addEventListener('click', resetBoard);
  document.querySelector('#undo').addEventListener('click', undoLink);
  removeConnectionButton.addEventListener('click', removeSelectedLink);
  deployButton.addEventListener('click', deploy);
}

function undoLink() {
  if (running) return;
  const removed = links.pop();
  clearConnectionSelection();
  if (removed) resetRun();
  cancelConnection();
  updateLinks();
  reevaluateDesign();
  say(removed ? `Removed ${label(removed.from)} → ${label(removed.to)}.` : 'There is no connection to undo.');
}

function removeSelectedLink() {
  if (running || !selectedLink) return;
  const index = links.indexOf(selectedLink);
  clearConnectionSelection();
  if (index < 0) return;
  const removed = links.splice(index, 1)[0];
  cancelConnection();
  resetRun();
  updateLinks();
  reevaluateDesign();
  document.querySelector('#undo').focus();
  say(`Removed ${label(removed.from)} → ${label(removed.to)}.`);
}

function linkMatches(first, second) {
  return first.from === second.from && first.to === second.to;
}

function linkLabel(link) {
  return `${label(link.from)} → ${label(link.to)}`;
}

function designMissingParts() {
  return {
    blocks: types.filter(type => !positions[type]).map(label),
    links: requiredLinks.filter(expected => !links.some(link => linkMatches(link, expected))).map(linkLabel)
  };
}

function designExtraLinks() {
  if (builderProblem.allowExtraLinks !== false) return [];
  return links.filter(link => !requiredLinks.some(expected => linkMatches(link, expected))).map(linkLabel);
}

function validateDesign() {
  const missing = designMissingParts();
  if (missing.blocks.length || missing.links.length) {
    return 'Some blocks or connections are missing. Use Show hint to see what is missing.';
  }
  if (designExtraLinks().length) return 'The path has extra connections. Use Show hint for details.';
  return '';
}

function validateSettings() {
  for (const record of settingRecords.values()) {
    if (!record.input || !positions[record.entry.type] || record.input.validity.valid) continue;
    const { min, max } = rangeOf(record.entry, record.definition);
    const unit = record.definition.unit ? ` ${record.definition.unit}` : '';
    return `Set ${record.definition.label} to a value from ${min} to ${max}${unit}.`;
  }
  return '';
}

function highlight(activeType, from, to) {
  activeLink = from && to ? { from, to } : null;
  board.querySelectorAll('.placed').forEach(block => block.querySelector('.component').classList.toggle('active', block.dataset.type === activeType));
  lines.querySelectorAll('.connection:not(.preview)').forEach(line => line.classList.toggle('active', line.dataset.from === from && line.dataset.to === to));
}

function deploy() {
  if (wireDrag) wireDrag.dot.dataset.suppressClick = 'true';
  drag = null;
  resetRun();
  cancelConnection();
  selected = null;
  updateTray();
  setDeploymentState('deployed');
  const outcome = reevaluateDesign();
  if (outcome && outcome.system.status === 'invalid') { showFailure(outcome); return; }
  const error = validateDesign() || validateSettings();
  if (error) { showDesignError(error); return; }
  if (outcome.pass) playSteps();
  else showFailure(outcome);
}

function showDesignError(message) {
  lessonPanel.open = true;
  count.textContent = 'NEEDS CHANGES';
  statusCard.classList.add('has-error');
  errorHeading.hidden = false;
  status.textContent = message;
  showBoardOutcome(`Deploy failed: ${message}`, 'fail');
  statusCard.scrollIntoView({ block: 'nearest' });
}

function showFailure(outcome) {
  const messages = [builderProblem.resultText.fail, ...outcome.goals.filter(goal => !goal.pass).map(goal => goal.message)];
  if (outcome.system.status === 'invalid') messages.push(...outcome.messages);
  else if (outcome.messages.length) messages.push('Use Show hint for details.');
  lessonPanel.open = true;
  count.textContent = 'NEEDS CHANGES';
  statusCard.classList.add('has-error');
  errorHeading.hidden = false;
  status.textContent = messages.filter(Boolean).join(' ');
  showBoardOutcome(`Deploy failed: ${status.textContent}`, 'fail');
  statusCard.scrollIntoView({ block: 'nearest' });
  say('The design did not pass. Read the mission brief for the result.');
}

function playSteps() {
  const steps = builderProblem.steps || [];
  running = true;
  const version = runVersion;
  let index = 0;
  const advance = () => {
    if (version !== runVersion) return;
    const step = steps[index];
    if (!step) { finishRun(); return; }
    highlight(step.active, step.from, step.to);
    count.textContent = `STEP ${index + 1} / ${steps.length}`;
    status.textContent = step.text;
    if (!lessonPanel.open) say(step.text);
    index += 1;
    timer = window.setTimeout(advance, stepDurationMs);
  };
  count.textContent = 'RUNNING';
  say('Design valid. Playing the steps; deploy again to restart or reset at any time.');
  advance();
}

function finishRun() {
  highlight();
  count.textContent = 'COMPLETE';
  status.textContent = 'Every goal passed. Read the result below.';
  const tag = document.createElement('span');
  tag.textContent = 'DEPLOYED';
  const message = document.createElement('strong');
  message.textContent = builderProblem.resultText.pass;
  result.replaceChildren(tag, message, continueLink);
  result.hidden = false;
  showBoardOutcome(`Deployed: ${builderProblem.resultText.pass}`, 'pass');
  lessonPanel.open = true;
  result.scrollIntoView({ block: 'nearest' });
  say('The design passed. Open the mission brief for the result.');
  deployLabel.textContent = 'Deploy again';
  deployButton.setAttribute('aria-disabled', 'false');
  running = false;
}

if (builderProblem) startBuilder();
else showMissingProblem();

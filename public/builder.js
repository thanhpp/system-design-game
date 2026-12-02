const problemId = new URLSearchParams(location.search).get('id');
const builderProblem = problems.find(problem => problem.id === problemId);
if (!builderProblem) {
  document.querySelector('main').innerHTML = '<p>Problem not found. <a href="./">Return to the field guide</a>.</p>';
} else {
const scenario = builderProblem.experiment;
const setting = scenario?.setting;
const settingPanel = document.querySelector('.setting');
let settingInput = document.querySelector('#setting-value');
document.title = `${builderProblem.title} · System Design Lab`;
if (scenario) {
  document.querySelector('#mission').textContent = scenario.brief + ` Place the components. Connect the path and configure the ${componentDefinitions[setting.type].label} before deployment.`;
  settingPanel.hidden = Boolean(setting.options);
  document.querySelector('#setting-label').textContent = setting.label;
  if (setting.options) {
    const select = document.createElement('select');
    select.id = settingInput.id;
    select.required = true;
    for (const value of setting.options) select.add(new Option(String(value), String(value)));
    settingInput.replaceWith(select);
    settingInput = select;
  } else {
    settingInput.min = setting.min;
    settingInput.max = setting.max;
  }
  settingInput.value = setting.initial;
  document.querySelector('#setting-help').textContent = setting.options ? 'Deploy the design to check this setting.' : `Place the ${componentDefinitions[setting.type].label} to edit this value (${setting.min}–${setting.max}).`;
  document.querySelectorAll('#result > :not(a)').forEach(node => node.remove());
  settingInput.addEventListener(setting.options ? 'change' : 'input', resetJourney);
}
const navigation = problemNavigation(builderProblem);
document.querySelector('.lesson-panel .eyebrow').textContent = navigation.heading;
document.querySelector('#problem-tags').textContent = builderProblem.tags.join(' · ');
document.querySelector('#lesson-title').textContent = builderProblem.title;
const continueLink = document.querySelector('.continue');
continueLink.href = navigation.href;
continueLink.textContent = navigation.label + ' →';
const board = document.querySelector('#board');
const tray = document.querySelector('#tray');
const lines = document.querySelector('#connection-lines');
const linkList = document.querySelector('#link-list');
const feedback = document.querySelector('#feedback');
const deployButton = document.querySelector('#deploy');
const removeConnectionButton = document.querySelector('#remove-connection');
const deployLabel = document.querySelector('#deploy-label');
const palette = document.querySelector('#palette');
const lessonPanel = document.querySelector('#lesson-panel');
const narrowScreen = window.matchMedia('(max-width: 700px)');
if (narrowScreen.matches) { palette.open = false; lessonPanel.open = false; }
palette.addEventListener('toggle', () => { if (narrowScreen.matches && palette.open) lessonPanel.open = false; });
lessonPanel.addEventListener('toggle', () => { if (narrowScreen.matches && lessonPanel.open) palette.open = false; });
const status = document.querySelector('#status');
const statusCard = document.querySelector('#status-card');
const errorHeading = document.querySelector('#error-heading');
const count = document.querySelector('#step-count');
const result = document.querySelector('#result');
const types = scenario?.path ?? ['user', 'server', 'database'];
const edges = ['top', 'right', 'bottom', 'left'];
const normals = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const positions = {};
const links = [];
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

const label = type => componentDefinitions[type].label;
const say = message => { feedback.textContent = message; };
const clamp = value => Math.max(0, Math.min(1, value));
const blockFor = type => board.querySelector(`.placed[data-type="${type}"]`);

function updateTray() {
  if (setting) settingInput.disabled = !positions[setting.type];
  tray.replaceChildren();
  types.forEach(type => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.type = type;
    button.setAttribute('aria-label', label(type));
    button.append(createComponent(type));
    button.disabled = Boolean(positions[type]);
    button.setAttribute('aria-pressed', String(selected === type));
    button.addEventListener('click', () => {
      if (running) return;
      selected = type;
      cancelConnection();
      updateTray();
      if (narrowScreen.matches) { palette.open = false; board.focus(); }
      else tray.querySelector(`[data-type="${type}"]`).focus();
      say(`${label(type)} selected. Choose a place on the board.`);
    });
    tray.append(button);
  });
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

function edgePoint(block, edge) {
  const x = block.offsetLeft, y = block.offsetTop, w = block.offsetWidth, h = block.offsetHeight;
  return { top: { x: x + w / 2, y }, right: { x: x + w, y: y + h / 2 }, bottom: { x: x + w / 2, y: y + h }, left: { x, y: y + h / 2 } }[edge];
}
function nearestEdge(block, point) {
  return edges.reduce((best, edge) => {
    const p = edgePoint(block, edge);
    const distance = Math.hypot(p.x - point.x, p.y - point.y);
    return distance < best.distance ? { edge, distance } : best;
  }, { edge: 'top', distance: Infinity }).edge;
}
function curve(a, b, fromEdge, toEdge) {
  const distance = Math.max(35, Math.min(140, Math.hypot(b.x - a.x, b.y - a.y) * 0.45));
  const from = normals[fromEdge], to = normals[toEdge];
  return `M ${a.x} ${a.y} C ${a.x + from[0] * distance} ${a.y + from[1] * distance}, ${b.x + to[0] * distance} ${b.y + to[1] * distance}, ${b.x} ${b.y}`;
}
function addPath(a, b, fromEdge, toEdge, className, link) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', curve(a, b, fromEdge, toEdge));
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
    const a = edgePoint(from, link.fromEdge), b = edgePoint(to, link.toEdge);
    addPath(a, b, link.fromEdge, link.toEdge, `connection${active ? ' active' : ''}${pulse ? ' pulse' : ''}${selectedLink === link ? ' selected' : ''}`, link);
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hit.setAttribute('d', curve(a, b, link.fromEdge, link.toEdge));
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
      const end = target && validDestination(wireDrag.target) ? edgePoint(target, toEdge) : wireDrag.point;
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
  resetJourney();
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
function place(type, x, y) {
  const block = document.createElement('div');
  block.className = 'placed';
  block.dataset.type = type;
  const body = document.createElement('button');
  body.type = 'button';
  body.className = 'block-body';
  body.setAttribute('aria-label', `${label(type)}. Drag or use arrow keys to move. Activate as a connection destination.`);
  body.append(createComponent(type));
  block.append(body);
  edges.forEach(edge => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `edge-dot edge-${edge}`;
    dot.setAttribute('aria-label', `${label(type)} ${edge} connection point`);
    dot.addEventListener('click', event => {
      event.stopPropagation();
      if (dot.dataset.suppressClick) { delete dot.dataset.suppressClick; return; }
      if (running) return;
      if (source) finishConnection(type, edge); else beginConnection(type, edge);
    });
    dot.addEventListener('pointerdown', event => {
      if (running || event.button !== 0 || source) return;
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
  });
  board.append(block);
  positions[type] = { x: 0, y: 0 };
  move(type, x - block.offsetWidth / 2, y - block.offsetHeight / 2);
  body.addEventListener('click', () => {
    if (drag && drag.moved) return;
    if (!source && type === setting?.type) {
      palette.open = true;
      settingPanel.hidden = false;
      settingInput.focus();
      if (setting.options && navigator.userActivation?.isActive && settingInput.showPicker) {
        try { settingInput.showPicker(); } catch { /* The focused select remains available. */ }
      }
      return;
    }
    if (source) finishConnection(type, nearestEdge(block, edgePoint(blockFor(source.type), source.edge)));
  });
  body.addEventListener('keydown', event => {
    if (running || source) return;
    const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (!delta) return;
    event.preventDefault();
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
    if (drag.moved) move(type, drag.left + dx, drag.top + dy);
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
  if (!errorHeading.hidden) status.textContent = validateDesign();
  say(type === setting?.type && setting.options ? `${label(type)} placed. Select it to configure ${setting.label.toLowerCase()}.` : `${label(type)} placed. Move it or choose another block.`);
  body.focus();
}
board.addEventListener('click', event => {
  if (event.target !== board || running) return;
  if (source) { cancelConnection(); say('Connection cancelled.'); return; }
  if (!selected) return;
  const point = boardPoint(event);
  place(selected, point.x, point.y);
});
board.addEventListener('keydown', event => {
  if (event.target !== board || !selected || running || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  const width = narrowScreen.matches ? 100 : 120;
  const height = narrowScreen.matches ? 125 : 145;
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
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && (source || wireDrag)) {
    if (wireDrag) wireDrag.dot.dataset.suppressClick = 'true';
    cancelConnection();
    say('Connection cancelled.');
  }
});
removeConnectionButton.addEventListener('click', () => {
  if (running || !selectedLink) return;
  const removed = selectedLink;
  const index = links.indexOf(removed);
  if (index < 0) { clearConnectionSelection(); return; }
  links.splice(index, 1);
  clearConnectionSelection();
  cancelConnection();
  resetJourney();
  updateLinks();
  document.querySelector('#undo').focus();
  say(`Removed ${label(removed.from)} → ${label(removed.to)}.`);
});
document.querySelector('#undo').addEventListener('click', () => {
  if (running) return;
  const removed = links.pop();
  clearConnectionSelection();
  if (removed) resetJourney();
  cancelConnection();
  updateLinks();
  say(removed ? `Removed ${label(removed.from)} → ${label(removed.to)}.` : 'There is no connection to undo.');
});
function resetJourney() {
  runVersion += 1;
  window.clearTimeout(timer);
  running = false;
  deployButton.setAttribute('aria-disabled', 'false');
  deployLabel.textContent = 'Deploy design';
  result.hidden = true;
  count.textContent = 'READY';
  statusCard.classList.remove('has-error');
  errorHeading.hidden = true;
  status.textContent = 'Deploy a valid design to start the simulated request.';
  board.querySelectorAll('.component.active').forEach(component => component.classList.remove('active'));
  activeLink = null;
  lines.querySelectorAll('.active').forEach(line => line.classList.remove('active'));
}
document.querySelector('#reset').addEventListener('click', () => {
  resetJourney();
  types.forEach(type => { delete positions[type]; });
  if (setting) settingInput.value = setting.initial;
  if (setting?.options) settingPanel.hidden = true;
  links.length = 0;
  clearConnectionSelection();
  selected = null;
  cancelConnection();
  drag = null;
  board.querySelectorAll('.placed').forEach(block => block.remove());
  updateTray();
  updateLinks();
  say('Board reset. Choose a block to begin.');
});

function validateDesign() {
  const missing = types.filter(type => !positions[type]);
  if (missing.length) return `Place the missing blocks: ${missing.map(label).join(', ')}.`;
  const required = types.slice(1).map((to, index) => ({ from: types[index], to }));
  const absent = required.filter(expected => !links.some(link => link.from === expected.from && link.to === expected.to));
  const extra = links.filter(link => !required.some(expected => link.from === expected.from && link.to === expected.to));
  if (absent.length || extra.length) {
    const changes = [];
    if (absent.length) changes.push(`Add ${absent.map(link => `${label(link.from)} → ${label(link.to)}`).join(' and ')}`);
    if (extra.length) changes.push(`remove extra or reversed ${extra.map(link => `${label(link.from)} → ${label(link.to)}`).join(' and ')} (select a connection to remove it, or use Undo)`);
    return `${changes.join('; ')}.`;
  }
  return '';
}
const steps = [
  { active: 'user', from: 'user', to: 'server', text: 'The browser sends a request to the server for a profile.' },
  { active: 'server', from: 'server', to: 'database', text: 'The server reads the database for the requested profile.' },
  { active: 'database', from: 'server', to: 'database', text: 'The database returns the profile record to the server.' },
  { active: 'server', from: 'user', to: 'server', text: 'The server returns the response to the browser.' }
];
function highlight(component, from, to) {
  activeLink = from && to ? { from, to } : null;
  board.querySelectorAll('.placed').forEach(block => block.querySelector('.component').classList.toggle('active', block.dataset.type === component));
  lines.querySelectorAll('.connection:not(.preview)').forEach(line => line.classList.toggle('active', line.dataset.from === from && line.dataset.to === to));
}
deployButton.addEventListener('click', () => {
  if (wireDrag) wireDrag.dot.dataset.suppressClick = 'true';
  drag = null;
  resetJourney();
  cancelConnection();
  selected = null;
  updateTray();
  let error = validateDesign();
  if (!error && scenario) {
    if (!settingInput.validity.valid) error = setting.options ? `Select a value for ${setting.label}.` : `Set ${setting.label} to a whole number from ${setting.min} to ${setting.max}.`;
    else {
      const outcome = scenario.simulate(Number(settingInput.value));
      if (!outcome.pass) error = outcome.text;
      else {
        count.textContent = 'COMPLETE';
        status.textContent = outcome.text;
        lessonPanel.open = true;
        result.hidden = false;
        say('Deployment met the target. Open the mission brief for the results.');
        result.scrollIntoView({block:'nearest'});
        return;
      }
    }
  }
  if (error) {
    lessonPanel.open = true;
    count.textContent = 'NEEDS CHANGES';
    statusCard.classList.add('has-error');
    errorHeading.hidden = false;
    status.textContent = error;
    statusCard.scrollIntoView({ block: 'nearest' });
    return;
  }
  running = true;
  say('Design valid. Simulating the request; deploy again to restart or reset at any time.');
  const version = ++runVersion;
  let index = 0;
  function advance() {
    if (version !== runVersion) return;
    if (index === steps.length) {
      highlight('user');
      count.textContent = 'COMPLETE';
      status.textContent = 'The browser received the sample profile. Journey complete!';
      result.hidden = false;
      lessonPanel.open = true;
      say('Journey complete. Open the mission brief to continue.');
      result.scrollIntoView({ block: 'nearest' });
      deployLabel.textContent = 'Replay journey';
      deployButton.setAttribute('aria-disabled', 'false');
      running = false;
      return;
    }
    const step = steps[index];
    highlight(step.active, step.from, step.to);
    count.textContent = `STEP ${index + 1} / ${steps.length}`;
    status.textContent = step.text;
    if (!lessonPanel.open) say(step.text);
    index += 1;
    timer = window.setTimeout(advance, 1800);
  }
  advance();
});
window.addEventListener('resize', () => { types.filter(type => positions[type]).forEach(positionBlock); drawLinks(); });
updateTray();
}

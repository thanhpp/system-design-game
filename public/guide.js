function drawFlow(container, types) {
  container.replaceChildren(...types.map(createComponent));
}
for (const diagram of document.querySelectorAll('[data-flow]')) {
  drawFlow(diagram, diagram.dataset.flow.split(' '));
}
for (const icon of document.querySelectorAll('[data-icon]')) {
  icon.setAttribute('aria-hidden', 'true');
  icon.append(createComponent(icon.dataset.icon).querySelector('.block'));
}

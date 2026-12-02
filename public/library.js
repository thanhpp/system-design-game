const topic = document.querySelector('#topic');
const library = document.querySelector('#library');
for (const tag of [...new Set(problems.flatMap(problem => problem.tags))].sort()) topic.add(new Option(tag, tag));
document.querySelector('.cover .cta').href = problemUrl(problems[0]);

function problemCard(problem) {
  const card = document.createElement('a');
  card.className = 'lab';
  card.href = problemUrl(problem);
  card.innerHTML = `<span class="lab-meta">DESIGN LAB</span><div data-icon aria-hidden="true"></div><h4>${problem.title}</h4><p>${problem.summary}</p><small class="tags">${problem.tags.join(' · ')}</small><strong>Open problem →</strong>`;
  card.querySelector('[data-icon]').append(createComponent(problem.icon).querySelector('.block'));
  return card;
}
function showSections() {
  library.replaceChildren();
  for (const section of sections) {
    const visible = section.problems.filter(problem => !topic.value || problem.tags.includes(topic.value));
    if (!visible.length) continue;
    const group = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = section.title;
    const cards = document.createElement('div');
    cards.className = 'catalog';
    cards.append(...visible.map(problemCard));
    group.append(heading, cards);
    library.append(group);
  }
}
topic.addEventListener('change', showSections);
showSections();

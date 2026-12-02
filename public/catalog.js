const siteRoot = new URL('.', document.currentScript.src);
const sections = [];
for (const problem of registeredProblems) {
  let section = sections.find(group => group.title === problem.section);
  if (!section) {
    section = { title: problem.section, problems: [] };
    sections.push(section);
  }
  section.problems.push(problem);
}
for (const section of sections) section.problems.sort((a, b) => a.order - b.order);
const problems = sections.flatMap(section => section.problems);
function problemUrl(problem) {
  return new URL(problem.route || `problem.html?id=${encodeURIComponent(problem.id)}`, siteRoot).href;
}
function problemNavigation(problem) {
  const index = problems.indexOf(problem);
  const section = sections.find(group => group.problems.includes(problem));
  const following = problems[index + 1];
  return {
    heading: `${section.title} · Problem ${index + 1} of ${problems.length}`,
    href: following ? problemUrl(following) : siteRoot.href,
    label: following ? `Continue: ${following.title}` : 'Return to the field guide'
  };
}

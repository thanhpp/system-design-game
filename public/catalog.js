const siteRoot = new URL('.', document.currentScript.src);
const sections = [
  {
    title: 'Request paths', problems: [
      { id: 'request-journey', title: 'A request’s journey', icon: 'server', tags: ['Requests', 'Storage'], summary: 'Connect a browser to a profile database through a server.' }
    ]
  },
  {
    title: 'Capacity and performance', problems: [
      { id: 'second-read', title: 'The second read', icon: 'cache', tags: ['Caching', 'Storage'], summary: 'Reuse a profile without keeping an old copy for too long.', experiment: experiments.secondRead },
      { id: 'morning-rush', title: 'The morning rush', icon: 'queue', tags: ['Queues', 'Capacity'], summary: 'Clear a burst of print jobs before the deadline.', experiment: experiments.morningRush }
    ]
  }
];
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

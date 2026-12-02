<img src="assets/icon.svg" width="64" height="64" alt="">

# system-design

System Design Lab is a static browser game. Serve `public/` as the site root. No build step or runtime service is required.

## Add an experiment

1. Add a named entry to `experiments` in `public/experiments.js`. Use `secondRead` as an example. Set `brief`, `path`, and `setting`. The ordered `path` defines the available components and the required directed connections. Give each component a distinct key. Set `setting.type` to its component key. Supply a label and an initial value. Use `options` for a dropdown or integer limits (`min`, `max`) for a number field. Players select the placed component to open its dropdown.
2. Define `simulate(value)` on the entry. The builder calls it after the graph and setting pass validation. Return `{ pass, text }`. Include the measured results and feedback in `text`.
3. Add the problem to a section’s `problems` array in `public/catalog.js`. Use a unique, stable ID. For example:

```js
{ id: 'repeat-read', title: 'Read it twice', icon: 'cache',
  tags: ['Caching', 'Storage'], summary: 'Compare two read policies.',
  experiment: experiments.repeatRead }
```

The example assumes that you added `experiments.repeatRead` in step 1. The catalog supplies the card, topic filter, navigation, and URL (`problem.html?id=repeat-read`). You do not need another HTML page. Section order and problem order set the learning path. To add a section, append `{ title, problems: [...] }` to `sections`. All three problems use `public/problem.html` and `public/builder.js`. The introductory problem uses the original animated request sequence.

## Add a component

1. Add a unique key to `componentDefinitions` in `public/components.js`.
2. Set `label`, `description`, and `icon`. Use original SVG shapes in the existing `0 0 48 48` view box.
3. Use the key in a problem’s `icon` or an experiment’s `path` array. The shared renderer supplies the block style. The request builder has a fixed teaching scenario; new components do not enter its palette automatically.

Catalog content and SVG markup are trusted, author-written source. Do not insert player input into these definitions.

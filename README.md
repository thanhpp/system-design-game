<img src="assets/icon.svg" width="64" height="64" alt="">

# system-design

System Design Lab is a static browser game. Serve `public/` as the site root. No build step or runtime service is required.

## File layout

| File | Holds |
| --- | --- |
| `public/components.js` | Component labels, icons, colours, settings, and load numbers. |
| `public/engine.js` | `evaluate(design, problem)`, the load model. |
| `public/problems/registry.js` | `registerProblem` and the list it fills. |
| `public/problems/<id>.js` | One problem: board, traffic, goals, steps, result text. |
| `public/catalog.js` | Sections, problems, problem URLs, and navigation. |
| `public/library.js` | The field guide cards, tags, and cover diagrams. |
| `public/builder.js` | The design board. It holds no problem data. |

## Add a component or a problem

See [docs/authoring.md](docs/authoring.md). It holds the field names, the script order of both pages, and the steps for a new component or a new problem. `builder.js` does not change when you add one.

Catalog content and SVG markup are trusted, author-written source. Do not insert player input into these definitions.

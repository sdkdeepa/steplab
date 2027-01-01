# Manual testing

Files for trying StepLab by hand. Automated tests (`e2e/claat.spec.ts`) also convert them on every pull request, so they always work.

## claat/ — an old Google CLaaT codelab

A small "Build a Quote Card Web Page" codelab, in both forms Google's `claat` tool uses:

| Folder | What it is | How to test it |
|---|---|---|
| `claat/export/quote-card/` | What `claat export` makes: `index.html`, `codelab.json` and `img/` (5 images) | **Upload a markdown file** → **Old CLaaT codelab** tab → pick or drag in the whole `quote-card` folder |
| `claat/source/` | The CLaaT markdown it was written in: `quote-card.md` and its `img/` | **Upload a markdown file** → **Old CLaaT codelab** tab → select `quote-card.md` and the 5 images together |

In VS Code or Antigravity IDE: right-click `claat/export/quote-card/index.html` (or `quote-card.md`) and choose **Convert CLaaT Codelab to StepLab HTML**.

### What you should see

- 7 steps: Overview, Set up your folder, Write the HTML, Style it with CSS, Add the button, Check your work, Troubleshooting (29 minutes)
- All 5 images
- 4 code blocks labelled bash, html, css and javascript, each with **Copy**
- 2 tables
- 1 tip and 2 warnings
- After **Download HTML**: one file that works offline, with the images packed in

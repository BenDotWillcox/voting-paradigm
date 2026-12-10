# The liquid democracy essay's text

The `/liquid` essay is built from these files, one per section, in file-name
order. The outline behind them is `prompts/demo-5-essay.md`.

- **`00-opening.md`** starts with the title block between `---` lines:
  `title`, `subtitle`, `byline` and `date`, one per line. Its text is the
  opening, before the first heading.
- **Every other file** starts with its heading as `# Heading`. The contents
  list uses it, and the section's link anchor comes from the file name, so
  rewording a heading doesn't break links.
- **Prose** is ordinary Markdown: paragraphs, *italic*, **bold**,
  [links](https://example.org), lists, block quotes, and `##` for a
  sub-heading inside a section.
- **Figures** go where a line reads `{{figure: name}}`, alone on its line.
  Figures are numbered on the page in the order they appear. The names are
  listed in `lib/liquid/essay/figures.ts`, which also holds each figure's
  caption; an unknown name stops the build. Every figure is built and reads
  the published data, so a figure can move to another section freely.
- **Comments** (`<!-- ... -->`) never reach the page. Each file starts with
  its outline notes in one; delete them as you write.
- **Numbers** can be typed as you like for now. They get bound to the
  generated data before the essay is published.

A section with no prose yet shows "Text to come" on the page.

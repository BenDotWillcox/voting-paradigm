import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { marked } from "marked";

import { isEssayFigureId, type EssayFigureId } from "@/lib/liquid/essay/figures";

/**
 * Reads the /liquid essay from content/liquid-essay/: one Markdown file per
 * section, in file-name order (see that folder's README). Runs at build
 * time; the files are the repository's own, so their HTML is trusted.
 */
const CONTENT_DIR = path.join(process.cwd(), "content", "liquid-essay");

/** A section file: two digits, a dash, a name. README.md and others are skipped. */
const SECTION_FILE = /^(\d{2})-([a-z0-9-]+)\.md$/;

/** A figure marker, alone on its line: {{figure: name}}. */
const FIGURE_LINE = /^\{\{\s*figure:\s*([a-z0-9-]+)\s*\}\}$/;
const APP_LINE = /^\{\{\s*app:\s*(preview|invitation)\s*\}\}$/;

export interface EssayMeta {
  title: string;
  subtitle: string;
  byline: string;
  date?: string;
}

export type EssayBlock =
  | { kind: "prose"; html: string }
  | { kind: "app"; preview: boolean }
  | { kind: "figure"; id: EssayFigureId; number: number };

export interface EssaySection {
  /** The link anchor, from the file name, so it survives a reworded heading. */
  id: string;
  /** Null for the opening, which sits before the first heading. */
  title: string | null;
  blocks: EssayBlock[];
  /** True while the section has no prose of its own yet. */
  empty: boolean;
}

export interface Essay {
  meta: EssayMeta;
  sections: EssaySection[];
}

/** `key: value` lines between `---` fences at the top of the opening. */
function splitFrontMatter(source: string): { fields: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(source);
  if (!match) return { fields: {}, body: source };
  const fields: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return { fields, body: source.slice(match[0].length) };
}

function requireField(fields: Record<string, string>, key: keyof EssayMeta): string {
  const value = fields[key];
  if (!value) throw new Error(`content/liquid-essay/00-opening.md: the title block needs "${key}"`);
  return value;
}

/** Markdown to HTML, with headings one level down: a section's own heading is the h2. */
function renderProse(markdown: string): string {
  const html = marked.parse(markdown, { async: false, gfm: true }) as string;
  return html.replace(/<(\/?)h([1-5])(?=[\s>])/g, (_, slash: string, level: string) => `<${slash}h${Number(level) + 1}`);
}

export async function loadEssay(): Promise<Essay> {
  const names = (await fs.readdir(CONTENT_DIR)).filter((name) => SECTION_FILE.test(name)).sort();
  if (names.length === 0) throw new Error("content/liquid-essay/ has no section files");

  let meta: EssayMeta | null = null;
  let figureCount = 0;
  const placed = new Set<EssayFigureId>();
  const sections: EssaySection[] = [];

  for (const [index, name] of names.entries()) {
    const raw = (await fs.readFile(path.join(CONTENT_DIR, name), "utf8")).replace(/\r\n?/g, "\n");
    let source = raw;
    if (index === 0) {
      const { fields, body } = splitFrontMatter(raw);
      meta = {
        title: requireField(fields, "title"),
        subtitle: requireField(fields, "subtitle"),
        byline: requireField(fields, "byline"),
        date: fields.date || undefined,
      };
      source = body;
    }

    // Comments are notes for the writer and never reach the page.
    source = source.replace(/<!--[\s\S]*?-->/g, "");

    let title: string | null = null;
    const heading = /^\s*# (.+)\n?/.exec(source);
    if (heading) {
      title = heading[1].trim();
      source = source.slice(heading[0].length);
    } else if (index > 0) {
      throw new Error(`content/liquid-essay/${name}: a section starts with "# Heading"`);
    }

    const blocks: EssayBlock[] = [];
    let pending: string[] = [];
    const flush = () => {
      const text = pending.join("\n").trim();
      if (text) blocks.push({ kind: "prose", html: renderProse(text) });
      pending = [];
    };
    for (const line of source.split("\n")) {
      // App invitations are part of the narrative, outside the figure sequence.
      const app = APP_LINE.exec(line.trim());
      if (app) {
        flush();
        blocks.push({ kind: "app", preview: app[1] === "preview" });
        continue;
      }
      const marker = FIGURE_LINE.exec(line.trim());
      if (!marker) {
        pending.push(line);
        continue;
      }
      const id = marker[1];
      if (!isEssayFigureId(id)) {
        throw new Error(`content/liquid-essay/${name}: no figure named "${id}" (lib/liquid/essay/figures.ts)`);
      }
      if (placed.has(id)) throw new Error(`content/liquid-essay/${name}: figure "${id}" is placed twice`);
      placed.add(id);
      flush();
      figureCount += 1;
      blocks.push({ kind: "figure", id, number: figureCount });
    }
    flush();

    sections.push({
      id: SECTION_FILE.exec(name)![2],
      title,
      blocks,
      empty: !blocks.some((block) => block.kind === "prose"),
    });
  }

  return { meta: meta!, sections };
}

import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { cache } from "react";
import { z } from "zod";

import { routeQuestion } from "@/lib/liquid/essay/route";

/**
 * The router test's recorded judgments for the essay's router figures:
 * public/data/liquid-story/router.json, written by
 * scripts/build_liquid_router_story.py from
 * eval/benchmarks/delegation_router_v1/. Validated here, and the page's
 * routing rule is checked against every voter case the evaluation routed.
 */
const ROUTER_PATH = path.join(process.cwd(), "public", "data", "liquid-story", "router.json");

const routerSchema = z.object({
  model: z.string(),
  threshold: z.number(),
  categories: z.array(z.object({ key: z.string(), text: z.string(), parent: z.string().nullable() })),
  questions: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      summary: z.string(),
      acceptable: z.array(z.string()),
      squarely_inside: z.array(z.string()),
      scores: z.array(z.number().min(0).max(1)),
    })
  ),
  cases: z.array(
    z.object({
      question: z.string(),
      keys: z.array(z.string()),
      plain: z.string().nullable(),
      rule: z.string().nullable(),
    })
  ),
  grid: z.array(
    z.object({
      threshold: z.number(),
      cases: z.number().int(),
      delegable: z.number().int(),
      correct_delegations: z.number().int(),
      false_delegations: z.number().int(),
      correct_keeps: z.number().int(),
      false_keeps: z.number().int(),
      coverage: z.number().nullable(),
    })
  ),
});

export type RouterData = z.infer<typeof routerSchema>;

export const loadRouter = cache(async (): Promise<RouterData> => {
  const raw: unknown = JSON.parse(await fs.readFile(ROUTER_PATH, "utf8"));
  const router = routerSchema.parse(raw);
  const index = new Map(router.categories.map((category, position) => [category.key, position]));
  const parent = new Map(router.categories.map((category) => [category.key, category.parent]));
  const questions = new Map(router.questions.map((question) => [question.id, question]));
  for (const question of router.questions) {
    if (question.scores.length !== router.categories.length) {
      throw new Error(`router.json: ${question.id} lacks a score for some category`);
    }
  }
  for (const voter of router.cases) {
    const question = questions.get(voter.question);
    if (!question) throw new Error(`router.json: a case names unknown question ${voter.question}`);
    const scoreOf = (key: string) => {
      const position = index.get(key);
      if (position === undefined) throw new Error(`router.json: unknown category ${key}`);
      return question.scores[position];
    };
    const parentOf = (key: string) => parent.get(key) ?? null;
    const plain = routeQuestion(voter.keys, scoreOf, parentOf, router.threshold, false).chosen;
    const rule = routeQuestion(voter.keys, scoreOf, parentOf, router.threshold, true).chosen;
    if (plain !== voter.plain || rule !== voter.rule) {
      throw new Error(`router.json: the page's routing disagrees with the evaluation on ${voter.question} [${voter.keys}]`);
    }
  }
  return router;
});

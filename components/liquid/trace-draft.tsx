"use client";

import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, traceMeasureRequestSchema } from "@/lib/validations/delegation-schemas";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { SAMPLE_DRAFTS, draftError } from "./trace-data";
import { loadTrace } from "./use-ballot-trace";

const schema = traceMeasureRequestSchema.innerType().pick({ title: true, summary: true, jurisdiction: true }).required();
type Draft = { title: string; summary: string; jurisdiction: string };
const field = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm font-normal hover:border-story-axis";
const action = "inline-flex min-h-8 items-center gap-1.5 text-xs font-medium text-liquid-outgoing hover:underline";

export function DraftEditor({ children }: { children: (trace: MeasureTrace) => React.ReactNode }) {
  const { scenario, ready, proxy, preset, delegations, directory } = useAccount();
  const [editing, setEditing] = useState(true);
  const [problem, setProblem] = useState<string>();
  const [result, setResult] = useState<{ key: string; trace: MeasureTrace }>();
  const busy = useRef(false);
  const { register, reset, getValues, handleSubmit, formState: { isSubmitting, errors } } = useForm<Draft>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", summary: "", jurisdiction: "city" },
  });

  // Only this explicit form submission can ask Jev about a draft. The
  // response includes all thresholds, so comparisons stay in the browser.
  async function submit(draft: Draft) {
    if (!ready || busy.current) return;
    const key = JSON.stringify({
      ...draft, preset: preset?.id ?? null, viewer_proxy: proxy,
      viewer_delegations: proxy ? [] : delegations.map(({ category, delegate }) => ({ category, delegate })),
      threshold: scenario.threshold,
    });
    setProblem(undefined);
    if (result?.key === key) {
      setEditing(false);
      return;
    }
    busy.current = true;
    try {
      const response = await loadTrace(key);
      const message = response.trace && draftError(response.trace);
      if (!response.trace || message) {
        setProblem(message ?? response.error ?? "Couldn’t trace this draft. Try again.");
        return;
      }
      setResult({ key, trace: response.trace });
      setEditing(false);
    } finally {
      busy.current = false;
    }
  }

  if (!editing && result) {
    const { question } = result.trace;
    return (
      <>
        <div className="space-y-1 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <span className="liquid-label">Draft · {directory.jurisdictions.get(question.jurisdiction)}</span>
            <button type="button" className={action} onClick={() => setEditing(true)}><PencilLine aria-hidden className="size-3.5" />Edit measure</button>
          </div>
          <h3 className="font-story-serif text-2xl font-medium leading-tight">{question.title}</h3>
          <p className="leading-relaxed text-story-ink-2">{question.summary}</p>
          <p className="text-xs text-muted-foreground">This draft has no ballots yet. The chain shows who would receive your vote.</p>
        </div>
        {children(result.trace)}
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="liquid-panel space-y-4 p-4 @min-[36rem]:p-5">
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="mr-1 text-xs font-medium text-story-ink-2">Start with an example</span>
          {SAMPLE_DRAFTS.map((draft) => (
            <button key={draft.title} type="button" className="min-h-8 rounded-md border border-story-grid px-2.5 text-left text-xs font-medium text-liquid-outgoing hover:bg-accent"
              onClick={() => { reset({ ...draft, jurisdiction: getValues("jurisdiction") }); setProblem(undefined); }}>
              {draft.title}
            </button>
          ))}
        </div>
        <div className="grid items-start gap-3 @min-[36rem]:grid-cols-[minmax(0,1fr)_12rem]">
          <label className="min-w-0 font-medium">Title
            <input {...register("title")} maxLength={MAX_TITLE_LENGTH} placeholder="Name your measure" className={field} />
            {errors.title && <span role="alert" className="text-xs text-destructive">{errors.title.message}</span>}
          </label>
          <label className="min-w-0 font-medium">Issued to
            <select {...register("jurisdiction")} className={field}>
              {scenario.jurisdictions.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
            </select>
          </label>
        </div>
        <label className="block font-medium">What would it do?
          <textarea {...register("summary")} maxLength={MAX_SUMMARY_LENGTH} rows={3}
            placeholder="Describe the proposal in a sentence." className={field} />
          {errors.summary && <span role="alert" className="text-xs text-destructive">{errors.summary.message}</span>}
        </label>
      </fieldset>
      <p className="max-w-prose text-[0.8125rem] leading-relaxed text-story-ink-2">
        {proxy ? "Personal proxies skip topic matching. You can trace this draft without sending its wording to Jev."
          : scenario.live_measures
            ? "Jev scores new wording when you submit. The demo saves the wording and scores for reuse. Leave out personal details."
            : "Live scoring is off. Only previously scored wording can be traced right now."}
        {" "}Drafts have no ballots yet.
      </p>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!ready || isSubmitting}>
          {isSubmitting ? <><Loader2 className="size-4 animate-spin" aria-hidden />Checking this measure…</> : problem ? "Try again" : "Trace this measure"}
        </Button>
        {result && <button type="button" disabled={isSubmitting} className={action}
          onClick={() => { reset({ title: result.trace.question.title, summary: result.trace.question.summary, jurisdiction: result.trace.question.jurisdiction }); setProblem(undefined); setEditing(false); }}>
          Return to previous trace
        </button>}
      </div>
    </form>
  );
}

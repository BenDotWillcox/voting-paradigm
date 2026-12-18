"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Layers, Network, Plus, Undo2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAccount } from "./account-provider";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { AddDelegateSheet, ManageDelegationSheet } from "./delegation-sheets";
import { HubGraph, type HubSelection, type IncomingEdge } from "./hub-graph";
import { BallotCoverage } from "./ballot-coverage";
import { IncomingList, IncomingSheet } from "./hub-incoming";
import { DelegationList } from "./hub-lists";
import { categoryKey } from "./people";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { RepresentationSummary } from "./scorecard";

const VIEWS = [
  { key: "delegates", label: "My delegates", href: HUB_HREF },
  { key: "received", label: "People who chose you", href: HUB_HREF + "?view=received" },
  { key: "network", label: "View network", href: HUB_HREF + "?view=network" },
] as const;

type Panel = (NonNullable<HubSelection> & { compare?: boolean }) | "choice" | "proxy" | "topics" | null;

/** Wait for local choices before opening an editor linked from a ballot. */
export function HubHome() {
  const { ready, delegations, proxy } = useAccount();
  const params = useSearchParams();
  if (!ready) return <p role="status" className="text-sm text-muted-foreground">Loading delegations…</p>;
  const compare = params.get("compare") === "taxes";
  const category = compare ? "all things taxes" : params.get("category");
  const index = category && !proxy
    ? delegations.findIndex((held) => categoryKey(held.category) === categoryKey(category))
    : -1;
  const view = VIEWS.find((entry) => entry.key === params.get("view")) ?? VIEWS[0];
  return (
    <Hub
      key={[view.key, params.get("proxy"), category, compare].join(":")}
      view={view}
      initial={params.get("proxy") === "edit" ? "proxy" : index >= 0 ? { side: "out", index, compare } : null}
    />
  );
}

function Hub({ view, initial }: { view: typeof VIEWS[number]; initial: Panel }) {
  const { scenario, directory, delegations, proxy, proxyLinks, undoDelegation, openVotes, resolving, error } = useAccount();
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(initial);
  const selected = typeof panel === "object" ? panel : null;
  const close = () => {
    setPanel(null);
    if (initial) router.replace(view.href, { scroll: false });
  };

  const incoming = useMemo<IncomingEdge[]>(
    () => proxyLinks
      ? Object.entries(proxyLinks)
          .filter(([, delegate]) => delegate === scenario.viewer)
          .map(([person]) => ({ person, category: "Personal proxy" }))
      : scenario.delegations
        .filter((entry) => entry.delegate === scenario.viewer)
        .map((entry) => ({
          person: entry.delegator,
          category: directory.categoryText.get(entry.category) ?? entry.category,
        })),
    [proxyLinks, scenario.delegations, scenario.viewer, directory.categoryText],
  );
  const inbound = selected?.side === "in" ? incoming[selected.index] : undefined;

  return (
    <div className="@container space-y-4">
      <header className="border-b @min-[44rem]:flex @min-[44rem]:items-end @min-[44rem]:justify-between">
        <h2 className="@min-[44rem]:pb-2">Delegation Hub</h2>
        <nav className="grid grid-cols-[1fr_1.5fr_1fr] text-[0.8125rem] @min-[29rem]:flex @min-[29rem]:gap-x-5 @min-[29rem]:text-sm @min-[34rem]:gap-x-7" aria-label="Delegation views">
          {VIEWS.map(({ key, label, href }) => (
            <Link
              key={key}
              href={href}
              aria-current={view.key === key ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center justify-center gap-2 border-b-2 py-2.5 text-center text-balance hover:text-foreground",
                view.key === key ? "border-foreground font-medium" : "border-transparent text-muted-foreground",
                key === "network" && "@min-[29rem]:ml-auto",
              )}
            >
              {key === "network" && <Network aria-hidden className="hidden size-4 @min-[29rem]:block" />}
              {label}
            </Link>
          ))}
        </nav>
      </header>

      {view.key === "delegates" && (
        <>
          {!error && <BallotCoverage entries={openVotes ?? []} pending={resolving || !openVotes} />}
          <Arrangements onPick={setPanel} />
          <section className="space-y-2" aria-label="Your delegations">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="liquid-label liquid-label-rule @max-[24rem]:after:hidden">
                {proxy ? "Your proxy" : `Your topics · ${delegations.length}`}
              </h3>
              {!proxy && (
                <Button size="sm" className="@max-[19rem]:w-full" onClick={() => setPanel("choice")}>
                  <Plus className="size-4" aria-hidden /> New delegation
                </Button>
              )}
            </div>
            <DelegationList onManage={(index, compare) => setPanel({ side: "out", index, compare })} onProxy={() => setPanel("proxy")} />
          </section>
          <RepresentationSummary />
        </>
      )}
      {view.key === "received" && (
        <IncomingList incoming={incoming} onPick={(index) => setPanel({ side: "in", index })} />
      )}
      {view.key === "network" && (
        <section className="space-y-3" aria-label="Delegation network">
          <p className="text-sm text-muted-foreground">
            Select a person to see what they hand to you or to change who represents you.
          </p>
          <HubGraph
            directory={directory}
            owner={directory.viewer}
            incoming={incoming}
            outgoing={proxy ? [{ category: "Personal proxy", delegate: proxy }] : delegations.map((held) => ({
              category: held.category,
              delegate: held.delegate,
              flagged: !held.judged || held.warnings.length > 0,
            }))}
            selected={proxy && panel === "proxy" ? { side: "out", index: 0 } : selected}
            onSelect={(next) => setPanel(proxy && next?.side === "out" ? "proxy" : next)}
            onAdd={proxy ? undefined : () => setPanel("choice")}
          />
        </section>
      )}

      {undoDelegation && (
        <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-story-surface px-3 py-2 text-sm shadow-md shadow-story-ink/10">
          <span role="status">Delegation updated.</span>
          <Button variant="outline" size="sm" onClick={undoDelegation}>
            <Undo2 className="size-4" aria-hidden /> Undo last change
          </Button>
        </div>
      )}

      {(panel === "proxy" || panel === "topics") && (
        <PersonalProxySheet initialChoice={panel === "topics" ? null : undefined} onClose={close} />
      )}
      {!proxy && selected?.side === "out" && (
        <ManageDelegationSheet key={selected.index} index={selected.index} compare={selected.compare} onClose={close} />
      )}
      {panel === "choice" && (
        <AddDelegateSheet startWith={panel} onClose={close} />
      )}
      {inbound && <IncomingSheet inbound={inbound} incoming={incoming} onClose={close} />}
    </div>
  );
}

function Arrangements({ onPick }: { onPick: (choice: "proxy" | "topics") => void }) {
  const { delegations, proxy } = useAccount();
  const choices = [
    {
      key: "topics", icon: Layers, title: "Topic delegates", action: "Return to topics",
      detail: proxy
        ? `${delegations.length} saved ${delegations.length === 1 ? "topic" : "topics"} paused`
        : "Choose a person for each topic",
    },
    {
      key: "proxy", icon: UserRound, title: "Personal proxy", action: "Choose a personal proxy",
      detail: "One person for every question you skip",
    },
  ] as const;
  return (
    <section className="grid grid-cols-2 gap-2 text-sm @min-[37rem]:gap-3" aria-label="How you delegate">
      {choices.map(({ key, icon: Icon, title, action, detail }) => {
        const active = key === (proxy ? "proxy" : "topics");
        const label = (
          <span className="flex items-center gap-1 font-semibold @max-[23rem]:text-[0.8125rem] @min-[28rem]:gap-2">
            <Icon className="hidden size-4 @min-[28rem]:block" aria-hidden />
            {title}
            {active
              ? <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-story-accent">
                  <Check className="size-4 shrink-0" aria-hidden />
                  <span className="sr-only @min-[28rem]:not-sr-only">Active</span>
                </span>
              : <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden />}
          </span>
        );
        const style = "liquid-panel liquid-arrangement px-3 py-2 text-left @min-[37rem]:px-4 @min-[37rem]:py-2.5";
        const description = <span className="mt-0.5 block text-xs text-story-ink-2">{detail}</span>;
        return active ? (
          <div className={style} data-active key={key}>{label}{description}</div>
        ) : (
          <button
            type="button" key={key} aria-label={action} aria-haspopup="dialog"
            className={cn(style, "flex flex-col justify-start hover:border-story-accent hover:bg-accent [&>span]:w-full")}
            onClick={() => onPick(key)}
          >
            {label}{description}
          </button>
        );
      })}
    </section>
  );
}

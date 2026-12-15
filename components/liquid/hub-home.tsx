"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Layers, Network, Plus, Undo2, UserRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAccount } from "./account-provider";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { AddDelegateSheet, ManageDelegationSheet } from "./delegation-sheets";
import { HubGraph, type HubSelection, type IncomingEdge } from "./hub-graph";
import { DelegationList, IncomingList, IncomingSheet } from "./hub-lists";
import { categoryKey } from "./people";
import { PersonLine, ProfileButton } from "./person-bits";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { RepresentationSummary } from "./scorecard";

const VIEWS = [
  { key: "delegates", label: "My delegates", href: HUB_HREF },
  { key: "received", label: "People who chose you", href: HUB_HREF + "?view=received" },
  { key: "network", label: "View network", href: HUB_HREF + "?view=network" },
] as const;

type Panel = (NonNullable<HubSelection> & { compare?: boolean }) | "category" | "person" | "proxy" | "topics" | null;

/** Wait for local choices before opening an editor linked from a ballot. */
export function HubHome() {
  const { ready, delegations, proxy } = useAccount();
  const params = useSearchParams();
  if (!ready) return <p role="status" className="text-sm text-muted-foreground">Loading delegations…</p>;
  const category = params.get("category");
  const index = category && !proxy
    ? delegations.findIndex((held) => categoryKey(held.category) === categoryKey(category))
    : -1;
  const view = VIEWS.find((entry) => entry.key === params.get("view")) ?? VIEWS[0];
  return (
    <Hub
      key={params.toString()}
      view={view}
      initial={params.get("proxy") === "edit" ? "proxy" : index >= 0 ? { side: "out", index } : null}
    />
  );
}

function Hub({ view, initial }: { view: typeof VIEWS[number]; initial: Panel }) {
  const { scenario, directory, delegations, proxy, proxyLinks, undoDelegation } = useAccount();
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
    <div className="@container space-y-5">
      <h2>Delegation Hub</h2>
      <nav className="grid grid-cols-[1fr_1.5fr_1fr] border-b text-[0.8125rem] @min-[29rem]:flex @min-[29rem]:gap-x-5 @min-[29rem]:text-sm @min-[34rem]:gap-x-7" aria-label="Delegation views">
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

      {view.key === "delegates" && (
        <>
          <Arrangements onPick={setPanel} />
          <RepresentationSummary />
          <DelegationList onManage={(index, compare) => setPanel({ side: "out", index, compare })} onProxy={() => setPanel("proxy")} />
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
            selected={selected}
            onSelect={(next) => setPanel(proxy && next?.side === "out" ? "proxy" : next)}
            onAdd={proxy ? undefined : () => setPanel("person")}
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
      {(panel === "category" || panel === "person") && (
        <AddDelegateSheet startWith={panel} onClose={close} />
      )}
      {inbound && <IncomingSheet inbound={inbound} incoming={incoming} onClose={close} />}
    </div>
  );
}

function Arrangements({ onPick }: { onPick: (choice: "category" | "person" | "proxy" | "topics") => void }) {
  const { directory, delegations, proxy } = useAccount();
  return (
    <section className="grid gap-3 @min-[37rem]:grid-cols-2" aria-label="How you delegate">
      <div className="liquid-panel liquid-arrangement flex min-w-0 flex-col gap-3 p-4 sm:p-5" data-active={!proxy}>
        <div className="flex flex-wrap items-center gap-2">
          <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="font-semibold">Topic delegates</h3>
          {!proxy && <ActiveChoice />}
        </div>
        <p className="flex-1 text-sm leading-relaxed text-story-ink-2">
          {proxy
            ? `Your ${delegations.length} saved ${delegations.length === 1 ? "category is" : "categories are"} paused while you use a proxy.`
            : "Choose someone for each topic. If none applies or nobody votes, your district representative can cover the question."}
        </p>
        <div className="flex flex-wrap gap-2 @max-[45rem]:[&>button]:grow">
          {proxy ? (
            <Button variant="outline" size="sm" onClick={() => onPick("topics")}>
              Return to topics
            </Button>
          ) : (
            <>
              <Button size="sm" onClick={() => onPick("category")}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a category
              </Button>
              <Button variant="outline" size="sm" onClick={() => onPick("person")}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add a delegate
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="liquid-panel liquid-arrangement flex min-w-0 flex-col gap-3 p-4 sm:p-5" data-active={!!proxy}>
        <div className="flex flex-wrap items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="font-semibold">Personal proxy</h3>
          {proxy && <ActiveChoice />}
        </div>
        {proxy ? (
          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <PersonLine directory={directory} id={proxy} />
            <ProfileButton directory={directory} id={proxy} />
          </div>
        ) : (
          <p className="flex-1 text-sm leading-relaxed text-story-ink-2">
            Choose one person for every question you skip. Your saved topics pause until you switch back.
          </p>
        )}
        <div>
          <Button size="sm" className="@max-[37rem]:w-full" variant={proxy ? "default" : "outline"} onClick={() => onPick("proxy")}>
            {proxy ? "Change proxy" : "Choose a personal proxy"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}

function ActiveChoice() {
  return (
    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--ice)]/65 px-2 py-0.5 text-xs font-medium text-story-ink">
      <Check className="h-3 w-3" aria-hidden="true" />
      Active
    </span>
  );
}

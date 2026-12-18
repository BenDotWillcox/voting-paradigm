"use client";

import { type MouseEventHandler, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  Droplet,
  History,
  ChartNoAxesColumn,
  GraduationCap,
  Route,
  Vote,
  Info,
  Landmark,
  Maximize,
  Menu,
  Minimize,
  Network,
  RotateCcw,
  Search,
  UserRound,
} from "lucide-react";
import { getPersonProfileAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { HistoryEntry } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppWindowContext, useAppWindow } from "./app-window";
import {
  ago,
  closing,
  personHome,
  personName,
  profileHref,
  searchPeople,
} from "./people";
import { PersonAvatar, PersonLine } from "./person-bits";
import { TrainingProvider } from "./training";
import { ExerciseGuide } from "./presets";
import { choiceShort, findQuestion, outcomeLabel } from "./ballots";
import { delegateIsLate, matchesFilter, LATE_WITHIN_DAYS } from "./votes";

/** Close a dropdown when the pointer goes down outside it or Escape is pressed. */
function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) =>
      event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, onClose]);
  return ref;
}

const DROPDOWN =
  "absolute right-0 top-full z-30 mt-2 max-h-[calc(100cqh-4.5rem)] overflow-y-auto overscroll-contain rounded-lg border bg-popover p-2 shadow-lg shadow-story-ink/10";

/**
 * The frame of the account app: a top bar with people search, notifications
 * and the signed-in account, a side menu, and the current screen.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { revision, practice, experiment } = useAccount();

  // Picking a destination on a phone closes the menu.
  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [menuOpen]);

  const scroller = useRef<HTMLDivElement>(null);
  // The frame is also where sheets and overlays are drawn, so they cover the
  // app and nothing else. State, not a ref: they render once it exists.
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  // Full screen: the frame fills the browser window and scrolls inside itself.
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [full]);
  // The browser restores the page, but not scroll positions inside the app.
  // Save them as we scroll, before a new screen replaces the old content.
  const positions = useRef(new Map<string, number>());
  const historyPath = useRef<string | null>(null);
  useEffect(() => {
    const mark = () => { historyPath.current = window.location.pathname; };
    window.addEventListener("popstate", mark);
    return () => window.removeEventListener("popstate", mark);
  }, []);
  useLayoutEffect(() => {
    const panel = scroller.current;
    if (!panel) return;
    const remember = () => positions.current.set(pathname, panel.scrollTop);
    // A cached screen can render before our popstate listener runs. Wait
    // until the event has finished, then restore before the next paint.
    const frame = requestAnimationFrame(() => {
      // TrainingHome handles this destination after its cards have rendered.
      if (pathname !== "/liquid/training" || location.hash !== "#more-exercises") {
        panel.scrollTop = historyPath.current === pathname ? positions.current.get(pathname) ?? 0 : 0;
      }
      historyPath.current = null;
      panel.addEventListener("scroll", remember);
    });
    return () => {
      cancelAnimationFrame(frame);
      panel.removeEventListener("scroll", remember);
    };
  }, [pathname, host]);

  const openScreen: MouseEventHandler<HTMLAnchorElement> = (event) => {
    setMenuOpen(false);
    if (event.currentTarget.pathname === pathname) scroller.current?.scrollTo({ top: 0 });
  };

  const appWindow = useMemo(() => ({ host, full, setFull }), [host, full]);

  return (
    <AppWindowContext.Provider value={appWindow}>
      <TrainingProvider closeMenu={() => setMenuOpen(false)}>
        <div
          ref={setHost}
          data-training-active={!!(practice || experiment) || undefined}
          data-experiment={experiment ?? undefined}
          className={cn(
            // Portal positions are relative to this frame. Container queries alone
            // don't establish a containing block for fixed-position popovers.
            "liquid-shell flex flex-col overflow-clip [container-type:size] [contain:layout]",
            full
              ? "fixed inset-0 z-50"
              : "relative h-full rounded-xl border border-story-rule shadow-[0_12px_36px_-16px_rgb(13_16_68/14%)]",
          )}
        >
          <Suspense fallback={null}><ExerciseGuide /></Suspense>
          <header
            className={cn(
              "relative z-20 flex h-14 shrink-0 items-center gap-1.5 border-b bg-story-surface px-2 sm:gap-3 sm:px-5",
              !full && "rounded-t-xl",
            )}
          >
            <button
              type="button"
              className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
              data-training="menu"
              aria-label="Menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link href="/liquid/votes" aria-label="Liquid home, My Ballot" onClick={openScreen} className="flex shrink-0 items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-story-ink text-[var(--ice)]">
                <Droplet className="size-5" aria-hidden="true" fill="currentColor" />
              </span>
              <span className="leading-none">
                <span className="block font-story-serif text-[1.375rem] font-medium tracking-tight">Liquid</span>
                <span className="liquid-label hidden text-[0.6rem] sm:block">Civic account</span>
              </span>
            </Link>
            <PeopleSearch className="ml-auto hidden flex-1 sm:block sm:max-w-sm" />
            <span className="flex-1 sm:hidden" />
            <Notifications key={revision} />
            <AccountMenu />
          </header>

          <div className="relative min-h-0 flex-1 md:grid md:grid-cols-[13.5rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
            <SideMenu open={menuOpen} onNavigate={openScreen} close={() => setMenuOpen(false)} />
            <div
              ref={scroller}
              role="region"
              aria-label="Account content"
              tabIndex={0}
              className={cn(
                "h-full min-w-0 overflow-y-auto overscroll-contain has-[[data-replay]]:[scrollbar-gutter:stable] has-[[data-city-results]]:[scrollbar-gutter:stable] p-4 focus-visible:-outline-offset-2 sm:p-5 md:border-l lg:px-7",
                menuOpen && "max-md:invisible",
              )}
            >
              <div key={revision}>{children}</div>
            </div>
          </div>
        </div>
      </TrainingProvider>
    </AppWindowContext.Provider>
  );
}

function SideMenu({ open, onNavigate, close }: {
  open: boolean;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
  close: () => void;
}) {
  const pathname = usePathname();
  const { directory } = useAccount();
  const { full, setFull } = useAppWindow();

  const items = [
    { href: "/liquid/votes", label: "My Ballot", Icon: Vote },
    { href: HUB_HREF, label: "Delegation Hub", Icon: Network },
    { href: "/liquid/representation", label: "My Representation", Icon: ChartNoAxesColumn },
    { href: "/liquid/city", label: "City Results", Icon: Landmark },
  ];
  const secondary = [
    { href: "/liquid/activity", label: "Activity", Icon: History },
    { href: profileHref(directory, directory.viewer), label: "Profile", Icon: UserRound },
    { href: "/liquid/about", label: "About this demo", Icon: Info },
  ];

  const link =
    "liquid-menu-item flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors";

  return (
    <nav
      aria-label="App"
      className={cn(
        "liquid-side-menu absolute inset-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3 md:static md:flex",
        open ? "flex" : "hidden",
      )}
    >
      <div>
        {/* On a phone the top bar has no room for the search, so it lives here. */}
        <PeopleSearch className="mb-3 sm:hidden" />
        <p className="liquid-label liquid-label-rule px-3 pb-3 pt-2">Account</p>
        {items.map(({ href, label, Icon }) => (
          <Link
            key={href}
            data-training={href}
            href={href}
            onClick={onNavigate}
            aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}
            className={link}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{label}</span>
          </Link>
        ))}
      </div>
      <div className="space-y-1">
        <Link
          href="/liquid/training"
          onClick={onNavigate}
          aria-current={pathname === "/liquid/training" ? "page" : undefined}
          className="flex items-center gap-2.5 rounded-md border border-story-axis/60 bg-[var(--ice)]/25 px-3 py-2.5 text-sm font-medium hover:bg-accent aria-[current=page]:border-story-ink"
        >
          <GraduationCap className="size-4 shrink-0" aria-hidden />
          Training
        </Link>
        <Link
          data-training="/liquid/trace"
          href="/liquid/trace"
          onClick={onNavigate}
          aria-current={pathname === "/liquid/trace" ? "page" : undefined}
          className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm text-story-accent hover:bg-accent aria-[current=page]:bg-accent"
        >
          <Route className="size-4 shrink-0" aria-hidden />
          Explore vote tracing
        </Link>
      </div>
      <div>
        {secondary.map(({ href, label, Icon }) => (
          <Link
            href={href}
            key={href}
            onClick={onNavigate}
            aria-current={pathname === href ? "page" : undefined}
            className={link}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </Link>
        ))}
        <button
          type="button"
          className={link}
          aria-pressed={full}
          onClick={() => { close(); setFull(!full); }}
        >
          {full ? (
            <Minimize className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {full ? "Exit full screen" : "View in full screen"}
        </button>
      </div>
    </nav>
  );
}

/** Find anyone in the city by name and open their profile. */
function PeopleSearch({ className }: { className?: string }) {
  const router = useRouter();
  const { directory } = useAccount();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const matches = useMemo(
    () => searchPeople(directory, query),
    [directory, query],
  );
  const shown = matches.slice(0, 6);

  const go = (id: string) => {
    setOpen(false);
    setQuery("");
    router.push(profileHref(directory, id), { scroll: false });
  };

  return (
    <div ref={ref} className={cn("relative min-w-0", className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        placeholder="Search people"
        aria-label="Search people by name"
        autoComplete="off"
        className="h-9 w-full rounded-full border bg-story-page pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && shown[0]) go(shown[0].id);
        }}
      />
      {open && query.trim() && (
        <div className={cn(DROPDOWN, "left-0 right-auto w-full sm:min-w-[17rem]")}>
          {shown.length === 0 ? (
            <p className="p-2 text-sm text-muted-foreground">
              Nobody by that name.
            </p>
          ) : (
            <ul>
              {shown.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    className="flex w-full rounded-lg p-2 text-left text-sm hover:bg-accent"
                    onClick={() => go(person.id)}
                  >
                    <PersonLine directory={directory} id={person.id} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {matches.length > shown.length && (
            <p className="liquid-label px-2 pb-1 pt-2">
              {shown.length} of {matches.length} · keep typing
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Questions closing soon and recent votes by delegates or district representatives. */
function Notifications() {
  const { scenario, directory, openVotes, preset } = useAccount();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const [recent, setRecent] = useState<HistoryEntry[] | null>(null);

  const closingSoon = useMemo(
    () =>
      (openVotes ?? []).filter(
        (entry) =>
          matchesFilter(entry, "attention", directory.viewer) &&
          entry.paper.closes_in_days <= LATE_WITHIN_DAYS,
      ),
    [openVotes, directory.viewer],
  );
  // Votes a delegate holds and has not cast, with a week or less to go.
  const unanswered = useMemo(
    () => (openVotes ?? []).filter((entry) => delegateIsLate(entry, directory.viewer)),
    [openVotes, directory.viewer],
  );
  const alerts = closingSoon.length + unanswered.length;

  useEffect(() => {
    if (!open || recent !== null) return;
    let stale = false;
    void getPersonProfileAction({ person: directory.viewer, preset: preset?.id ?? null }).then((result) => {
      if (stale) return;
      setRecent(
        (result.data?.history ?? [])
          .filter((entry) => entry.how === "delegated" || entry.how === "representative")
          .slice(0, 4),
      );
    });
    return () => {
      stale = true;
    };
  }, [open, recent, directory.viewer, preset]);

  return (
    <div ref={ref} className="shrink-0 sm:relative">
      <button
        type="button"
        className="relative rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={`Notifications, ${closingSoon.length} need you soon, ${unanswered.length} with a delegate who has not voted`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {alerts > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[0.6rem] font-semibold leading-none text-primary-foreground">
            {alerts}
          </span>
        )}
      </button>
      {open && (
        <div className={cn(DROPDOWN, "w-full max-w-[22rem] max-sm:mt-0 sm:w-[22rem]")}>
          <p className="liquid-label px-2 pb-1 pt-1.5">Needs you soon</p>
          {closingSoon.length === 0 ? (
            <p className="px-2 pb-2 text-sm text-muted-foreground">
              Nothing closes in the next week without your answer.
            </p>
          ) : (
            <ul>
              {closingSoon.map((entry) => (
                <li key={entry.question.id}>
                  <Link
                    href={`/liquid/votes/${entry.question.id}`}
                    className="block rounded-lg p-2 text-sm hover:bg-accent"
                    onClick={() => setOpen(false)}
                  >
                    <span className="block font-medium">
                      {entry.question.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {closing(entry.paper.closes_in_days)}
                      {entry.result.receipt?.representative && (
                        entry.result.receipt.choice
                          ? ` · Your representative would vote ${choiceShort(entry.question, entry.result.receipt.choice)} if voting closed now.`
                          : " · Your representative hasn’t voted either."
                      )}
                      {entry.result.inbox.votes_for_others > 0 &&
                        ` · ${entry.result.inbox.votes_for_others} other ${entry.result.inbox.votes_for_others === 1 ? "person waits" : "people wait"} on you`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {unanswered.length > 0 && (
            <>
              <p className="liquid-label mt-1 border-t px-2 pb-1 pt-3">
                Your delegate has not voted
              </p>
              <ul>
                {unanswered.map((entry) => (
                  <li key={entry.question.id}>
                    <Link
                      href={`/liquid/votes/${entry.question.id}`}
                      className="block rounded-lg p-2 text-sm hover:bg-accent"
                      onClick={() => setOpen(false)}
                    >
                      <span className="block">
                        <span className="font-medium">{entry.question.title}</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {closing(entry.paper.closes_in_days)}
                        {entry.result.receipt?.representative && (
                          entry.result.receipt.choice
                            ? ` · Your representative would vote ${choiceShort(entry.question, entry.result.receipt.choice)} if voting closed now.`
                            : " · Your representative hasn’t voted either."
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="liquid-label mt-1 border-t px-2 pb-1 pt-3">
            Decided for you
          </p>
          {recent === null ? (
            <p className="px-2 pb-2 text-sm text-muted-foreground">Loading…</p>
          ) : recent.length === 0 ? (
            <p className="px-2 pb-2 text-sm text-muted-foreground">
              Nobody has voted for you yet.
            </p>
          ) : (
            <ul>
              {recent.map((entry) => (
                <li key={entry.question_id}>
                  <Link
                    href={`/liquid/votes/${entry.question_id}`}
                    className="block rounded-lg p-2 text-sm hover:bg-accent"
                    onClick={() => setOpen(false)}
                  >
                    <span className="block">
                      <span className="font-medium">
                        {entry.how === "representative" && "Your representative "}
                        {personName(directory, entry.resolver)}
                      </span>{" "}
                      voted{" "}
                      {entry.choice === null
                        ? "nothing"
                        : choiceShort(
                            findQuestion(scenario, entry.question_id),
                            entry.choice,
                          )}{" "}
                      for you
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {entry.title} ·{" "}
                      {outcomeLabel(
                        findQuestion(scenario, entry.question_id),
                        entry.winners,
                      )}{" "}
                      · {ago(entry.closed_days_ago)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/liquid/votes"
            className="mt-1 block rounded-lg border-t p-2 pt-3 text-center text-sm text-primary hover:underline"
            onClick={() => setOpen(false)}
          >
            Open My Ballot
          </Link>
        </div>
      )}
    </div>
  );
}

/** The signed-in account, top right. */
function AccountMenu() {
  const { directory, reset, experiment, practice } = useAccount();
  const [confirmReset, setConfirmReset] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const viewer = directory.viewer;
  useEffect(() => {
    if (!open) setConfirmReset(false);
  }, [open]);

  return (
    <div ref={ref} className="shrink-0 sm:relative">
      <button
        type="button"
        className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-accent"
        aria-label="Your account"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <PersonAvatar directory={directory} id={viewer} size="sm" />
        <span className="hidden text-sm font-medium sm:block">
          {personName(directory, viewer)}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className={cn(DROPDOWN, "w-60 max-sm:mt-0")}>
          <div className="flex items-center gap-3 p-2">
            <PersonAvatar directory={directory} id={viewer} />
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-medium">
                {personName(directory, viewer)}
              </p>
              <p className="text-xs text-muted-foreground">
                {personHome(directory, viewer)}
              </p>
            </div>
          </div>
          <div className="mt-1 border-t pt-1">
            <Link
              href={profileHref(directory, viewer)}
              className="flex items-center gap-2.5 rounded-lg p-2 text-sm hover:bg-accent"
              onClick={() => setOpen(false)}
            >
              <UserRound
                className="h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              View profile
            </Link>
            <Link
              href="/liquid/training"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg p-2 text-sm hover:bg-accent"
            >
              <GraduationCap className="size-4 text-muted-foreground" aria-hidden />
              Training
            </Link>
            {!practice && !experiment && (confirmReset ? (
              <div className="mt-1 space-y-2 border-t p-2 text-sm">
                <p>Restore the initial setup? This clears your votes, delegation changes and activity.</p>
                <div className="flex justify-between gap-2">
                  <button type="button" className="p-1 underline" onClick={() => setConfirmReset(false)}>Cancel</button>
                  <button type="button" className="rounded bg-destructive px-2 py-1 text-white" onClick={() => {
                    reset();
                    setOpen(false);
                  }}>Reset demo</button>
                </div>
              </div>
            ) : (
              <button type="button" className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm hover:bg-accent" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="size-4 text-muted-foreground" aria-hidden /> Reset demo
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

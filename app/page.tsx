import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bot, Files, GitBranch, Landmark, Map, Network, SlidersHorizontal, Vote } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ApportionmentCard } from "@/components/home/apportionment-card";
import { DistrictingCard } from "@/components/home/districting-card";
import { ExpressiveCard } from "@/components/home/expressive-card";
import { LiquidCard } from "@/components/home/liquid-card";
import { MethodsCard } from "@/components/home/methods-card";
import { DemoDirectory } from "@/components/home/demo-directory";
import { DemoGrid } from "@/components/home/demo-grid";
import { SketchBackdrop } from "@/components/home/sketch/sketch-backdrop";
import {
  showcaseData,
  statusLabel,
  type Demo,
  type DemoStatus,
  type ShowcaseDemo,
} from "@/components/home/demo-types";
import { loadDistrictingCard, type DistrictingCardData } from "@/lib/districting-home-card";
import { loadLiquidCard, type LiquidCardData } from "@/lib/liquid-home-card";
import { loadHomeCardAtlas, type HomeCardAtlas } from "@/lib/methods/instrument-data";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Demos with their own animated card in the demo's visual identity; the
 * rest use the shared neutral card until theirs is built. Read the maps,
 * recorded solve and turnout comparison from the demos' data on the server.
 */
function showcaseCards(
  methodsAtlas: HomeCardAtlas,
  districting: DistrictingCardData,
  liquid: LiquidCardData
): Partial<Record<number, (demo: ShowcaseDemo) => React.ReactNode>> {
  return {
    1: (demo) => <MethodsCard demo={demo} atlas={methodsAtlas} />,
    3: (demo) => <DistrictingCard demo={demo} data={districting} />,
    4: (demo) => <ApportionmentCard demo={demo} />,
    5: (demo) => <LiquidCard demo={demo} data={liquid} />,
    6: (demo) => <ExpressiveCard demo={demo} />,
  };
}

/**
 * `number` is only an id (it keys the showcase cards) and is not shown. The
 * grid sorts by completion, title or readiness, breaking ties by
 * `impressiveness` (1 first). Readiness: voting methods such as ranked
 * choice are already used in real elections; a larger House and computed
 * districts need only a law; liquid democracy needs real-world pilots;
 * voting through preference agents is still research.
 */
const demos: Demo[] = [
  {
    number: 3,
    title: "Algorithmic districting",
    tagline: "A full 50-state district plan, computed rather than drawn.",
    description:
      "A practical proposal for every congressional district in all 50 states, computed by one algorithm from 2020 census blocks: equal population, connected districts, and no party, race or incumbent data. An explorer shows each state's map at four House sizes, and a step-by-step walkthrough follows the algorithm through Michigan, from 254,730 blocks to 13 districts within two people of equal.",
    showcase: [
      "Computational geometry",
      "Graph algorithms",
      "Geo data",
    ],
    href: "/districts",
    status: "live",
    readiness: 2,
    impressiveness: 1,
    Icon: Map,
  },
  {
    number: 1,
    title: "Voting methods",
    tagline: "Same voters, different winners.",
    description:
      "Seven voting methods, one Python package. A code explorer steps through each method's actual source beside the count it produces. Then see why the methods disagree on the same voters, open the smallest elections in which each fails a fairness criterion, map who wins where across a plane of voters, read 30,000 seeded simulations, and build your own electorate.",
    showcase: ["Voting theory", "Exhaustive search", "Spatial models", "Simulation"],
    href: "/methods",
    status: "live",
    readiness: 1,
    impressiveness: 2,
    Icon: Vote,
  },
  {
    number: 4,
    title: "Apportionment",
    tagline: "A data essay on the case for a bigger House.",
    description:
      "The House grew with the country for more than a century, then froze at 435 seats. This scrolling essay follows the evidence behind calls to expand it: how large districts have grown, how unequal they are between states, what the popular proposals would actually change, and what a larger House would cost.",
    showcase: ["Data storytelling", "Historical research", "Apportionment math"],
    href: "/apportionment",
    status: "live",
    readiness: 2,
    impressiveness: 3,
    Icon: Landmark,
  },
  {
    number: 2,
    title: "AI voting delegates",
    description:
      "I’m exploring how an AI delegate could learn my preferences and recognize when it should leave a decision to me.",
    showcase: [],
    href: "/preferences",
    status: "in-progress",
    readiness: 4,
    impressiveness: 4,
    Icon: Bot,
  },
  {
    number: 6,
    title: "Expressive ballots",
    tagline: "What does a yes or no leave unsaid?",
    description:
      "Answer Colorado's 2022 income-tax question with a traditional yes/no ballot and a richer preference curve. Explore 100 voters' curves, see how different preferences compress into the same binary choice, then combine those same ballots into a tax rate under an explicit mean-score rule.",
    showcase: ["Preference elicitation", "Interactive visualization", "Social choice"],
    href: "/expressive",
    status: "live",
    readiness: 3,
    impressiveness: 6,
    Icon: SlidersHorizontal,
  },
  {
    number: 5,
    title: "Liquid democracy",
    tagline: "A study of how often delegates vote the way you would.",
    description:
      "Across 200 simulated cities, this essay investigates how to make liquid democracy work better. Explore how voting records can help you choose delegates, how AI routes questions to topics you define, and when your elected representative steps in. Try these mechanisms yourself in the companion app.",
    showcase: [
      "Decision-model routing",
      "Graph algorithms",
      "Simulation",
    ],
    href: "/liquid",
    status: "live",
    readiness: 3,
    impressiveness: 5,
    Icon: Network,
  },
  {
    number: 7,
    title: "U.S. Government Transparency App",
    description:
      "An attempt to create a single application to maximize the transparency of the United States Government under the current paradigm.",
    showcase: [],
    href: null,
    status: "planned",
    readiness: 3,
    impressiveness: 7,
    Icon: Files,
  },
  {
    number: 8,
    title: "The Human Capability Tree",
    description:
      "Who can afford to keep the lights on? Who can cast a vote? I’m exploring how those capabilities spread and what makes them last.",
    showcase: [],
    href: "/capabilities",
    status: "in-progress",
    readiness: 4,
    impressiveness: 8,
    Icon: GitBranch,
  },
];

const statusVariant: Record<
  DemoStatus,
  "default" | "secondary" | "outline"
> = {
  live: "default",
  "in-progress": "secondary",
  planned: "outline",
};

/**
 * On smaller screens, show direct links before the introduction and sortable
 * previews. The demo pages use the same navigation order in the header.
 */
export default async function LandingPage() {
  const [methodsAtlas, districting, liquid] = await Promise.all([
    loadHomeCardAtlas(), loadDistrictingCard(), loadLiquidCard(),
  ]);
  const cards = showcaseCards(methodsAtlas, districting, liquid);
  return (
    <main className="relative isolate min-h-dvh overflow-x-clip bg-white text-site-navy">
      <SketchBackdrop />
      <div className="container mx-auto max-w-7xl px-4 pt-7 pb-24 lg:pt-12 [@media(max-height:32rem)]:max-lg:pt-3">
        {/* data-sketch-avoid marks what the background sketches keep clear of. */}
        <header className="mx-auto max-w-5xl text-center max-lg:[text-shadow:0_0_5px_white,0_0_10px_white]" data-sketch-avoid>
          <h1 className="text-[clamp(1.875rem,9vw,2.25rem)] leading-[1.05] font-semibold tracking-[-0.035em] text-balance lg:text-6xl [@media(max-height:32rem)]:max-lg:text-[1.625rem]">{SITE_NAME}</h1>
          <p className="mt-2 text-sm text-site-navy/70 lg:hidden [@media(max-height:32rem)]:hidden">Explore how votes become decisions.</p>
        </header>

        <DemoDirectory />

        <section
          aria-label="About this project"
          data-sketch-avoid
          className="relative mx-auto mt-6 max-w-5xl rounded-2xl border border-site-navy/10 bg-white/85 px-5 py-5 shadow-[0_18px_50px_-30px_rgb(13_23_38/0.35)] backdrop-blur-md sm:px-8 sm:text-center lg:mt-8"
        >
          <div
            aria-hidden
            className="absolute inset-x-10 -top-px h-px bg-[linear-gradient(90deg,transparent,var(--color-site-aqua),var(--color-site-blue),var(--color-site-rose),var(--color-site-sun),transparent)]"
          />
          <p className="text-[15px] leading-relaxed text-pretty text-site-navy/85 sm:text-base">
            Democracy has come a long way since its beginnings in ancient
            Athens. A less-told part of that story is the ideas and technology
            behind its mechanics: how votes are cast, counted and turned into
            representation. Elections have grown more efficient and far more
            inclusive, yet the systems most of us vote in still fall well short
            of what social choice theory shows is possible. The demos below
            explore ideas and systems that I believe could close some of that
            gap.
          </p>
          <div aria-hidden className="mx-auto my-3.5 flex w-44 items-center gap-2">
            <span className="h-px flex-1 bg-site-navy/10" />
            <span className="size-1.5 rounded-full bg-site-blue" />
            <span className="size-1.5 rounded-full bg-site-aqua" />
            <span className="size-1.5 rounded-full bg-site-rose" />
            <span className="size-1.5 rounded-full bg-site-sun" />
            <span className="h-px flex-1 bg-site-navy/10" />
          </div>
          <p className="text-[13px] leading-relaxed text-balance text-site-navy/60">
            This is a personal portfolio project. Nothing here runs a real
            election or produces a binding result; the demos use public data
            and simulations to show what each idea could do.
          </p>
        </section>

        <DemoGrid
          items={demos.map((demo) => {
            const showcase = cards[demo.number];
            return {
              id: demo.number,
              title: demo.title,
              status: demo.status,
              readiness: demo.readiness,
              impressiveness: demo.impressiveness,
              card: showcase ? showcase(showcaseData(demo)) : <DemoCard demo={demo} />,
            };
          })}
        />
      </div>
    </main>
  );
}

function BallotReviewExample() {
  // Illustrative measure numbers for the proposed six-of-24 experiment.
  const review = new Set([2, 8, 11, 13, 18, 22]);
  return (
    <figure className="my-auto space-y-4 py-3">
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            className={cn(
              "flex aspect-square items-center justify-center rounded-md border text-sm tabular-nums",
              review.has(i + 1)
                ? "border-blue-800 bg-blue-800 font-semibold text-white"
                : "border-slate-200 bg-slate-50 text-slate-500"
            )}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <figcaption className="text-sm leading-relaxed text-pretty">
        If I can only read six of the 24 measures on my ballot, can the AI pick
        the six it’s most likely to get wrong?
      </figcaption>
    </figure>
  );
}

function DemoCard({ demo }: { demo: Demo }) {
  const { Icon } = demo;
  const isClickable = demo.href !== null;
  const hasBallotExample = demo.href === "/preferences";
  const researchNote = hasBallotExample || demo.href === "/capabilities";

  const card = (
    <Card
      className={
        isClickable
          ? "h-full transition-shadow hover:shadow-md"
          : "h-full opacity-75"
      }
    >
      <CardHeader>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <div className="rounded-lg bg-muted p-2">
            <Icon className="h-5 w-5" />
          </div>
          <CardTitle className="text-lg @max-xs/card-header:col-span-full">{demo.title}</CardTitle>
          <Badge
            className="@max-xs/card-header:col-start-3 @max-xs/card-header:row-start-1 @xs/card-header:self-start"
            variant={statusVariant[demo.status]}
          >
            {statusLabel[demo.status]}
          </Badge>
        </div>
        {demo.tagline && (
          <CardDescription className="pt-2 text-sm font-medium text-foreground">
            {demo.tagline}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className={hasBallotExample ? "flex flex-1 flex-col gap-4" : "space-y-4"}>
        <p className={cn("text-sm text-muted-foreground", isClickable && !researchNote && "home-card-description")}>
          {demo.description}
        </p>
        {hasBallotExample && <BallotReviewExample />}
        {demo.showcase.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {demo.showcase.map((tag) => (
              <Badge key={tag} variant="outline" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>
        )}
        {isClickable && (
          <div className="flex items-center gap-1 text-sm font-medium text-primary">
            {researchNote ? "Read research notes" : "Open demo"}
            <ArrowRight className="h-4 w-4" />
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (isClickable && demo.href) {
    return (
      <Link href={demo.href} className="block h-full">
        {card}
      </Link>
    );
  }

  return card;
}

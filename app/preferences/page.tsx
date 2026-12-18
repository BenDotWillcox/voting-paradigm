import type { Metadata } from "next";
import Link from "next/link";
import { ResearchLinks, researchLinkStyle } from "@/components/research-links";

const title = "When should an AI hand my vote back?";
const classroom = "https://freesystems.substack.com/p/training-ai-to-govern-for-us";
const benchmark = "https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/synthetic_v1";
const survey = "https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/X11EP6";

export const metadata: Metadata = {
  title,
  description:
    "Research notes on how an AI delegate could learn a voter’s preferences, recognize likely mistakes and leave those decisions to the voter.",
};

const reading = [
  {
    heading: "AI and political representation",
    links: [
      ["Training AI to Govern for Us — Andy Hall", classroom],
      ["What Happens When Anyone Can Be Your Representative? — Hall and Miyazaki (PDF)", "https://andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf"],
      ["Language Agents as Digital Representatives in Collective Decision-Making — Jarrett et al.", "https://arxiv.org/abs/2502.09369"],
      ["The Political Economy of Multi-Agent Governance — Hall et al.", "https://www.anthropic.com/research/multi-agent-governance"],
    ],
  },
  {
    heading: "Learning preferences and when to defer",
    links: [
      ["Bayesian Active Learning for Classification and Preference Learning — Houlsby et al.", "https://arxiv.org/abs/1112.5745"],
      ["Consistent Estimators for Learning to Defer to an Expert — Mozannar and Sontag", "https://proceedings.mlr.press/v119/mozannar20b.html"],
    ],
  },
] as const;

export default function PreferencesPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-10 px-5 py-10 sm:px-8 sm:py-16">
      <header className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="leading-7">
          Suppose I vote to raise the minimum wage from $9 to $12 an hour.
          A year later there’s a proposal to raise it to $18. What should my
          AI delegate do this time? Maybe I wanted $18 all along.
          Maybe $12 was exactly where I wanted to stop.
        </p>
        <p className="leading-7">
          A follow-up question could clear that up. But if I have to walk
          my delegate through every decision, I might as well vote myself.
          In <a className={researchLinkStyle} href={benchmark}>one experiment</a>,
          I gave two preference models 25 questions each to learn what a
          simulated voter valued. Both made better predictions on average
          when they asked about the trade-offs they were least sure of
          than when they chose questions at random.
        </p>
        <p className="leading-7">
          In <a className={researchLinkStyle} href={classroom}>Andy Hall’s classroom experiment</a>,
          each student trained an AI delegate. Across ten shareholder
          proposals, the delegates matched the students’ votes 62% of the
          time on average. Could they have spotted which decisions to leave
          to the students?
        </p>
      </header>

      <section className="max-w-2xl space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">What I’d test next</h2>
        <p className="leading-7">
          Say there are 24 measures on my ballot and I only have time to read
          six. Which six should my delegate hand back? I’d try this with
          responses from the{" "}
          <a className={researchLinkStyle} href={survey}>2024 Cooperative Election Study</a>.
          I’d show the AI 12 of each person’s answers, have it predict 24 more,
          then ask it to flag the six it’s most likely to get wrong.
        </p>
        <p className="leading-7">
          With the actual answers in hand, I could check whether those six
          catch more mistakes than six picked at random. I’m especially curious
          about the times a voter breaks with the majority. If thousands of
          us use the same AI, could it make the same mistake often enough to
          flip the outcome? That’s where this connects to my{" "}
          <Link className={researchLinkStyle} href="/liquid/study#proposals">liquid democracy study</Link>.
        </p>
      </section>

      <section>
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Papers and other reading</h2>
        <div className="grid gap-8 md:grid-cols-2">
          {reading.map(({ heading, links }) => (
            <div key={heading}>
              <h3 className="mb-3 font-semibold">{heading}</h3>
              <ResearchLinks links={links} />
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-2xl font-semibold tracking-tight">Data and experiments</h2>
        <ResearchLinks links={[
          ["2024 Cooperative Election Study — individual policy responses", survey],
          ["OvertonBench — written opinions and votes on other participants’ statements", "https://huggingface.co/datasets/elinorpd/overtonbench"],
          ["My preference model simulations — code, assumptions and results", benchmark],
        ]} />
      </section>
    </main>
  );
}

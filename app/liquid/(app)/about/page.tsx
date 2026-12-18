import type { Metadata } from "next";
import { ago, percent, span } from "@/components/liquid/people";
import { getDelegationScenario } from "@/lib/delegation-api";
import type { DelegationScenario } from "@/types/delegation";

export const metadata: Metadata = { title: "About · Liquid democracy" };

export default async function LiquidAboutPage() {
  const scenario = await getDelegationScenario().catch(() => null);

  return (
    <article className="max-w-3xl space-y-7 font-story-serif text-lg leading-relaxed text-story-ink-2 [&_dl]:font-sans [&_h2]:text-foreground [&_table]:font-sans">
      <header className="space-y-1">
        <p className="liquid-label liquid-label-rule">About</p>
        <h2>What this demo is</h2>
      </header>
      <p>
        Direct democracy asks every voter to research every question. Representative democracy
        gives you one person for everything. Liquid democracy sits between them: you hand
        particular kinds of decisions to people you trust, keep the rest, and can take any of
        it back. This demo is an account in a city that votes that way.
      </p>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">Two ways to delegate</h3>
        <p>
          In the Hub you can choose a different delegate for each topic or one personal proxy
          for every question you skip. Switching to a proxy saves your topic choices and
          shows how open votes would work if the city used proxy chains. Each proxy can
          pass your vote to their own proxy. You can switch back at any time.
        </p>
        <p>
          Residents use the same rule to choose a proxy as they do to choose a topic delegate.
          They compare candidates across their whole voting record. Anyone choosing a proxy
          can consider you if you have a record, even if they haven’t handed you a topic.
          You can choose someone by name even without a shared record. Closed results never change.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">How the comparisons work</h3>
        <p>
          Each district elects a representative. The Hub, editor and scorecard all use the
          same rule for skipped questions. If a delegation chain finds no ballot, the
          original voter’s representative steps in. The tracer lets you compare what
          would count with and without this fallback. The simulation records each
          representative’s ballot in office separately from their personal vote. Their
          profile shows both.
        </p>
        <p>
          Simulated residents use the same comparisons you see in the Hub. Each resident checks
          how often a candidate would have matched the votes they cast before delegation.
          For a topic delegate, only votes on that topic count. If a resident never voted
          on bike lanes, their votes on transportation in general can’t fill that gap.
        </p>
        <p>
          If a candidate skipped a question, the comparison uses the ballot cast by
          the resident’s district representative. If both skipped it, that counts as a miss. Empirical Bayes
          adjusts for luck by pulling estimates based on short records closer to the city
          average. Candidates and representatives have separate averages. Residents choose
          the top candidate only if their adjusted estimate beats the representative’s.
          A tie with the representative means no delegation.
        </p>
        <p>
          My Representation replays closed votes. Agreement measures how often the Yes or No
          vote that counted for you matched your simulated choice on questions you skipped.
          Voting Coverage measures how often someone cast a vote for you on those same questions.
          Select a bar segment to see which votes came from your delegate, a proxy, someone
          further down the chain, or your district representative. Uncast votes count as
          misses for both measures.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">How your vote counts</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="font-medium text-foreground">Matching a question to a topic.</span>{" "}
            Personal proxies skip this step. Categories are whatever each voter writes, so there is no shared list to file a
            question under. A hosted decision model
            {scenario ? ` (${scenario.model})` : ""} answers one yes/no question per category:
            is this ballot question about it? Code then applies a fixed rule. Categories under
            the {scenario ? scenario.threshold : 0.7} threshold drop out, a narrower category
            overrules a broader one it sits inside, the highest score left wins, and if nothing
            is left your representative’s ballot counts unless you vote or abstain.
          </li>
          <li>
            <span className="font-medium text-foreground">Processing an election.</span> A
            ballot is issued only to the residents of its jurisdiction. Each resident&apos;s vote
            on each question is routed separately. Vote yourself and your ballot takes
            priority. Otherwise, each person who hasn’t voted can pass the question on.
            The first person in the chain who has voted decides for everyone who reaches
            them, even across district or city lines. If nobody votes, your own district
            representative’s ballot counts. If they also miss the question, your vote goes
            uncast. Open votes show what would count if voting closed now.
          </li>
          <li>
            <span className="font-medium text-foreground">Loops.</span> Two people can
            choose each other for the same topic. If one votes, that ballot counts for
            both. If both vote, each keeps their own ballot. If nobody in a loop votes,
            each vote goes to its original voter’s district representative. That includes
            votes that entered the loop from outside it.
          </li>
          <li>
            <span className="font-medium text-foreground">Abstaining.</span> Choose to abstain
            to leave your own vote uncast. Nobody can cast it on your behalf. Other voters’
            chains can still pass through you. Withdrawing a direct vote restores the usual
            delegation and representative rules.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">How custom categories work</h3>
        <p>
          When you review a new category, Jev scores it against open questions and compares it
          with the other topics you delegate. Jev sees the wording of the questions and
          categories. Your delegates’ names and your ballots stay out of those requests.
          Please leave personal information out of your categories.
        </p>
        <p>
          You can also ask Jev to check past questions. When choosing a delegate, score the
          questions from before delegation to find people who voted like you on that topic.
          The change preview and My Representation use a separate set of later, closed questions to
          show how your choices would have worked. Each comparison waits for its own set of
          scores to be complete.
        </p>
        <p>
          Checking history uses the demo’s Jev credits. You can pause and resume after a batch.
          The demo server saves the wording and scores for reuse, even if you cancel the
          delegation. Reviewing the same wording uses those scores again. If scoring is
          unavailable, you can still choose categories with complete records. Closed votes
          stay as they were.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">What is made up</h3>
        {scenario ? (
          <MadeUp scenario={scenario} />
        ) : (
          <p>
            Everything about the city: its people, its measures and how each person votes.
            None of it says how real voters would behave.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">What was measured</h3>
        <p>
          The decision model is not repeatable to the last digit, so its first answer to each
          question is recorded and every run replays the record. On a labelled set of 68
          questions and 30 categories, routing at the 0.7 threshold sent 4 of 292 delegated
          votes to a category the question was not about, and kept 21 of 309 votes that had an
          acceptable category. One author wrote both the categories and the labels, so those
          rates reflect the labels as well as the model.
        </p>
        <p>
          People write the same category in different words. A vote only ever moves under the
          words its voter wrote, but profiles and suggestions count wordings together when the
          decision model says each one sits inside the other. Of 20 extra wordings written for
          this city, it grouped 16 with the category they were written beside and read the
          other 4 as broader or narrower (“tax policy” as part of “all things taxes”, for
          one). It grouped no two categories that were written as different things. The same
          author wrote the wordings, so this is a small check, not a measurement.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-2xl font-medium tracking-tight text-story-ink">What it leaves out</h3>
        <p>
          Sign-in, identity checks, ballot secrecy and anything a real election needs to be
          trusted. Votes are public here, which is what makes a delegate&apos;s record readable
          and is also a real cost. Your changes are kept in this browser only. The city stays
          on the same simulated day, so the open questions remain available to try.
        </p>
      </section>
    </article>
  );
}

/** The city's made-up parts, with every number read from the scenario. */
function MadeUp({ scenario }: { scenario: DelegationScenario }) {
  const history = scenario.history;
  const districts = scenario.jurisdictions.filter((place) => place.area !== null);
  const residents = scenario.persons.filter(
    (person) => person.home !== null && person.id !== scenario.viewer
  );
  const sizes = new Set(
    districts.map((place) => residents.filter((person) => person.home === place.id).length)
  );
  const outsiders = scenario.persons.filter((person) => person.home === null).length;
  const incoming = scenario.delegations.filter((link) => link.delegate === scenario.viewer).length;
  const years = Math.round((history.switch_day - history.first_closed_day) / 365);
  const earliest = Math.min(0, ...scenario.viewer_changes.map((change) => change.day));

  return (
    <>
      <p>
        {scenario.city} is an invented city with{" "}
        {sizes.size === 1
          ? `${districts.length} districts of ${[...sizes][0]} residents`
          : `${residents.length} residents in ${districts.length} districts`}
        , plus your account. The {outsiders} people outside the city have no local voting
        record, but you can choose them manually. The simulation uses the same seed
        ({scenario.seed}) each time.
      </p>
      <p>
        How someone votes depends on their position on three issues, their district’s lean
        and how close they live to a proposal’s site. Each person has a chance of voting
        that varies with the question. If at least {history.trusted_by} people hand them a
        category, their base chance of voting rises to {percent(history.delegate_turnout)}.
      </p>
      <p>
        Before delegation, residents voted directly on {history.questions} questions across{" "}
        {history.papers} ballot papers over about {years} years. The city switched to
        delegation {ago(-history.switch_day)}. The {districts.length} elected representatives
        don’t delegate, and some residents opt out. Together, {history.kept_everything} residents
        considered no topics. Each of the other {history.choosing} considered between{" "}
        {history.fewest_considered} and {history.most_considered} topics.
      </p>
      <p className="font-medium">How residents handled {history.considered} opportunities to delegate</p>
      <dl className="divide-y text-sm">
        {[
          ["Handed to the top candidate", history.delegated],
          ["No past votes on the topic", history.no_record],
          ["Nobody beat the district representative", history.no_improvement],
        ].map(([label, count]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt>{label}</dt>
            <dd className="font-medium tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
      <p>
        Among the {history.delegated} delegations, {history.reciprocal_pairs}{" "}
        {history.reciprocal_pairs === 1 ? "pair of residents chose" : "pairs of residents chose"}{" "}
        each other for the same topic.
      </p>
      <p>
        The demo adds {incoming} example delegations to you so you can try voting for others.
        Your account also starts with {scenario.viewer_delegations.length} delegations made
        over the last {span(-earliest)}. These examples are separate from the choices above.
        Some residents chose a delegate later or switched between people tied for first place.
        The number of topics, the opt-outs and turnout are assumptions specific to this demo.
      </p>
    </>
  );
}

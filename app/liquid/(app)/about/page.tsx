import type { Metadata } from "next";
import { ago, percent, span } from "@/components/liquid/people";
import { getDelegationScenario } from "@/lib/delegation-api";
import type { DelegationScenario } from "@/types/delegation";

export const metadata: Metadata = { title: "About · Liquid democracy" };

export default async function LiquidAboutPage() {
  const scenario = await getDelegationScenario().catch(() => null);

  return (
    <article className="max-w-3xl space-y-6 leading-relaxed">
      <h2 className="text-2xl font-semibold tracking-tight">What this demo is</h2>
      <p>
        Direct democracy asks every voter to research every question. Representative democracy
        gives you one person for everything. Liquid democracy sits between them: you hand
        particular kinds of decisions to people you trust, keep the rest, and can take any of
        it back. This demo is an account in a city that votes that way.
      </p>

      <section className="space-y-2">
        <h3 className="text-lg font-semibold">The three parts it has to get right</h3>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            <span className="font-medium text-foreground">Which category a question belongs to.</span>{" "}
            Categories are whatever each voter writes, so there is no shared list to file a
            question under. A hosted decision model
            {scenario ? ` (${scenario.model})` : ""} answers one yes/no question per category:
            is this ballot question about it? Code then applies a fixed rule. Categories under
            the {scenario ? scenario.threshold : 0.7} threshold drop out, a narrower category
            overrules a broader one it sits inside, the highest score left wins, and if nothing
            is left the vote stays with the voter.
          </li>
          <li>
            <span className="font-medium text-foreground">Processing an election.</span> A
            ballot is issued only to the residents of its jurisdiction. Each resident&apos;s vote
            on each question is routed separately, and whoever receives it applies their own
            delegations in turn. The person a vote ends with can live in another district or
            outside the city. A ballot counted for you is a copy of that person&apos;s ballot;
            there are no weighted votes.
          </li>
          <li>
            <span className="font-medium text-foreground">Loops.</span> A delegation that would
            hand a category straight back around a circle is refused when you make it. A loop
            that only appears for some questions, between differently worded categories, is
            allowed with a warning; when it happens, everyone on the loop keeps their own
            decision. Every vote therefore ends with exactly one person.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-lg font-semibold">What is made up</h3>
        {scenario ? (
          <MadeUp scenario={scenario} />
        ) : (
          <p className="text-muted-foreground">
            Everything about the city: its people, its measures and how each person votes.
            None of it says how real voters would behave.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-lg font-semibold">What was measured</h3>
        <p className="text-muted-foreground">
          The decision model is not repeatable to the last digit, so its first answer to each
          question is recorded and every run replays the record. On a labelled set of 68
          questions and 30 categories, routing at the 0.7 threshold sent 4 of 292 delegated
          votes to a category the question was not about, and kept 21 of 309 votes that had an
          acceptable category. One author wrote both the categories and the labels, so those
          rates reflect the labels as well as the model.
        </p>
        <p className="text-muted-foreground">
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
        <h3 className="text-lg font-semibold">What it leaves out</h3>
        <p className="text-muted-foreground">
          Sign-in, identity checks, ballot secrecy and anything a real election needs to be
          trusted. Votes are public here, which is what makes a delegate&apos;s record readable
          and is also a real cost. Your changes are kept in this browser only. Deadlines count
          from the day you open the page.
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
  const years = Math.round((history.switch_day - history.first_closed_day) / 365);
  const earliest = Math.min(0, ...scenario.viewer_changes.map((change) => change.day));

  return (
    <>
      <p className="text-muted-foreground">
        Everything about the city. The network is synthetic and seeded (seed {scenario.seed}):{" "}
        {sizes.size === 1
          ? `${districts.length} districts of ${[...sizes][0]} residents`
          : `${residents.length} residents in ${districts.length} districts`}
        , {outsiders} people outside the city who can still be delegates, and you. Names are
        invented. The measures are invented too. How each person votes comes from a toy model:
        a position on three issues, a lean for each district and a pull from living near a
        measure&apos;s site. Not everyone votes on everything; each person has a seeded chance
        of filling in a question, so a vote that ends with someone who did not vote is an
        abstention. Anyone handed a category by at least {history.trusted_by} people votes{" "}
        {percent(history.delegate_turnout)} of the time.
      </p>
      <p className="text-muted-foreground">
        Before delegation, {scenario.city} voted on every question directly:{" "}
        {history.questions} questions on {history.papers} papers over about {years} years,
        until {ago(-history.switch_day)}. Those ballots are each resident&apos;s record. When
        the city switched, {history.kept_everything} of its {residents.length} residents kept
        every decision. Each of the other {history.choosing} considered handing over between{" "}
        {history.fewest_considered} and {history.most_considered} categories, and for each
        chose the resident whose past votes on that topic agreed with theirs most, by the
        study&apos;s rule: the lower end of an 80% credible interval for agreement, a missed
        vote counting against. A topic with fewer than {history.own_record} past questions of
        its own is judged on the broad topic it sits inside. A category was handed over only
        when the best match reached an acceptance level, set as in the study at the strictest
        that leaves at most {percent(history.overhead_cap)} of those residents&apos; past
        decisions with them: {history.acceptance.toFixed(2)} here
        {history.feasible ? "" : ", where no level reached that bound"}. Of{" "}
        {history.considered} categories considered, {history.delegated} were handed over
        {history.refused > 0 &&
          `; ${history.refused} more would have closed a loop and were refused`}
        . People outside the city have no record, so no resident chose them.
      </p>
      <p className="text-muted-foreground">
        The share who keep every decision and the number of categories each person considers
        are assumptions chosen to make delegation visible. Your account starts with{" "}
        {scenario.viewer_delegations.length} delegations made over the last{" "}
        {span(-earliest)} so there is something to look at. None of it says
        how real voters would behave.
      </p>
    </>
  );
}

# CLAUDE.md

Guidance for Claude Code working in this repository. This is a living document — edit it when architecture changes, not the other way around.

## What this project is

**Future Democratic Systems Lab is a portfolio of demos exploring potential improvements to democratic voting.** Each demo isolates a specific friction that has blocked better voting practice from being adopted at scale, and shows how modern technology — AI agents, statistical preference modeling, optimization, network analysis — could plausibly dissolve it. The demos share infrastructure (one repo, one Next.js shell, one FastAPI service, one DB) but are conceptually independent: each is a self-contained answer to one objection against electoral reform.

The umbrella thesis: the gap between *what voting theory recommends* and *what real polities use* is technological as much as political. Better methods, better districts, better delegation, better preference articulation — none have spread because the practical machinery wasn't there. This project builds parts of that machinery as proofs of concept.

**This is a portfolio project**, not a product. The audience is AI/ML
engineers evaluating the author's work. Synthetic personas drive development
benchmarks; final preference evidence may include one explicitly labeled
personal case study and a separately approved small opt-in pilot. There are no
real elections, binding outcomes, production accounts, auth-hardening, crypto,
identity verification, or scale requirements. Optimization target:
*demonstrated judgment, clean architecture, and depth in AI engineering,
statistical modeling, and systems design.*

### The demos

Each demo is a top-level route in the web app and a domain package on the Python side. Demos can compose where it falls out naturally (e.g. an electorate produced by the districting demo can feed the methods comparison) but each must stand alone as a portfolio artifact.

| # | Demo | Route | Status | Core showcase |
|---|------|-------|--------|---------------|
| 1 | **Voting methods comparison** — same ballots, multiple resolution methods, side-by-side winners | `/methods` (instrument) | Instrument, paradox gallery, atlas and simulation built | Voting theory rigor, electoral criteria, reproducibility |
| 2 | **Agent voting via preference models** — LLM-elicited preference posterior; agent casts a ballot under uncertainty | `/preferences` | In progress | Bayesian inference, embeddings, active learning, LLM orchestration |
| 3 | **Algorithmic districting** — fair, transparent district maps under explicit constraints | `/districts` | One page: the nine-chapter Michigan algorithm walkthrough (`prompts/demo-3-explainer.md`), ending in enacted-map and gerrymander comparisons, followed by the 50-state block-plan explorer | Optimization, graph algorithms, geo data, fairness metrics |
| 4 | **Apportionment** — how many seats each state gets, and how House size drives interstate district inequality | `/apportionment` (story), `/apportionment/explore` | Live; methods comparison deferred | Apportionment math, data storytelling, reproducibility |
| 5 | **Liquid democracy** — voters hand self-written categories of decisions to people they trust; each ballot question is routed per voter | `/liquid` (the story, ending with the account app's hub), `/liquid/study` (the full study), `/liquid/votes`, `/liquid/people/[username]` | Walkthrough content complete (verdict, mechanism, result, edges, ladder, attendance, sweeps, costs, outcomes, the exploratory handover curve and wrong-ballot table, proposals, limits, methods); `/liquid` is now a story drawn from it, opening with a video (to be recorded) and its readable version, then three parts, with the full study at `/liquid/study`; plain until its styling pass. Account app built: a hub node graph of incoming and outgoing delegations, Incoming Votes, profiles with stats and voting history, people search and notifications, recommendations, a scorecard and preset scenarios, on the core package, Jev router evaluation, nested-category rule and API. The fixed model behind the essay (`prompts/demo-5-model.md`) is built and its runs published (`eval/benchmarks/delegation_model_v1/`) | Decision-model routing, graph algorithms, simulation |
| 6 | **Expressive ballots** — question-specific interfaces for directly declared utility | `/expressive` | In progress; tax ballot and same-electorate results walkthrough | Preference elicitation, constrained interaction, explicit aggregation assumptions |

Apportionment was split out of districting (2026-09-29): it answers a
different question (seats per state, not lines within a state) with
different evidence. It is intentionally listed last among built demos
because its technical surface is the lightest; comparing apportionment
methods (Hamilton, Jefferson/D'Hondt, Webster/Sainte-Laguë,
Huntington–Hill) and their paradoxes is a candidate deepening, not yet
planned. Its Python code lives in the `apportionment/` package.

The list is open — additional demos can be added as peer packages without disturbing existing ones. New demos must justify themselves by isolating a *distinct* friction with a *distinct* technical showcase; otherwise they're noise.

### Explicitly out of scope

- Real elections, binding outcomes, cryptographic voting
- Real user accounts, identity verification, multi-tenancy
- Mobile apps, on-chain anything, production-grade ops
- A "grand unified" demo that ties everything together — let each speak for itself; cross-demo composition is opportunistic, not architectural

## Working with the user

- **Domain expertise:** the user knows voting theory deeply. Ask clarifying questions about electoral behavior rather than assuming. Cite criteria (Condorcet, monotonicity, IIA, etc.) when discussing trade-offs.
- **Reviews code before committing:** walk through logic when requested; don't bundle unrelated changes.
- **Python > TypeScript for numerical/ML work:** scipy, numpy, PyTorch ecosystem. TypeScript is for the web frontend only.
- **Git workflow:** feature branches + PRs. Never commit without asking.
- **Project review skills:** use the focused checklists under `.claude/skills/`
  for database, Server Action, voting-package, voting-method, and PR-review
  work.

## Architecture

Two processes. One web app, one Python service.

```
┌─────────────────────┐        ┌──────────────────────────────┐
│ Next.js 15 (App     │◄──────►│ FastAPI (Python 3.11)        │
│ Router) + React 18  │  HTTP  │ One service, one router/demo │
│ Routes: /methods,   │        │  /api/voting/...             │
│ /preferences,       │        │  /api/preferences/...        │
│ /districts (future),│        │  /api/districting/... (future)│
│ /liquid             │        │  /api/delegation/...          │
│ Server Actions →    │        │  /api/personas/...    (future)│
│ Python API client   │        │  /api/agents/...      (future)│
└──────────┬──────────┘        └────────────┬─────────────────┘
           │                                │
           ▼                                ▼
    ┌──────────────────────────────────────────┐
    │ PostgreSQL (Drizzle ORM, single schema)  │
    │  - Next.js owns writes via Server Actions│
    │  - Python reads only (never writes DB)   │
    └──────────────────────────────────────────┘
```

**Why two processes, not one:**
- Next.js owns UI, routing, forms, auth boundary, and DB writes
- Python owns numerical modeling (scipy/numpy), voting resolution logic, LLM orchestration, and simulation
- The boundary forces clean contracts (Pydantic request/response models, typed TS clients) which doubles as portfolio signal

**Why one Python process, not two:** the previous split (`voting/api` on :8000, `preferences/api` on :8001) had no justification beyond accidental evolution. One FastAPI app with multiple routers is simpler to run, document, and demonstrate.

**Why Python never writes the DB:** single source of authority. Server Actions handle persistence; Python receives state and returns updated state, stateless per-call. This keeps the transactional story simple and makes Python endpoints trivially reproducible given an input state.

## Repository layout

```
.claude/skills/              Versioned project review checklists
app/                        Next.js App Router pages (demo stories, the /methods instrument, the /districts explorer)
components/                 React components (domain subfolders + ui/ for shadcn)
  story/                    Scrollytelling kit: layout, Scrolly, figures, chart primitives
actions/                    Server Actions — "use server", return ActionResult<T>
db/
  schema/                   Drizzle table definitions (one file per domain)
  queries/                  Pure DB functions — no revalidation, throw on error
  migrations/               Drizzle-generated SQL + journal (never hand-edit)
lib/
  *-api.ts                  Typed clients for the Python service (server-only)
  validations/              Zod schemas (form + JSONB boundary validation)
types/                      Shared TS types
voting/                     Python: pure voting methods + ballot types       [demo 1]
preferences/                Python: preference modeling                       [demo 2]
personas/                   Python: simulated voter generation               (future) [demo 2]
agents/                     Python: agent voting policies                    (future) [demo 2]
districting/                Python: redistricting algorithms                          [demo 3]
apportionment/              Python: House apportionment + essay analyses              [demo 4]
delegation/                 Python: liquid democracy routing, loop rule, vote copying, the model [demo 5]
expressive/                 Python: scalar ballots + synthetic electorate             [demo 6]
eval/                       Python: synthetic + human-measure evaluation       [cross-demo]
api/                        Python: FastAPI app, one router per demo
prompts/                    Project scope + documentation
```

**Domain packages are import-isolated.** `voting/` does not import `preferences/`; `districting/` does not import `delegation/`. `api/` imports every domain but domains do not import `api/`. No circular deps; every package is testable without the HTTP layer.

**`voting/` and `apportionment/` are foundational primitives, not demo-specific packages.** Other demo packages MAY import them: liquid democracy resolves delegated tallies with `voting/`; districting may simulate within-district elections; agent voting casts ballots tallied by voting methods; districting needs seat counts per state from `apportionment/`. These are the only cross-demo dependencies allowed by default — everything else is independent, and the primitives themselves import no demo package.

**All other demo packages are mutually isolated.** `preferences/` does not import `districting/`; `delegation/` does not import `preferences/`. If a demo's *UI* wants to compose another demo's results, it does so at the API or Server Action layer, not by reaching into another demo's Python package. Shared types that genuinely belong to multiple demos (e.g. an `Electorate` definition) get lifted into a small, clearly-named shared package rather than living inside one demo's namespace.

## Data model

The schema grows per-demo. Each demo owns its own tables, namespaced by clear prefixes (`measure_*`, `preference_*`, future `district_*`, `delegation_*`). Cross-demo joins are allowed but go through small, deliberate shared tables (`user`, `electorate`) that genuinely belong to more than one demo.

### Shared (used by ≥2 demos)

- **`user`** — actors (simulated personas authored by one real user). Used everywhere voters appear.
- **`domain`, `program`** — two-level topic taxonomy. Used for measure filtering (demo 1). Demo 5 does not reuse it: delegation categories are voter-written text.
- **`electorate`** — a named simulated population with generation parameters and a seed. Reproducible. Used by demos 1, 2, 3, and 5 — different demos populate it from different sources (synthetic preference distributions, geo-grounded sampling, etc).

### Demos 1 + 2 (methods comparison + agent voting)

These two demos share the ballot-measure backbone because demo 2 is structurally "demo 1 + a preference-driven agent."

- **`ballot_measure`** — a question posed to voters. Imported (source = ballotpedia) or user-created (source = user). Structurally identical; only source/author differs. Has title, summary, ballot type, jurisdiction, options.
- **`measure_option`** — ordered choices for a measure (yes/no is 2 rows; candidate race is N rows).
- **`measure_topic`** — junction table linking measures to domains/programs for filtering.
- **`resolution_run`** — `(measure_id, electorate_id, method, seed, result_jsonb, computed_at)`. One measure can have many runs — same measure, same electorate, different methods = the side-by-side comparison that defines demo 1.
- **`preference_session`** — a user's preference elicitation session (state snapshot as JSONB). Demo 2.
- **`preference_response`** — audit trail, one row per answered question. Demo 2.

### Demo 3 (districting) — schema TBD

Anticipated: tables for jurisdictions, units (e.g. census blocks), proposed district maps, and run records of districting algorithms with their parameters and fairness metrics. Geo data lives in PostGIS columns or referenced shapefiles — to be decided when demo 3 is scoped.

### Demo 5 (liquid democracy) — no tables in the first version

The first version keeps the viewer's delegations and votes in the browser's local storage and adds no tables. If networks are saved later, the anticipated tables are delegations as `(delegator, category text, delegate)`, recorded decision-model judgments, and run records keyed by (ballot hash, network hash, judgment snapshot hash, threshold, method, seed). There are no edge weights and no per-topic vote weights: each voter's ballot is a copy of their resolver's ballot.

### Schema vocabulary

- **Measure ≠ election.** A measure is the *question*. Resolving it under a specific method with a specific electorate is a `resolution_run`. "Election" is overloaded and not used in schema names.
- **Ballot type** (the shape of a voter's input: single_choice / approval / ranked / score / quadratic) is stored on the measure; it constrains what ballots voters can cast.
- **Resolution method** (how ballots tally: plurality / IRV / Borda / Ranked Pairs / Score / Approval / Quadratic) is chosen per run, not per measure — a single ranked-choice measure can be resolved by IRV *and* Borda *and* Ranked Pairs for comparison.

## Per-demo technical surface

Each demo has its own AI/ML/systems story. The depth lives here. Demo 1 (voting
methods) is mostly about correctness and rigor; its conventions are enforced in
the voting package tests and module documentation. Demos 2–6 are detailed
below.

## Demo 2: Agent voting via preference models

### Preference-model tracks

**Classical baselines — fixed bank of 36 civic-value items (both implemented):**

- **Gaussian linear utility model** (`GaussianLinearUtilityModel`, renamed from `ThurstonePairwiseModel` — it isn't actually Thurstone Case V). Gaussian likelihood on continuous strength observations; closed-form Kalman-style posterior update. Fast, interpretable, native uncertainty.
- **Bradley-Terry + Laplace approximation** (`BradleyTerryLaplaceModel`). Logistic likelihood on signed strength, with `|strength|/10` as per-observation weight. MAP via Newton refit from the full evidence history (order-independent); posterior approximated as Gaussian around the MAP. The canonical classical pairwise-ranking baseline.

**Evidence contract (implemented).** All elicitation modalities normalize into typed `Evidence` (`preferences/types.py`): sources `pairwise | slider | free_text_extraction | correction | override`, a signed value in [-10, 10] over an item pair, and a confidence weight. Pairwise/slider are direct evidence; free-text and correction sources share that likelihood only when a durable event ID and typed participant-confirmation flag are present. The legacy API accepts only direct sources in client state and new submissions. LLM components may *propose* evidence; only deterministic model code may apply confirmed materialized evidence. Ballot-level overrides are recorded for audit and never update the posterior.

**Vote preview mapping (decided, not yet built).** Fixed-bank models score ballot options via authored stance vectors (option utility = stance · posterior over value items), keeping all models comparable at the vote layer; the embedding model additionally scores option text natively.

**Primary human-measure showcase — previously unanswered civic decisions:**

- The participant and model receive the same versioned neutral packet.
- Political identity, partisan voting history, and demographic proxies are not
  model inputs.
- Every model freezes full option probabilities before the participant's
  answer enters evidence.
- Measures share one standardized fictional jurisdiction but remain legally and
  fiscally independent; preference evidence accumulates.
- Packets pass a contextual-sufficiency audit so known decision-relevant facts
  are stated and unresolved facts remain explicit unknowns.
- The model ladder compares fixed/adaptive structured baselines, a direct LLM,
  and an LLM-plus-explicit-posterior hybrid. An embedding/Bayesian-last-layer
  model remains a candidate hybrid representation, not an assumed winner.
- LLM comparisons expose structured-only, conversational-only, and combined
  evidence conditions. Predictions retain private supporting-evidence IDs and
  unsupported-assumption flags.
- Semantically equivalent prompts and option-order/label permutations measure
  sensitivity before the final LLM estimator is frozen. Repeated calls are
  diagnostics, not independent human observations.
- Primary outcomes are prequential log loss and high-confidence delegated
  error. Question efficiency, follow-up quality, and cross-format ballot
  fidelity are secondary.

Versioned file-backed contracts live in `eval/contracts.py`; the non-held-out
fixture is `eval/fixtures/preference_eval_dev_v1.json`, and
`python -m eval.run_human_measure_eval` runs the deterministic Phase 2 replay.
The Phase 3 authoring contract is
`eval/fixtures/preference_eval_bank_profile_v1.json`; validate and hash it by
running `python -m eval.validate_bank_profile` against that path.

**Phase 4A architecture (frozen):** the LLM is a provider-neutral elicitation
orchestrator, not the durable preference store. It may choose vetted questions,
clarify existing evidence, and inspect typed posterior uncertainty, candidate
scores, coverage, and conflicts. Only the explicit preference model may move
posterior state from eligible typed evidence; inferred conversational evidence
has zero weight until participant confirmation. Ballot semantic mapping and
prediction readout remain separate from preference storage. The direct LLM
predictor is mandatory as an experimental control, while the intended
candidate architecture is an LLM plus explicit posterior.

Primary held-out elicitation cannot inspect a target packet or ask a
target-specific follow-up after packet exposure. Prediction arms receive the
same neutral packet and evidence cutoff. The action policy is held constant:
select the top-probability option for single choice, emit a valid format-
specific prediction for rich ballots, display confidence, and allow the
participant to override or abstain. The model itself cannot abstain or defer;
confidence thresholds are diagnostics and a possible future user-controlled
authorization policy. The machine-readable contract is
`eval/fixtures/preference_eval_phase4_protocol_v1.json`; the rationale and
Phase 4A-4E sequence are in `eval/PHASE4_PROTOCOL.md`.

### The comparison story

- **Synthetic track:** Gaussian and Bradley-Terry models plus acquisition
  policies are evaluated against seeded personas with known latent utilities.
- **Human track:** all prediction models receive the same realized evidence
  stream and predict the same standardized measure bank.
- **Acquisition claims:** synthetic comparisons come first. A single person's
  unanswered counterfactual questions cannot establish that one interactive
  policy beat another.
- **LLM claims:** a direct LLM baseline is mandatory so the hybrid must
  demonstrate value beyond prompting an LLM with the transcript.
- **Case-study exposure:** Ben has seen the topic-level Phase 3A authoring
  briefs but remains blind to exact packet language, options, quantitative
  values, arguments, and uncertainties until presentation. Codex may author the
  bank and Claude may perform the disclosed participant-blinded AI content
  review; a human content review is required before an external pilot. Novel-
  tier analysis must carry the topic-exposure caveat.
- **Restricted Phase 3B artifacts:** exact batches, fixtures, retest variants,
  and detailed review logs remain in Git-ignored `eval/restricted_bank/`;
  retrieved source documents remain in `.cache/eval-authoring/sources/`.
  Claude reviews them locally. Do not stage or open a content PR before every
  predeclared blinded participant finishes initial presentations and retests.
  Only generated safe summaries and aggregate hashes may enter interim PRs.
  Reviewer chat/status updates must also remain aggregate-only: do not name a
  slot or measure in connection with a finding, even without quoting prose.
- **Constructed authoring grounds:** content-bearing Phase 3B authoring uses
  the v2 trace/evidence/batch family. Every constructed measure declares an
  explicit structured assumption, and every source and assumption must bind
  to at least one exact participant-text trace.
- **Delegation claims:** sincere-choice prediction evaluates the substrate for
  future delegated voting, not real-world willingness to delegate or refrain
  from overriding the model.

### Active learning loop

Question selection evolves in three stages, each a shippable step:

1. **Pair selection** (implemented — `preferences/acquisition.py`). `fixed_sequence` is the non-adaptive questionnaire control; `random` is the seeded baseline; max variance is the default active policy and picks the pair `(a, b)` with highest posterior std of `u_a − u_b` with a deterministic lexicographic tie-break.
2. **Expected information gain / BALD** (follow-up). Pick the pair whose expected posterior update most reduces total entropy. Tractable under Gaussian/Laplace posteriors.
3. **LLM-generated items targeted at high-variance directions** (dynamic-items mode). Acquisition function picks a *direction* in embedding space with high posterior variance of `w`; LLM generates a new civic-value item whose embedding aligns with that direction; user answers; posterior tightens.

### Uncertainty-aware agent voting

The agent consults the posterior when casting a simulated ballot and always
selects the top-probability option in the evaluation. A small margin is shown
as low confidence rather than converted into model abstention. Targeted
elicitation may reduce uncertainty before a future target is exposed, or in a
separately reported consultation mode; it is not a target-specific escape hatch
in the primary held-out prediction.

### Deferred within demo 2 (do not build yet)

- **LLM-generated vote rationales** — demo polish, low priority.
- **LLM-generated personas** — wait until eval harness demands more electorate diversity.
- **MCMC inference for comparison against VI** — future work note.

All LLM calls live in Python. One framework for prompts, Pydantic output schemas, numerical code, and inference.

## Demo 3: Algorithmic districting (planned)

**Friction it dissolves:** districts gerrymandered to entrench incumbents or favor a party erode the legitimacy of even theoretically-good voting methods. Hand-drawn maps are politically unaccountable; the technology to generate transparent, constraint-driven maps now exists and isn't being used.

**Anticipated technical surface — to be confirmed when scoping starts:**

- **Optimization core.** Frame redistricting as constraint satisfaction: equal population (within ε), contiguity, compactness (Polsby-Popper or similar), respect for political/geographic boundaries, and a fairness target (efficiency gap, partisan-symmetry, or competitiveness). Likely solvers: integer/mixed-integer programming for small jurisdictions; Markov-chain-based ensemble methods (the Mattingly / Duchin school) for the realistic case where exact optimization is intractable.
- **Graph layer.** Census units (blocks or block groups) form a planar graph; districts are connected partitions. Recombination ("ReCom") moves are graph operations.
- **Geo data.** Real shapefiles (TIGER/Line) for at least one demo jurisdiction. PostGIS or in-memory GeoPandas — decide at scoping.
- **Fairness metrics surface.** The portfolio payoff is making the trade-offs *visible*: same units, different fairness objectives, visibly different maps, with metric tables next to each.
- **Reproducibility.** Same seed + same parameters = same map. Ensemble runs report distributional summaries, not single draws.

**Scope locked in.** Specific algorithm: Cohen-Addad / Klein / Young **balanced power diagrams** (arXiv 1710.03358). Full design — interaction model, schema, precompute strategy, build sequence — is in [`prompts/demo-3-districting.md`](prompts/demo-3-districting.md). Headline decisions: 2020 census, tract resolution, House-size range **[435, 11036]** with anchors at the Wyoming Rule (573), Cube Root Rule (692), and the Article I §2 limit of one representative per 30,000 (11,036, the largest House the Constitution allows). Anchor values are computed from 2020 apportionment populations (`apportionment.analysis.house_size_rules`), not typed. Single canonical seed, 50 states only (DC + territories deferred). Precompute per-state results across the apportionment range; runtime path is apportionment (live, sub-ms) plus DB lookup of cached district maps.

## Demo 4: Apportionment

**Friction it dissolves:** the House has been capped at 435 seats since
1929, so districts are large and, because seats are whole numbers, unequal
between states (Delaware's are about 1.83× Montana's). The fix is a
legislative number, but its consequences are rarely shown concretely.

**Current surface:** Method of Equal Proportions in the `apportionment/`
package, mirrored in TypeScript by `lib/apportionment-sweep.ts` and
`lib/apportionment/house-sizes.ts` (one module for the essay and the
explorer: seats, both gaps and next-seat claims at every size 435–11,036;
a parity script fails if they diverge from the Python build). The essay at
`/apportionment` and its companion explorer at `/apportionment/explore`
(any House size, with the essay's figures and vocabulary) carry the
representation-gap finding: the highest/lowest state-average ratio barely
moves at the Wyoming Rule (1.76× at 573 seats) or cube-root rule (1.75× at
692) and only collapses past ~1,000 seats (1.35×).

**Presentation: a scrolling essay** (investigative stance, history
1789–1941, pick-your-state personalization, seat-hemicycle motif). Plan:
[`prompts/demo-4-apportionment-essay.md`](prompts/demo-4-apportionment-essay.md).
Data is static-first: `scripts/fetch_apportionment_sources.py` vendors the
primary sources into `data/apportionment/sources/`,
`scripts/build_apportionment_story.py` writes hash-manifested JSON to
`public/data/apportionment-story/`, and `data/apportionment/facts.json`
registers every historical claim with its source and verification status.
The essay may cite only `verified` or `derived` facts.

**Rule-defined House sizes are computed, not typed:** with populations
measured consistently the 2020 Wyoming Rule gives 573 (the commonly
reported 574 mixes apportionment and resident populations), and Article
I's one-per-30,000 limit allows at most 11,036 seats. The essay's named
sizes, the API bounds, and districting's precompute anchors all derive these
values (`lib/districting-cap-scale.ts` mirrors the Python rules and
`NAMED_SIZES` in `lib/apportionment/house-sizes.ts` is built from it; the
parity script compares them).

## Demo 5: Liquid democracy

**Friction it dissolves:** direct democracy doesn't scale (voters can't research every issue) and representative democracy alienates (one elected agent represents your views on everything). Liquid democracy lets each voter delegate per-topic to whomever they trust, with delegation transitive and revocable. The technology — a maintained delegation graph and a vote-flow algorithm — is straightforward; what's missing is a credible demonstration that it produces sensible outcomes and resists pathologies (cycles, super-delegate concentration, low-participation collapse). Per-topic delegation also needs something to decide which topic a decision belongs to, for each voter's own topics; a small decision model can now do that per question.

**Vision revised (2026-11-14), not yet built.** Direct voting is the reference: a voter's own sincere vote is the best representation of them, and its cost is overhead. Elected representation lowers overhead but costs fidelity through dilution (a representative shared with a whole district) and bundling (one person for every issue). The demo's claim is that liquid democracy removes both at low overhead. It is shown as a comparison of direct voting, a district representative elected by plurality, a personal proxy (the step that separates dilution from bundling) and liquid delegation, on two axes: overhead (share of questions a voter decides themself) and fidelity (share of counted ballots that match the voter's sincere choice, unweighted). Delegates and proxies are chosen from public vote history: agreement on the category's earlier questions as a Beta-binomial posterior, ranked by its lower bound, with fidelity measured only on later questions. The population model is a one-factor spatial model over several issue dimensions with district leans; cross-issue correlation is the key swept parameter. The main experience becomes a research walkthrough over a reproducible benchmark; the account app stays as a companion control center with frozen scope, gaining history-ranked delegate recommendations and a representation scorecard. The machinery below is unchanged. Details, build steps 5 to 8 and open questions are in the design doc.

**Design locked in (2026-11-09).** Full design — routing, election processing, the loop rule, build sequence and open questions — is in [`prompts/demo-5-liquid-democracy.md`](prompts/demo-5-liquid-democracy.md). Headline decisions:

- **Categories are voter-written text** at any granularity ("all things taxes", "the well-being of tree frogs in the Amazon"). There is no shared taxonomy; two voters share a category only when the text is identical after normalising case and whitespace, and a vote moves only under the text its voter wrote. Wordings the decision model judges to be the same thing are counted together on profiles and in suggestions. A delegation is `(delegator, category, delegate)`, with one delegate per category and no weights.
- **Category routing.** A Jev-style decision model (hosted Jev, pinned to a versioned model id) gives one yes/no probability per (question, category). Code makes the decision: every category the voter has delegated is scored, those below a threshold drop out, a narrower category overrules the broader one it sits inside, and the highest score among the rest wins. If nothing clears the threshold the voter keeps the decision. A direct vote always overrides a delegation, and a missing judgment keeps the vote with the voter.
- **Election processing.** The unit of work is one (voter, question) pair. Residents of a ballot paper's jurisdiction originate the votes; the resolver can be anyone in the network, and each holder applies their own delegations. One voter's questions can end with different resolvers.
- **Resolution.** Each voter's ballot is a copy of their resolver's ballot under the voter's own id, so `voting/` is used unchanged and there are no weighted ballots. This is the natural cross-demo composition: liquid democracy is "demo 1 with a delegation layer in front."
- **Loops.** Creating a delegation that would close a loop in the identical category is rejected; a loop that depends on the question is warned about against reference questions. When a question is resolved, everyone on a loop keeps the decision, so every vote ends at exactly one resolver.
- **Simulation surface.** A seeded synthetic network (`delegation/simulate.py`): one city of three districts, people outside it who can still be delegates, and two behaviours (keep every decision, or choose delegates by record), compared against direct voting. Concentration (largest share held by one resolver, Gini on effective weights) is reported per question, not limited. The share who keep everything and the categories each considers are assumptions, not data.
- **History and choice by record (H2, 2026-12-02).** Port Alder voted directly for about four years before it switched to delegation (day -340): 260 hand-written past questions (`delegation/data/history_v1.json`, text approved by Ben) on 34 seeded papers (`delegation.history.date_papers`). Each resident's past ballots are their record. Residents who delegate rank every other resident by the study's Beta-binomial lower bound on agreement within the category's record (`delegation/record.py`, importing `delegation/comparison/choice.py` unchanged); a category with fewer than 10 past questions of its own uses the broad category it sits inside. The acceptance level is calibrated as in the study: the strictest whose overhead on the history, counted in past decisions, is at most 10% (0.43 here, overhead 9.99%). Everyone chooses at once, strongest match first; the app's creation check refuses a same-category loop, so 3 weaker choices stay with their resident. People outside the city have no record and are chosen by nobody; only the viewer's authored account names one. There are no well-known people any more: anyone handed a category by three or more people votes at 0.96 on current papers.
- **Timeline and starting account (2026-11-11, revised 2026-11-12).** Every person has a made-up name and a unique username. The scenario (`delegation/data/scenario_v4.json`) is an invented city, Port Alder, with districts Northside, Harbor and Eastgate. It uses all 68 questions once across twelve ballot papers with opening and closing day offsets from today: eight have closed and are everyone's history, four are open. Delegations are dated: some were made or moved on an earlier day, and each closed paper is resolved once with the network as it stood on the day it closed, so it never changes. The viewer's account opened with four delegations, moved two and added four, and has two past questions they let lapse and two they voted on despite a delegation. Open papers are resolved with whatever the viewer's browser sends and count only the ballots cast so far. Votes are public in this world, which is what makes a profile's voting history possible. A category the viewer writes is judged against the open questions only, and the server asks Jev about at most `DELEGATION_LIVE_DAILY_CATEGORIES` (default 200) new categories a day.
- **Measures, ballot types and turnout (2026-11-12).** A measure is a question with what a ballot paper prints around it: a letter, the official wording, a fiscal note, who placed it and an argument each way (`delegation/data/measures_v3.json`, hand-written). Only its title, summary and option names are shown to Jev. Most are yes/no; two are ranked (counted by IRV) and two take approvals, through `delegation/ballots.py` and `voting/` unchanged. Sincere ballots come from three issue dimensions (public spending, growth and building, reform and regulation) with a lean per district, plus a pull on people who live near a measure's site; residents have home coordinates in the unit square. Not everyone votes: each person casts their own ballot with a seeded chance, high for anyone at least three others delegate to, so a vote that ends with a non-voter is an abstention and the direct count is of those who turned out. All of these numbers are assumptions.
- **Scope cuts.** No tables in the first version, one delegate per category, and no weight caps or ranked backup delegates.

**Router evaluation (2026-11-10, `jev-1.14.0`, `eval/benchmarks/delegation_router_v1/`).** On a synthetic pool of 30 categories and 68 labelled questions, routing at the 0.7 threshold sent 4 of 292 delegated cases to a category the question was not about and kept 21 of 309 cases that had an acceptable category. The pool and labels were written by one author, so these rates reflect the labels as well as the model.

**Nested categories (decided 2026-11-10).** Scores alone do not prefer a narrow category: where a question sat squarely inside one and the voter also held the broad category above it, the narrow one won 17 of 28 cases and the broad one 10. The routing rule therefore lets a narrower category overrule the broader one when both clear the threshold (`delegation/routing.py`). Which categories are nested is asked of Jev, both ways, for categories one voter holds together, and recorded like any other judgment (`delegation/nesting.py`). With the nesting declared in the evaluation fixture the narrow category gets 26 of 28, with no change in the error counts.

**Nesting detection (2026-11-10).** Asked all 870 ordered pairs of the pool's categories, Jev detected 11 of the 14 nested pairs labelled in the fixture and none of the other 856. With the detected nesting the narrow category gets 24 of 28, again with no change in the error counts.

**Category grouping (2026-11-13).** People write one category in different words, so the scenario adds 20 other wordings of 11 pool categories (`wordings` in `measures_v3.json`); a seeded 40% of the people who would hand over a pool category write one of its other wordings instead, and nothing else about the network moves. Each wording is a category of its own for routing, judged against all 68 measures and against every other category both ways (2,940 judgments in 95 requests, recorded under `delegation/data/recorded_v3/`). Two categories are the same thing when the containment question is a yes both ways; a group forms only when every pair in it matches, so no group is held together by a chain (`delegation/grouping.py`). At the 0.7 threshold Jev grouped 16 of the 20 wordings with the category they were written beside, read the other 4 as narrower or broader ("tax policy" inside "all things taxes", "public schools and education" inside "schools and education"), and grouped no two categories written as different things. Groups are for reading the network only: a vote moves under the exact text its voter wrote. One author wrote the wordings, so this is a small check, not a measurement.

**Open:** the nesting threshold. It is 0.7, set before the data was seen; a value near 0.6 would detect 13 of the 14 with no extra pairs, but 14 pairs is a small sample to tune on.

**Deferred:** a delegate-recommendation agent that, given a user's stated preferences (from demo 2's posterior) and observed delegate voting records, suggests delegates per category. This remains the only natural cross-demo composition between demos 2 and 5.

## Demo 6: Expressive ballots (in progress)

`/expressive` compares Colorado's 2022 Proposition 121 yes/no ballot with a
scalar preference curve. The submitted pair joins 99 fixed synthetic voters;
the walkthrough explores all 100 curves and their binary answers, then applies
an equal-weight mean-score rule to the same electorate, first over the original
two rates and then over the full 0–100% range. Declared scores are not measured
wellbeing; treating normalized 0–1 scales as comparable is an explicit modeling
choice, and approval bounds zero scores rather than vetoing outcomes.

The current demo ends after the tax results and takeaway. Budget-allocation,
spending-package and schedule examples are paused; do not append them or add
placeholder sections. A companion blog on the theory and trade-offs is separate
future authoring work. `expressive/` owns the numerical rules and synthetic
electorate; the UI owns interactive presentation. This demo has no database
tables or persistence: ballot state stays in the browser and API calls are
stateless.

## Cross-demo: Evaluation harness (`eval/`)

Proper ML evaluation, reproducible seeds, held-out splits. Each demo contributes its own metrics:

- **Demo 1 — voting methods:** social welfare metrics (e.g., Borda-score of winner, Condorcet efficiency across simulated elections), and sensitivity of outcome to method choice given a fixed electorate.
- **Demo 2 — synthetic preference models:** held-out latent-direction log
  score, accuracy, one-coordinate binary Brier score, reliability, Kendall
  tau-b curves, and first-threshold-attainment summaries.
- **Demo 2 — human measure prediction:** prequential option log loss,
  high-confidence delegated error with risk/coverage, calibration,
  generalization gaps, test-retest stability, and secondary ballot-format
  fidelity.
- **Demo 3 — districting:** ensemble-based fairness comparisons (where does a proposed map sit in the distribution of ensemble maps?), efficiency gap, compactness scores.
- **Demo 5 — delegation:** the router's false-delegation rate against coverage across thresholds; the frozen frontier benchmark (liquid minus representative fidelity across the turnout dial, the overhead gate, the attendance frontier and robustness sweeps, `eval/benchmarks/delegation_frontier_v1/`); the model benchmark (stand-in fidelity, overhead, concentration and bundling for five arrangements across the dial, with 20 sweep points, `eval/benchmarks/delegation_model_v1/`); then the share of votes delegated, super-delegate concentration (largest share, Gini on effective weights), and outcome divergence vs. direct voting.

## Reproducibility (first-class invariant, applies to every demo)

Every demo must be verifiable by anyone who clicks. Every stochastic operation is seeded:

- **Voting method tiebreaks** — each method takes an injectable tiebreak; default is `random_tiebreak(seed)`, not unseeded `random.choice`.
- **Electorate generation** — sampling from preference distributions uses a seed stored on the `electorate` row. Regenerating the same electorate_id produces byte-identical voters.
- **Resolution runs** — `(measure_id, electorate_id, method, seed)` is the cache key. Given the tuple, the result is deterministic. Demos that introduce additional state (e.g. demo 5's delegation snapshot) extend the cache key accordingly.
- **LLM calls** — `temperature=0` for rationales and structured outputs; use the `seed` parameter where supported (OpenAI). Cache responses keyed on the full prompt.
- **Preference model inference** — RNG for MCMC / variational fits is seeded and recorded.
- **Districting ensembles (demo 3, when built)** — the MCMC chain seed and parameter set are part of every reported result; an ensemble run is identified by `(jurisdiction_id, params_hash, seed, n_steps)`.
- **Delegation-graph simulations (demo 5)** — graph generation seed and any random delegation-strategy seeds are recorded on the run.
- **Decision-model judgments (demo 5)** — hosted Jev is pinned to a versioned model id and is not repeatable to the last digit. Every judgment is recorded, resolution reads only recorded judgments, and the judgment snapshot hash is part of the run key. This is demo 5's one documented non-deterministic input.

If a change breaks determinism (e.g., switching to an ungrounded LLM call), document the non-determinism explicitly and justify it.

## FastAPI quality bar

The API is visible in the portfolio; treat it as product surface.

- **Layering:** `api/routers/` (HTTP only, request/response validation) → `api/services/` (orchestration) → domain packages (`voting`, `preferences`, ...). Routers never contain domain logic.
- **Schemas:** Pydantic models for every request and response. No `dict[str, Any]` on public surfaces.
- **OpenAPI:** keep `/docs` curated — tag routes, write summaries, include example payloads. This is part of the portfolio.
- **Errors:** explicit HTTP codes with Pydantic error envelopes. No leaking `"Is the Python API running?"` strings to clients.
- **Testing:** pytest + `httpx.AsyncClient` for route tests; domain tests don't touch the HTTP layer.
- **Type completeness:** `mypy --strict` clean on `api/` and domain packages.

## Web app patterns

- **Server Actions** — all mutations. Return `ActionResult<T>` = `{ isSuccess, message, data? }`. Mutations call `revalidatePath`. Queries import from `db/queries/`; never call queries from client components.
- **"Not found" is not an error** — return `{ isSuccess: true, data: null }`, not `{ isSuccess: false }`. The action result envelope is for infra failures, not expected empty states.
- **Forms** — React Hook Form + Zod. Validate at form boundary AND at server action boundary (defense in depth).
- **JSONB columns** — always Zod-validate on read. Drizzle types JSONB as `unknown`; don't cast away with `as unknown as T`.
- **Path alias:** `@/*` maps to project root.
- **Style:** Tailwind CSS 4, shadcn/ui (new-york), dark mode via class strategy.
- **Districting page** (`/districts`): explorer and algorithm walkthrough in one page,
  scoped by `.districts-ui` in `app/globals.css` (Peridot palette, circuit-board
  backdrop, mono readouts; tokens mirrored in `lib/districts-palette.ts`). Map
  data colors (district fills, density, connection kinds) stay outside the palette.
- **Story pages** (`/apportionment`): editorial scrollytelling built from
  `components/story/` inside `<StoryRoot>`, which scopes the `.story` tokens in
  `app/globals.css` (serif prose, warm surfaces, validated chart palette in
  `lib/story/palette.ts`). Stories are static-first: data comes from
  build-time artifacts or deterministic local code, never a live Python call.
  Charts use sans text and ink tokens (never a series color for text), and
  every `StoryFigure` ships a data table. `/story-kit` is the living reference
  page (hidden on the production deployment). Plan and phases:
  `prompts/storytelling-redesign.md`.

## Commands

```bash
# Web
npm run dev             # Next.js on :3000
npm run build
npm run lint
npm run db:generate     # drizzle-kit generate (inspect SQL before applying)
npm run db:migrate      # drizzle-kit migrate

# Python
source venv/Scripts/activate     # Windows Git Bash
pip install -r requirements.txt  # single consolidated requirements file
pytest                           # all tests across voting/, preferences/, api/, ...
npm run api:dev                  # starts FastAPI on :8000

# Run everything
npm run dev:all                  # web + api concurrently

# Districting block plans (generated data, never committed)
npm run prepare:block-plans      # rebuild data/districting-block-plans/ from the cache
npm run publish:block-plans      # verify and upload missing assets to R2 (--dry-run to verify only)
```

Database URL from `.env.local` (see `drizzle.config.ts`). Python API URL from `VOTING_API_URL` (default `http://localhost:8000`).

Block-plan assets (~15 GB across 520k content-addressed files, including the
historical `.cache` payloads) are too large for git or a Vercel function.
Locally, `/api/district-plans` streams them from `data/districting-block-plans/`
and `BLOCK_PLAN_CACHE_ROOT`. Deployments set `BLOCK_PLAN_ASSET_ORIGIN` to the
public R2 origin, and `next.config.ts` rewrites that route to the bucket; the
page itself needs only the tracked manifest and final catalog. Publishing reads
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`
from `.env.local`, and must run from a checkout that holds the generated bundle.

## Build phases

Demos progress on independent tracks. Cross-cutting infra (shared schema, FastAPI shell, eval harness skeleton) is its own track.

### Cross-cutting infra

**Done:**
- Web shell: Next.js App Router, Drizzle schema scaffolding
- Proposals removed: tables, queries, actions, components, and form deleted; migration `0004_optimal_mystique.sql` drops the 5 proposal tables + enum
- Unified API: single FastAPI process at `api/` with `/api/voting/*` and `/api/preferences/*` routers on :8000; consolidated `requirements.txt`; `npm run dev:all` runs web + api concurrently
- `eval/` harness skeleton: seeded held-out splits, deterministic trials, demo 2 preference-model metrics first (results JSON gitignored under `eval/results/`)
- Human-measure Phase 1: strict versioned contracts, an eight-domain
  development fixture, canonical content hashes, and leakage-boundary tests
- Human-measure Phase 2: leakage-safe model adapter boundary, synthetic
  prequential replay, option and delegated-risk metrics, and an allowlisted
  publication-candidate serializer
- Human-measure Phase 3A: frozen Meridian/Harborview jurisdiction, exact
  48-slot source/tier/format matrix, packet/source/neutrality policy, seeded
  wave-order policy, balanced retest target, and final-bank profile validator

**Next:**
- Seed-plumb all stochastic operations for the reproducibility invariant
- Extend `eval/` with one baseline metric for demos 1/3/5 as they mature
- Add a top-level navigation surfacing the demo set (`/methods`, `/preferences`, future `/districts`, `/liquid`)

### Demo 1: Voting methods comparison

**Done:**
- Voting package: plurality, approval, IRV, Borda, Ranked Pairs, Score, Quadratic — all with injectable tiebreak, abstention support, typed result classes, full test coverage. Review changes with `.claude/skills/voting-package-conventions/` and `.claude/skills/voting-method-correctness/`.
- Ballot-measure schema: tables `ballot_measure`, `measure_option`, `measure_topic`, `electorate`, `resolution_run` (cache key `(measure_id, electorate_id, method, seed)`); enums `ballot_type`, `measure_status`, `measure_source`. Migration `0005_green_mandrill.sql`. Schema only — no queries/actions/UI persisting yet.
- User-facing rename: demo route `/elections` → `/methods`; corresponding `lib/`, `components/`, `actions/`, `types/` renames. TS types `ElectionMethod`/`ElectionScenario`/`ElectionDemo` → `VotingMethod`/`MethodScenario`/`MethodDemo`. Voting-result type names (`ElectionResult`, `IRVResult`, etc.) kept — they are the canonical voting-theory term.
- Instrument slice A (`prompts/demo-1-methods-instrument.md`): methods default to a seeded `random_tiebreak()`; Ranked Pairs orders equal-strength victories by a candidate priority drawn from the injected tiebreak, only when their order could change what locks, and sets `tiebreak_applied` only then (recording `tiebreak_priority`); canonical anonymous `RankedProfile`; single-profile criteria (`pairwise_counts`, `majority_winner`, `condorcet_winner`, `condorcet_loser`) in `voting/criteria/`.
- Instrument slice B: profile transformations in `voting/criteria/`; an exhaustive three-candidate paradox search in `voting/search/` (decisive outcomes from the reference methods, winner tables for consistency, `certify()`); `python scripts/build_methods_artifacts.py` writes certified minimal specimens for 4 ranked methods x 8 criteria, the tour presets, and a manifest to `public/data/methods/`.
- Instrument slice C: `POST /api/voting/profile/resolve` (router `api/routers/profiles.py`, schemas `api/schemas/voting.py`, service `api/services/profile_resolution.py`) resolves a ballot-type-tagged anonymous profile under plurality, IRV, Borda and Ranked Pairs, returning winners, decisiveness, every tie the seeded tiebreak settled, method traces, the pairwise matrix and single-profile criteria; typed client `resolveProfile` in `lib/methods-api.ts`.
- Instrument slice D: `/methods` is the instrument (`components/methods/instrument/`). The electorate is voter types on 0–10 utility tracks (order = ranking, spacing = intensity; `?p=` links); a ballots panel shows the five ballots each type casts; seven method channels grouped by ballot, with single-profile criteria; steppable traces with the lab's method descriptions (overclaims corrected); and a tournament graph. Ballot models live in `voting/ballot_models/` (`BallotModel` interface, `sincere-v1`, `UtilityProfile`); the endpoint accepts `"ballot_type": "utility"` profiles and runs all seven methods. Drafting-table identity (`.methods-instrument` tokens in `app/globals.css`, Instrument Sans + JetBrains Mono, a five-candidate palette validated for light and dark). Presets are voter types whose full endpoint responses live in `public/data/methods/presets.json`; edits go through `resolveProfileAction`, debounced and cached, with an offline fallback. IRV now iterates candidates in candidate order, so its rounds no longer depend on string hashing.
- Instrument slice E: the paradox gallery (four ranked methods × eight criteria) opens each certified specimen in the instrument with a before/after banner; cells no specimen settles carry a proof or citation (`lib/methods/gallery.ts`). A six-step tour (`lib/methods/tour.ts`) loads presets and specimens. `specimen-resolutions.json` holds every specimen profile resolved at build time, so the tour and gallery need no API; `?s=`/`?v=` links render on the server. `/methods/lab` redirects to `/methods` and the lab UI is removed (the Python `/api/elections` routes remain, unused by the web app).
- Instrument slice F: rated gallery rows. Approval, score and quadratic voting are searched over 18 voter types (each ranking with its middle candidate at 25, 50 or 75) whose ballots sincere-v1 casts (`voting/search/rated.py`, a matrix-total kernel tested against the reference methods; utility transformations with exact clones in `voting/criteria/utility_transformations.py`); `certify()` re-resolves every rated specimen, and specimens record `ballot_type` and `ballot_model`. The gallery shows all seven methods in two groups, with proofs for the rated passes and one open cell (quadratic participation); rated specimens load with their utilities as found. Quadratic totals now follow candidate order, so its traces and the built artifacts no longer depend on string hashing.
- Instrument slice G: the atlas, Yee's spatial diagrams for all seven methods, as a section of `/methods`. Each cell of a 64 × 64 grid is the same cloud of 95 voters (19 voter types on a sunflower spiral, spread 0.16) centered there, with utility linear in distance (`voting/spatial/`); the reference methods count every cell exactly as the instrument would, with identical ballots counted once. Condorcet, least-distance and disagreement reference maps; tie cells drawn lighter and counted apart in area shares. `POST /api/voting/atlas` recounts a dragged layout, `POST /api/voting/atlas/point` resolves one cell for the instrument, and five curated layouts ship in `public/data/methods/atlas.json`, with tests holding each caption's claims to that file.
- Instrument slice H: the methods simulation. `voting/spatial/sampling.py` draws seeded two-dimensional spatial elections (candidates, then voters, from one standard Gaussian) as utility profiles, and `voting/spatial/counting.py` (`ProfileCounter`, now shared with the atlas) counts them exactly as the instrument does. `python -m eval.run_methods_simulation` runs 10,000 elections each with 3, 4 and 5 candidates and 101 voters, seeded per election, and writes `eval/benchmarks/methods_simulation_v1/` (config, per-election rows, a summary with 95% Wilson intervals, provenance, README) plus `public/data/methods/simulation.json`. An "At scale" section on `/methods` shows Condorcet efficiency and pairwise disagreement, with a table view of every number.
- Instrument slice I: demo 1's home card (`components/home/methods-card.tsx`) in the instrument's drafting-table identity. The atlas's hub layout steps through the seven methods' maps on hover or focus (in view on touch screens; held on plurality under reduced motion) beside a list of D's outright share under each, read and downsampled from `atlas.json` on the server (`loadHomeCardAtlas`). The atlas's map renderer moved to `components/methods/instrument/map-canvas.tsx`, and the showcase cards share their motion hooks (`components/home/card-hooks.ts`).
- Instrument slice J (the 2026-10-23 revision): `/methods` is six slides in a horizontal scroll-snap carousel (`slide-deck.tsx`: Ballots, Seven counts, Head to head, Paradoxes, Atlas, At scale; arrows, dots, a tablist with arrow keys, swipe, `?section=` links), and "Try it yourself" pulls the instrument up as a bottom sheet (`playground.tsx`, `?play`; `?p=` links open it). The playground offers starting points and count steppers (`voter-counts.tsx`); the full editor sits in an Advanced controls drawer, right on large screens and bottom on phones, with the counts kept in view. The slides and the playground share one electorate (`use-electorate.ts`). The tour is retired; its cases return as slide examples in K and L.
- Narrative slices 1–4 (`prompts/demo-1-methods-narrative-proposal.md`): each slide's title is the claim its graph proves, with a takeaway and a transition; the counts and head-to-head claims are written from the shown electorate (`lib/methods/claims.ts`). Slides run Seven counts, Head to head, Ballots, Paradoxes, Atlas, At scale; the page opens on center squeeze; example chips with per-slide notes replace the electorate bar, each slide with its own examples: two authored presets join the two (a consensus, and three ballot shapes whose voter types share one ranking and differ only in strength). The footer is a closed "Methods & provenance" disclosure. Dense detail sits behind disclosures: each method's background and its smallest gallery failures (linked to their specimens), the gallery's search notes, and each atlas layout's secondary claims.
- Walkthrough slice 1 (`prompts/demo-1-methods-walkthrough-proposal.md`): `/methods` is four chapters of steps (`lib/methods/sections.ts`, `step-deck.tsx`): chapter tabs, a step counter, arrow keys outside controls, and `?step=` links (old `?section=` links resolve). From 1024px wide each step is sized to the window; the page title shows only on the first step. Steps 1.1 Ballots, 1.2 Head to head, 2.1 the comparison, 3.1 the gallery, 4.1 the atlas, 4.2 at scale hold the earlier slides until slices 2–4 replace them.
- Walkthrough slice 2: chapter 1 is 14 steps on the center-squeeze preset (`lib/methods/walkthrough.ts`, `walkthrough.tsx`): the voters on their 0–10 scales, each ballot for every group with its scale, each count with its trace, rule and a scoreboard of winners so far, and a head-to-head step defining Condorcet winner and loser before Ranked Pairs. Step copy is written from the preset's stored resolution; every step fits at 1280×720.
- Walkthrough slice 3: chapter 2 is a compact seven-count comparison of center squeeze and a step switching between center squeeze, consensus and the majority cycle beside the head-to-head graph; chapter 3 groups the eight criteria in plain words, tells three gallery specimens as before / change / after stories (`lib/methods/stories.ts`, counts loaded on the server), then shows the gallery, with an opened specimen in the table's place.
- Walkthrough slice 4: chapter 4 shows one simulated election in the plane (`public/data/methods/samples.json`, written by the artifact builder from `eval/methods_simulation.py` and tested against `elections.csv.gz`), the atlas on one screen, disagreement with one cell read aloud, and Condorcet efficiency. All 25 steps fit at 1280×720.
- Walkthrough revision: from 1024px wide `/methods` is a slide stage of a fixed design size (1240×700: the title row, a top-aligned chapter rail with the current chapter's numbered steps, one fixed step box, and previous/next naming their steps under it) scaled as a whole to the window; every step is laid out at the design size, so nothing moves between steps. Small screens keep a flowing deck with a chapter menu. Ballots, traces and the voters step draw larger on their steps.
- Design pass: a dark hero states the thesis from the center-squeeze preset's saved results (three method calls, three winners) above a dark sticky section nav. Each section opens on a tinted band (the Emerald Sapphire Daybreak pastels, surfaces only) with a large numeral and one small figure from its own data, its body carries a muted version of the same tone, and its parts carry numbered subheads (02.1, 03.1, ...). The code inspector (`lib/methods/code-listing.ts`, `code-view.tsx`) merges each method's stage excerpts into one listing in file order with folded gaps, keeps only the current stage's lines in color, slides a red marker to the driving line, scrolls the editor rather than the page, and annotates lines with values read from the saved trace. The playground no longer repeats the selected method's trace; "Trace this count" opens it in the inspector. On phones the method picker is one swipeable row, code wraps under its own indent, band figures are hidden, the turnout story drops its reserved height, and the disagreement matrix uses short labels. Candidate colors are unchanged; the palette rules are in `prompts/demo-1-methods-instrument.md`.

**In progress (this branch):**
- Demo 3 districting shell with apportionment-driven seat counts

**Next:**
1. Continue the `/methods` revision with slices K and L of `prompts/demo-1-methods-instrument.md`: each slide's explainer and examples.
2. Replace curated method scenarios with persisted `resolution_run` rows when the demo needs saved runs
3. Add ballot-measure queries/actions only when a portfolio demo has a concrete persisted workflow for them

### Demo 2: Agent voting via preference models

**Done:**
- Preferences package: question bank + elicitation engine + pytest suite
- Typed `Evidence` contract with durable event IDs and typed confirmation: pairwise/slider are direct; confirmed free-text/correction share the pairwise likelihood; override never trains; legacy `responses`/`thurstone_v1` states upgrade transparently in `preferences/serialization.py`
- `GaussianLinearUtilityModel` (renamed from `ThurstonePairwiseModel`, docstrings corrected) + `BradleyTerryLaplaceModel`; model registry with `model_for_version` state routing
- Fixed-sequence, random, and max-variance acquisition in `preferences/acquisition.py`
- Phase 4B provider-neutral constrained interviewer in `eval/phase4_interviewer.py`: four typed read-only tools, exact vetted-question/evidence-linked actions, deterministic backend test double, content-addressed private-safe cache, and complete version/hash/seed/evidence-cutoff audit records; no live provider adapter
- Phase 4C fixed-ontology evidence lifecycle in `eval/phase4_evidence.py`: raw-message separation, hash-bound zero-weight per-claim proposals, explicit participant accept/edit/reject decisions, unsupported-assumption acknowledgement, append-only correction/supersession with typed source provenance, durable evidence IDs, same-cutoff structured/conversation/combined materialization without cross-condition correction leakage, and a deterministic extractor test double
- Phase 4C expanding-ontology lifecycle in `eval/phase4_ontology.py`: evidence-condition-bound private contexts, zero-weight proposals, exact and reviewed duplicate defenses, explicit participant admit/map/reject decisions, separately weighted admission/evidence support with correction-stable lineages, inactive-safe shrinkage, immutable seed dimensions, append-only support/merge/prune events, deterministic cutoff replay, and a provider-neutral test double; policy hyperparameters remain unfrozen and no live provider adapter is selected
- Phase 4D versioned prediction boundary in `eval/phase4_prediction.py`: separate `prediction_snapshot.v2` and `evaluation_run.v2` records, exact component/packet/evidence/conversation/posterior/ontology bindings, normalized option probabilities plus complete ballot-type actions, private evidence citations and assumption flags, pre-answer target isolation, common-cutoff comparison checks, and a v1 execution projection
- Phase 4D classical readouts in `eval/phase4_semantic.py` and `eval/phase4_classical_readout.py`: fixture/packet/fixed-ontology-bound relative stance maps, scale-invariant authored mapping, exact Gaussian/Bradley-Terry evidence replay, common pairwise logistic-normal probability coupling, separate posterior settledness, a reusable deterministic five-format ballot policy, artifact-aware snapshot rebuild validation, and an aggregate-only validator for the public development map; the restricted 48-measure map is now independently reviewed while final runtime policy values remain a Phase 4E freeze decision
- Phase 4D provider readouts in `eval/phase4_llm_readout.py`: provider-neutral direct-LLM control and fixed/expanding hybrid requests, exact evidence-condition surfaces, recomputed option-level posterior projections, participant-admitted active expansion inputs, immutable private response caches, a deterministic test backend, common five-format actions, and exact cached snapshot rebuild validation; no live provider, benchmark model, or final prompt is selected
- Phase 4 semantic-map authoring and review in `eval/phase4_semantic_review.py`: a public profile binds the exact bank profile, Phase 4 protocol, and 36 ontology definitions; restricted rationales use packet paths plus coarse ordinal positions and primary/secondary importance; runtime weights are deterministically derived and centered; the builder confines non-development output to `eval/restricted_bank/`; a hash-locked Claude prompt, exact mapping approvals, aggregate-safe CLIs, a nonrevealing summary, and a required held-out-run mapper attestation preserve Ben's mapping blindness; a separate human review remains required before an external pilot
- Phase 4E qualification and robustness precommitment in `eval/phase4_robustness.py`: three open-weight public-development candidates, one selected model across all LLM roles, hosted-or-self-hosted deployment provenance, pseudonymous request boundaries, participant answer before prediction reveal, an exact USD 4/13/3 qualification/study/retry budget with hash-bound authorization reservations, exact profile/candidate/probe bindings on robustness records, a single-call primary estimator, staged prompt/order/label/stochastic diagnostics, aggregate sensitivity records, frozen outcomes, and descriptive-case-study claim limits
- Phase 4E provider and qualification runtime in `eval/phase4_provider.py` and `eval/phase4_qualification.py`: one model-agnostic structured executor for all five LLM roles, private-payload/content-free-audit separation, public or locally scanned pseudonymous input attestations, exact price-card projections, O(1) live reservations plus full end-of-run ledger replay, true-spend token-overrun records, attested zero-cost closure, request-seed versus provider-honor provenance, and deterministic hard-gated selection with frozen practical-equivalence bands; the scripted test transport and gated Together live transport share the same runtime, and no candidate/model has yet qualified
- Phase 4E Together no-spend suite in `eval/phase4_together.py`: exact GPT-OSS 120B, Nemotron 3 Ultra 550B A55B, and GLM-5.2 upstream revisions; captured serverless catalog, privacy/capability terms, quantization and price cards; shared five-role prompt/schema/tool contracts; a credential-free OpenAI-compatible request codec; explicit serverless build/weight and GLM BF16-to-FP4 limitations; and non-authorizing 456-call qualification plus 1,104-call held-out feasibility envelopes that make no network request and require tokenizer readiness plus a predeclared headroom gate before spend; historical suite v4 binds the reviewed 26-invariant semantic-validator correction, suite v5 narrows the interviewer ask wire shape to candidate-id selection plus trusted local hydration, and operative suite v6 adds field-local readout validation plus strict UTF-8 and duplicate/nonfinite JSON rejection without changing the substantive probability contract
- Phase 4E Together live boundary in `eval/phase4_together_live.py`: a manual account-privacy attestation, hash-bound public-source re-fetches, a one-shot authenticated `/models` preflight with zero inference spend, separate advertised/live context provenance plus aggregate divergence diagnostics, runtime-only `SecretStr` credentials, segment-scoped paid-stage authorization objects, exact pre-send tokenizer-count hooks, and a bounded two-phase interviewer adapter that requires tool use before a separate strict-output round; the tool-result context used for interviewer hydration is ephemeral but hash-bound in the audit, model selector failures remain distinct from local context failures, explicit HTTP failures close as provider errors, finite allowlisted HTTP diagnostics omit raw bodies, free-text messages, headers, and unknown remote values, and genuinely ambiguous sent requests preserve their reservation for reconciliation
- Phase 4E no-spend readiness in `eval/phase4_readiness.py`: revision-pinned upstream tokenizer file manifests, canonical HTTP-payload counting, all 456 exact public-development request hashes, a strict resumable execution prefix, a public synthetic six-wave-plus-12-retest/1,104-call-per-candidate held-out calibration that retains the full accumulated evidence, counts both interviewer phases, and requires strictly increasing applicable presentation totals, exact one-candidate capability and deterministic ten-candidate held-out selector projections, fixed USD 0.40/USD 0.50 qualification/held-out headroom under exact-spend-plus-largest-reservation sequential accounting, an adapter for the live transport's per-send exact counter, and an explicit nonclaim of provider-serving-tokenizer equivalence; the tracked readiness artifact records zero inference calls and zero spend
- Phase 4E capability gate in `eval/phase4_capability.py`: a tracked zero-spend plan binds the exact first 15 qualification calls and complete three-candidate-by-five-role matrix, a separate private and expiring manual approval caps pre-call reservations at USD 0.15, deterministic reconstruction rechecks every readiness hash before send, progressive private state preserves the audit ledger and parsed outputs, and a receipt requires all 15 structured outputs plus one successful typed-tool interaction from every interviewer probe; two public-development v2 attempts spent 13,143 microusd total, the first ending in a transient 503 and the second now classified as harness-inconclusive because tools and strict final-output formatting shared one provider round
- Phase 4E candidate-isolated continuation in `eval/phase4_capability_continuation.py`: a tracked zero-spend artifact hash-binds both preserved private attempts plus the corrected v3 suite/readiness and v2 capability plan, retains all three candidates in independent five-role plans with exact 78,000/9,000/42,000-microusd ceilings, requires separate private approvals and states, predeclares a shared provider/schema disposition if all three tool-complete interviewers fail the separate root-union output phase, and explicitly cannot authorize qualification or weaken the frozen three-candidate comparison
- Phase 4E capability adjudication in `eval/phase4_capability_adjudication.py`: the corrected GLM run passed four roles including the two-phase interviewer and provisionally failed ontology-proposer validation after 14,121 microusd; a tracked zero-spend policy binds its exact ignored state, withholds final rejection until both comparison candidates exercise the same schema, requires shared-harness review for a uniform same-role/exact-schema failure, wraps future private authorizations with the exact policy/state hashes, and makes future invalid outputs persist content-free error counts/types/schema paths without changing preserved provider-journal or state hashes
- Phase 4E provider-contract capability delta in `eval/phase4_capability_recovery.py`: the hidden extractor rule exposed a broader class of schema-invisible provider invariants, so the reviewed correction covers all five roles and hash-binds the module-owned semantic validator—including its pinned Pydantic runtime—in provider-request v2 rather than treating GLM's ontology failure as settled; the tracked generic delta carries four exact readout successes and reruns eleven conversational-role calls across all three models (three for GLM and four each for GPT-OSS/Nemotron), binds 31,639 microusd already spent, projects 52,140 microusd, authorizes at most 93,300 microusd more, and keeps the 124,939-microusd cumulative worst case below the original ceiling; later candidate approvals bind the exact prior terminal-state/spend prefix, and any billed cap breach is durably checkpointed but blocks receipt, resume, and further authorization; construction made no provider call and spent nothing, while fresh catalog evidence and explicit user approval remain mandatory before execution
- Phase 4E interviewer-selector recovery in `eval/phase4_selector_recovery.py`: after the later GLM attempt passed extraction and made a real interviewer tool call but failed validation while copying the nested canonical question object, suite v5 keeps the LLM's substantive navigation role over dynamically tool-ranked vetted candidates while narrowing the provider ask response to candidate id only; local trusted hydration verifies the canonical checksum and reconstructs the stored decision from the same ephemeral hash-bound tool result, and missing harness context is not misclassified as model failure; the tracked v2 chain carries five exact successes, reruns ten calls, binds 40,227 microusd prior spend, projects 43,584 microusd, authorizes at most 80,500 microusd more, and keeps the 120,727-microusd cumulative worst case below the original ceiling; suite/readiness/capability/delta/proof hashes are frozen, construction made no provider call and spent nothing, and paid recovery occurred only after review/merge, fresh catalog preflight, and new explicit approvals
- Phase 4E capability aggregation in `eval/phase4_capability_aggregation.py`: the suite-v5 recovery under the reviewed protocol records complete five-role capability coverage for GLM-5.2 and GPT-OSS 120B while Nemotron 3 Ultra's exact Together deployment remains provider/deployment-inconclusive after an HTTP 400 with no model output returned, no provider-reported usage, and no charge; the content-free aggregate binds all 15 corrected-plan coordinates, all three ignored authorization/state hashes, five carried and six observed successes, one provider failure, three unattempted suffix roles, 51,042 microusd cumulative capability spend, and zero aggregation calls/spend; it rejects any model-capability conclusion from the provider error, performs no model selection, and records no v1 capability receipt or authorization; that historical result remains immutable while the separately reviewed diagnostic-retry slice gathers one additional deployment observation
- Phase 4E Nemotron diagnostic retry in `eval/phase4_capability_retry.py`: the first capability aggregate remains immutable while a tracked plan and public-safe proof bind one byte-equivalent replay of the failed Nemotron evidence-extractor request; the paid retry returned a sanitized HTTP 500 `server_error` with no model output, provider-reported tokens, or cost and therefore remains provider/deployment-inconclusive rather than a model-family rejection; its single-use local claim prevents another send, and the full original roster remains preserved without selection
- Phase 4E two-deployment qualification scope in `eval/phase4_qualification_scope.py`: a tracked zero-spend amendment and content-free private-source proof retain the original GLM/GPT-OSS/Nemotron roster while limiting controlled qualification to the two runnable Together deployments; the immutable 456-call manifest yields a hash-bound 304-coordinate subsequence, ten exact capability successes carry forward, and only 294 new requests may be authorized under a 2,297,400-microusd envelope maximum; Nemotron remains deployment-inconclusive and not run, and the amendment precommits every legacy hard gate with the five provider-call failure outcomes routed to whole-scope pause/review
- Phase 4E two-deployment qualification execution in `eval/phase4_qualification_execution.py`, `eval/phase4_qualification_runtime.py`, `eval/phase4_two_deployment_result.py`, and `eval/phase4_qualification_result_assembly.py`: the frozen 304-coordinate plan marks ten exact capability successes as replay-forbidden carries and exposes only 294 new public-development calls; a distinct short-lived authorization binds every request hash and the shared USD 4 cap after 51,042 microusd of prior spend; candidate-isolated ledgers checkpoint after every call, provider outcomes pause selection without suppressing the sibling attempt, substantive hard failures remain candidate-local, and a one-shot fsynced claim precedes credential/client creation; new interviewer tools are replay-audited while the two historical interviewer carries remain honestly unverifiable; validated candidate states and historical source audits produce a private exact result plus a tracked-eligible aggregate receipt under the frozen equal-weight direct/hybrid quality and per-role/per-measure robustness policy; this slice makes zero provider calls and spends nothing, while live execution still requires review/merge, a fresh catalog preflight, and exact user approval
- Phase 4E qualification attempt v2 in `eval/phase4_qualification_attempt.py`: the completed v1 result remains immutable no-winner history after two unlocalized root-level readout failures; suite/readiness v6 bind field-local readout validation and strict UTF-8 plus duplicate/nonfinite raw-JSON decoding without widening the `1e-9` probability acceptance rule, including a separate hash over the live Together envelope/content/tool-argument integration; absent historical raw bodies cannot prove the new compliance boundary, so none of the prior successes carries and all 304 GLM/GPT-OSS coordinates are fresh; four paired direct/hybrid conformance calls are included within the 304-call plan, and pair-first candidate position alternates within each stage, while the roster, hard gates, equal-weight metric, and banded selection remain unchanged and any winner remains empirical; the tracked suite/readiness/proof/plan hashes are `fa610e67...a77b`, `6dbd9c47...643e`, `1a332c67...f86a3`, and `af3501c9...3dc5`, with 1,500,351 microusd projected, 2,384,400 microusd newly reservable, 97,287 microusd already spent, 2,481,687 microusd cumulative worst case, and 2,376,962 microusd sequential headroom; the public aggregate-only validator cannot rebuild the ignored private-source proof, and this slice creates no authorization, inference call, or spend
- Phase 4E qualification-attempt-v2 paid boundary and result assembly in `eval/phase4_qualification_attempt_runtime.py` and `eval/phase4_qualification_attempt_result.py`: the zero-network authorizer binds the exact reviewed scope, a fresh v6 catalog preflight, and at most two-hour manual approval to all 304 exact requests under the reviewed 2,384,400-microusd new maximum, 97,287-microusd prior actual spend, and 2,481,687-microusd cumulative worst case; the paid runner repeats those gates before file access, validates every request rebuild and approval-window send time, and fsyncs a one-shot claim before credential loading or client construction; candidate hard failures stay local while provider/transport/ambiguous/harness conditions stop the comparison globally; after both exact terminal states and their merged chronology validate, the separate no-spend assembler requires the scope/catalog/authorization/claim chain, rebuilds all 304 dispositions and frozen metrics, selects a qualified sibling after one candidate-local failure when warranted, forbids selection on a global pause, and writes only an ignored private result plus a model-output-free aggregate receipt; this implementation makes no provider call and spends nothing
- Fixed-bank eval harness: 4 authored synthetic personas + seeded Dirichlet-mixture persona generator (`eval/personas.py`), three distinct synthetic response-process stress scenarios (`gaussian_gap`, `logistic_choice`, and `sloppy` — none claimed to match a fitted likelihood exactly), held-out latent-direction log-score/accuracy/one-coordinate-Brier/reliability curves under a common posterior readout, Kendall tau-b and first-threshold-attainment curves, explicit raw and scored holdout denominators, models × policies comparison (`python -m eval.run_preference_eval --response-model ...`), grid sweeps for notebooks (`eval/sweeps.py`)
- Bounded synthetic reference benchmark: 1,080 trials across two models,
  three acquisition policies, and three response scenarios; full generated
  utilities/results, learning curves, endpoint spread, paired method differences,
  and latent-direction reliability in `eval/benchmarks/synthetic_v1/`, with
  numerical and figure provenance from `eval/run_synthetic_benchmark.py` and
  `eval/plot_synthetic_benchmark.py`. This is fixed-item latent-
  ordering evidence, not human ballot accuracy or production calibration.
- API: `/sessions/evidence` endpoint (replaces `/sessions/respond`), model + selection-policy params on session start
- TS hygiene: Zod-validated JSONB boundaries (`lib/validations/preferences-schemas.ts`); `startPreferenceSession` race fixed via server-generated UUID + single insert
- Human-measure evaluation contracts (`eval/contracts.py`): standardized
  jurisdiction and packet versions, rich ballot responses, evidence cutoffs,
  prediction snapshots, dynamic ontology versions, and evaluation runs
- Eight-domain non-held-out fixture plus deterministic validator/manifest
  command documented in `eval/README.md`
- Deterministic human-measure session runner with zero-evidence,
  post-onboarding, post-wave, and immediate pre-answer snapshots
- Uniform-prior baseline, scripted test double, primary log-loss and
  risk/coverage metrics, stable/tentative slices, and unsupported-delegation
  accounting
- Aggregate-only public artifact serializer with planted-sensitive-data tests
- Phase 3 bank-authoring profile and validator: frozen fictional jurisdiction,
  32/16 real/constructed split, 16/16/16 intended tiers, 38/9/1 ballot mix,
  source and political-cue boundaries, contextual-sufficiency and cold-review
  gates, and 12-item retest target
- Phase 3B authoring infrastructure: source-content hashes and exact adapted-
  text traces, six-measure domain batches, deterministic 48-measure assembly,
  a hash-locked Claude review prompt, restricted disposition logs, and
  nonrevealing aggregate summaries
- Phase 3B bank content: all eight domain batches and all 48 exact measures
  structurally validated and approved by the locked participant-independent
  Claude review; restricted content remains ignored and only the eight
  generated safe summaries are tracked
- Phase 3C infrastructure: deterministic six-wave and option-order plan,
  7-14 day run-boundary enforcement with retest-independence checks, a locked
  retest-review prompt and aggregate summary, final review-ledger assembly,
  and a final execution-bundle manifest
- Phase 3C retest content: round one was correctly rejected because all twelve
  alternates were near-verbatim, and round two was rejected because mechanical
  rewrites damaged modality, qualifier binding, technical language, and prose.
  Direct review found nine manually authored version-3 packets approval-ready
  and requested three targeted passage repairs. Version 4 preserves those nine
  packet hashes, changes one participant-facing field in each of three packets,
  and is approved at all twelve exact packet hashes. The final restricted
  review ledger and execution-bundle manifest bind the approved 48-measure
  fixture, registry version 4, and presentation plan version 4; every prior
  round remains in the restricted audit trail

**Next, in order:**
1. Review and publish the synthetic reference benchmark in
   `eval/benchmarks/synthetic_v1/`: 1,080 trials, reproducible curves, and full
   generated data. The metric-correction commit is `d47f605`. This measures
   fixed-item latent ordering, not human ballots or production calibration.
2. Connect one real fixed-posterior-to-ballot user journey using public
   development material, then attach conversational evidence confirmation.
   Keep the illustrative web scoring distinct from the research posterior.
3. Before another paid qualification, declare and review any bounded-repair
   or scored-robustness amendment. These are proposals, not implemented rules.
   Attempt v2 completed with no winner (25/304 observed); preserve its receipt
   at `eval/review_summaries/qualification_attempt_receipt_v2.json`.
4. Finish deployment/model/evaluation freezing before the held-out case study;
   keep blind evaluation separate from target-aware companion consultation.
5. Execute the six blinded waves and 7-14 day retests only after that freeze.
   The 48-measure bank, retests, and semantic map are already reviewed.
6. *(Deferred)* LLM-generated vote rationales and personas

### Demo 3: Algorithmic districting

**Status:** `/districts` is one page: the nine-chapter Michigan walkthrough (`prompts/demo-3-explainer.md`), ending in enacted-map and gerrymander comparisons, then the census-block explorer for all 50 states at House 435 / 574 / 692 / 1,000 (181 accepted plans, `prompts/state-block-final-catalog.md`). The block solver adds shared-edge and polygon-part connectivity repair (`districting/connectivity.py`, `districting/part_connectivity.py`); its benchmark suite, recorded water/exclave link policies and catalog builder live in `scripts/`, with reports in `prompts/`. Generated assets are served from R2 in production (see Commands). Design doc at [`prompts/demo-3-districting.md`](prompts/demo-3-districting.md); integration and verification history in `prompts/block-plan-main-integration.md`. The first slice's tract artifacts remain in `public/data/district-plans/`.

**Next, in order:**
1. Compactness metrics (Polsby-Popper or similar) beside population balance in the explorer.
2. *(Deferred)* Live seed regeneration, DC/territories, cross-demo composition with methods.

### Demo 4: Apportionment

**Status:** The essay is live at `/apportionment` (PR #49), with its
companion explorer at `/apportionment/explore`
(`prompts/demo-4-apportionment-essay.md`).

**Done:**
- `apportionment/` package lifted out of `districting/` (a foundational
  primitive); the API route `/api/districting/apportionment` is unchanged.
- Research data pipeline: vendored House Historian, Senate Manual and Census
  sources with SHA-256 manifest; history 1787–2020, the 2020 seat race,
  inequality at every House size 435–11,036, and rule-defined anchors; a
  verified fact register. Tests cross-check the three sources (only three
  documented, explained differences, including a Senate Manual erratum for
  Maine 1860), check every derived claim, confirm the build is byte-identical,
  and check TS/Python parity.

- "The Representation Gap" essay: cold open and Acts I–IV on one pinned
  stage, coda, "What it would take", Methods & Sources, side table of
  contents and text-only mode; every cited number resolves to the fact
  register.
- Companion explorer rebuilt on the essay's shared module and figures: any
  size 435–11,036 (log slider, a seat at a time, named sizes), both gaps and
  cost, the state dot chart or tile map, the reader's state with its claim
  ladder, the next-seat race, and the every-size envelope. The old
  per-state pages redirect to `?state=`; the old `apportionment-sequence`
  mirror is gone.

**Next, in order:**
1. *(Deferred)* Apportionment methods comparison and paradoxes.

### Demo 5: Liquid democracy

**Status:** All four build steps are done and the page has been rebuilt as an account (delegation graph, votes, profiles). The measures and the viewer's past are authored; other people's votes and delegation changes are seeded. Design doc at [`prompts/demo-5-liquid-democracy.md`](prompts/demo-5-liquid-democracy.md).

**Research protocol (2026-11-16).** One hypothesis, H1: at comparably low civic overhead (liquid's mean overhead at most 10% of questions), liquid delegation with delegates chosen per category from public vote history represents voters more faithfully than single-member district representation elected by plurality. Primary outcome: per-voter fidelity of liquid minus the representative, paired across seeds with a confidence interval; falsified if the interval includes or lies below zero under the primary population. Liquid's acceptance level is fixed from history-period overhead only. The personal proxy stays as exploratory explanation; belief structure, history length and district count are robustness sweeps; party-cue causation, router error and design variants are out of scope. The primary population is a K = 6 multidimensional probit item response model fitted to the CES 2024 Common Content (`delegation/data/beliefs_ces2024_v2.json`, drawn by `delegation/comparison/beliefs.py`; positions conditioned on real districts, topic distributions aligned for wording direction, both corrections from the pre-freeze validation checks in `scripts/validate_beliefs.py`); the one-factor model is the structural robustness sweep. Amendments after a disclosed pilot: resolvers, including the representative, vote at one office-holder rate (primary), with ordinary delegate turnout co-reported and the break-even resolver turnout as a secondary outcome; per-topic agreement borrows strength from the whole record; the history is one Congress of contested substantive roll calls (50 per topic) and the office-holder rate is 0.96, both from Voteview (`scripts/voteview_house_rates.py`); the per-voter fidelity distribution is reported. Details in the design doc.

**Pre-freeze review (2026-11-17).** An external review found a bug in the 10% overhead selector (early exit and bisection assumed overhead falls steadily with acceptance; loops break that), so the rule now checks every distinct level with an exact per-topic resolver verified against `graph.resolve_question`, and `compare` is the calibrated protocol entry point (`compare_fixed` is exploration only). Decision rule corrected: an interval wholly above zero supports H1 (meaningful at δ = 0.02), wholly below is evidence against, crossing zero is inconclusive; seeds by a precision rule (half-width ≤ 0.005, batches of 10, 20 to 200); infeasible cities included and flagged. A declared decomposition separates sharing (matched three-candidate arms: plurality on record against each resident's own pick), broader choice (proxy) and topic specialisation (liquid against proxy at matched overhead, margin Δ = 0.02). Every arrangement reports matching, contrary and no-ballot shares, kept against resolved fidelity, resolver attendance and lifecycle overhead; uneven agendas and a combined stress case are declared sweeps. Validation corrected (118th-Congress districts for the House check, topic-matched weights for the CES 2022 hold-out, which is development evidence) and a real-data selection test added (`scripts/validate_selection.py`).

**Second review (2026-11-18).** H1 is now gated on the overhead condition (assessed only if at least 95% of cities meet the 10% cap; otherwise "overhead condition not met"), and direction and practical size are reported as separate verdicts. Seeds follow Stein's two-stage rule (N fixed from the first 20 seeds' standard deviation only, exact coverage, cap 200) instead of a sequential stop. Ties between equally ranked candidates are broken by a seeded voter-candidate key, not row order, which had concentrated tied choices on the first district. The decomposition gains a participation step (`district_choice_voters`), so sharing and choice by non-voters are separate contrasts that sum to liquid minus `representative_by_record`; that arm maintains zero delegations. `compare` reports loop membership and the H1 and specialisation differences split over liquid's kept and resolved pairs. The inverse-Wishart prior scale was corrected (prior means 0.9 I and 0.1 I, as documented) and the fit regenerated; the CES 2022 check now uses the fitted population covariance; the pooling diagnostic is reported as a sensitivity, not an attribution. The real-data selection test averages over tied candidates, scores every method on the same 485 residents, and reports city-level and two-way intervals.

**Third review (2026-11-18).** H1's direction stands only when the all-city interval and the interval over cities meeting the cap agree; any disagreement, opposite signs included, is inconclusive. The specialisation contrast is gated on the per-city intersection of both arms meeting the cap. Primary cities come from a pinned namespace (seed 1,000,000,000 + position), disjoint from every development seed. These rules, the Stein two-stage count and interval, and the verdict categories are code in `delegation/comparison/protocol.py`. The proxy step is reported as a combined effect (pool, onward delegation, threshold keeping, resolver floor). Resolver attendance is read from each person's own cast ballot, and overhead counts anyone deciding for others; both differed only for a candidate whose own vote goes to the election winner. The platform and record elections share tie-break draws, acceptance 1 is a selectable level, and the CES selection check scores its election by exact randomized-plurality winner probabilities.

**Fourth review (2026-11-18).** Practical size is labelled for all cities and for cities meeting the cap, and a size is claimed only when the two agree, so cities over the cap cannot carry a two-point claim alone; each interval is labelled gain ≥ δ established, gain < δ established (upper end below δ), or unresolved with the estimate's side, so an interval that still contains δ is never called "below delta". `Outcome.cast` now marks only ballots actually cast by people who decide a question, and the CES selection check's metadata describes its whole-ballot randomized election.

**Robustness sweeps declared (2026-11-18).** `delegation/comparison/sweeps.py` declares every sweep point before any primary city is simulated: history 10/20/100 per topic, 2 and 10 districts, within-topic spread ×0.5/×1.5, an evaluation agenda with one topic 2× or 4× heavier (4× is a stated stress value, not measured), belief structure on a structural population matched to the CES fit (cross-topic correlation 0, 0.4, 0.87 CES-matched, 0.95, and two blocks of four at 0.87 within and 0.2 across, via a new block factor in `population.py` that leaves one-axis cities unchanged), and the stress case. Each point runs on the first 48 primary-sequence cities (six complete topic rotations) under both turnout conditions; what a shared position holds fixed is stated per family (district counts and the structural generator compare generated cities, not one city). The A2 break-even grid starts at the 0.30 ordinary-turnout plateau and reports a grid bracket, a labelled interpolation and pointwise intervals, with no interval claimed for the crossing.

**ODD description written (2026-11-18).** `prompts/demo-5-odd.md` describes the comparison model in the ODD form (Grimm et al. 2020): purpose and the validation patterns, entities and scales, the schedule, design concepts, initialization with every parameter labelled measured, fitted or stated, input data, and the submodels from beliefs to measures. The design doc's research protocol remains the analysis plan.

**H1 restated as a turnout threshold (amendment A6, 2026-11-18).** Citizen turnout had been uniform on [0.3, 0.9] with nothing behind it, against Geneva's register (about 10% never vote, about 10% always vote, mean 0.43–0.49 per vote). Turnout is now a dial (`turnout_mean`, logit spread calibrated to the register; `turnout_mean=None` keeps the legacy uniform for development results). H1 estimates the mean turnout above which liquid's fidelity stays at or above the representative's (`protocol.threshold`: sustained crossing over `TURNOUT_GRID`, city bootstrap, overhead gate where liquid is claimed ahead) on a fixed 200 cities. Stein's rule is withdrawn. Delegates vote at their own rate on the dial, and the representative at 0.96. The main figure is the frontier of delegate attendance needed at each turnout level (`sweeps.FRONTIER_FLOORS`). Every sweep point reports how the threshold moves, and engagement spread (1.0, 3.0) is a new family. Light-record residents are reported apart. The Swiss mean of 0.45 is a reference marker, not an assumption.

**A6 review fixes (2026-11-19).** `compare` defaults to `DIAL_TURNOUT` (delegates at their own rate); `SYMMETRIC_TURNOUT` is the old 0.96-floor condition, now a frontier row. Office holders (representatives and matched-arm candidates) vote at exactly 0.96, not max(own, 0.96). The turnout spread is 2.81, calibrated to Sciarini et al. (2016) Table 1 (ten ballot days: 20.2% never, 15.9% always at mean 0.493), and attendance clustered by ballot days of three is a sensitivity point. A resident with no recorded ballot keeps everything instead of delegating by tie-break lottery. The threshold is a strict sustained lead with exact signs, read on the all-city and cap-meeting curves, with the higher taken. Its 95% confidence set comes from a simultaneous max-t bootstrap band over both curves (covering a zero plateau in 248 of 250 runs, against 122 for the old percentile interval). Rotating-agenda sweep points resample within heavy-topic strata.

**Second A6 review fixes (2026-11-19).** `threshold` takes signed match counts with `pairs` (voter-question pairs per city), so signs are exact and intervals are in fidelity units. Cap-meeting levels with no cities are unobserved: no interpolation from an unobserved lower end, and an unobserved top is "overhead condition not met at the top of the range". A shared bracket reports the later interpolation. Reversals are flagged on both curves. In the band, a resample with a moved mean and zero spread counts as an infinite deviation, not zero (sparse example covered 476/500, plateau 248/250). The frontier (`protocol.frontier_reading`) uses H1's strict two-curve criterion and is labelled Figure 2, separate from the H1 threshold (Figure 1). Empty records are reported separately from light records.

**Third A6 review fixes (2026-11-19).** The threshold's band is a true bootstrap-t: each resample is studentized by its own spread, and every mean is computed from signed-count totals (an exact tie stays zero). The −196/−199 sparse examples cover 473/472 of 500, the plateau 248/250. Zero-spread levels are reported as a stated limit. `(curve reverses)` is appended to any verdict. A frontier interpolation of exactly 0 marks a tie at floor 0, not a lead; only the status "leads at the lowest floor" is a lead there.

**Fourth A6 review fixes (2026-11-19).** The balanced sweep points' curves use fixed topic weights and within-topic variance, in the sample and every resample (stratified sparse example 288/300). A lone city in a stratum or on the cap-meeting curve has an undefined spread, and a moved mean there is an infinite deviation. The confidence set is labelled nominal 95% with approximate coverage throughout, because a rare outcome missing from a sample cannot be recovered whatever the sample's spread; `zero_spread_levels` flags only the degenerate case.

**Fifth A6 review fixes (2026-11-19).** Both threshold curves are ratios of exact count totals to a city count, so the cap-meeting curve at balanced sweep points is the compliant cities' total over their number, the primary's quantity, with a stratified ratio-estimator standard error. Whether a resample's mean moved is decided exactly on totals, so rounding cannot make an unmoved resample infinite. A topic whose residuals are identical has exactly zero variance, so float centring (~1e-17) cannot route a moved mean past the exact check (eighth review).

**Benchmark runner (2026-11-19).** `delegation/comparison/runner.py` with `scripts/run_liquid_benchmark.py` (`smoke`, `primary`, `sweeps`, `analyse`) runs each city at every dial level in one task (frontier recounted from the same calibration for primary cities). It records signed match counts, pairs, cap flags, calibration and measures, checkpoints to `records.jsonl` and resumes. Its manifest binds a run to one commit (primary and sweep runs refuse a dirty checkout), and verdicts are read through `protocol.py` into `report.json`/`report.md` under `.cache/liquid-benchmark/<run>/`. A weak per-population agreement cache (`arrangements._AGREEMENTS`) cuts a city level from about 41 s to about 18 s with unchanged results: primary about 45 min, sweeps about 3½–4 h on 14 workers. Runner review (2026-11-19): each city is an atomic strict-JSON file under `cities/`, a lock stops shared directories, failed workers keep finished cities, the manifest also binds the uncommitted-diff hash and SciPy version, and analysis validates the exact declared cities, seeds and levels, its mode and its code revision. Records now carry the paired kept/resolved attribution, and the report labels gate failures, emits every measure and reads sweeps against the primary's positions 1-48 with the structural generator gap first. Second runner review: the lock precedes the manifest (none is created beside unknown cities), sweep gaps are paired by seed position against declared baselines (structural variants against structural 0.87, that point against fitted), analysis also binds Python/NumPy/SciPy, and Ctrl-C cancels queued cities while keeping finished ones. Third runner review: interrupts during submission or before a rename keep every finished city (saved means the file exists), and paired sweep gaps use whole-number numerators (exact zero) with Satterthwaite degrees of freedom at rotating points.

**Protocol frozen (2026-11-19).** The research protocol, the ODD and the runner are frozen as of the freeze PR's merge into `main`: H1 as a turnout threshold and its verdict rules, the 200 pinned primary cities, the 48-city sweeps and their baselines, the frontier, and the analysis. `protocol.PROTOCOL_FROZEN` is recorded in every manifest (runner version 3, which also records the confidence level, Δ and the Swiss marker), and `test_the_frozen_protocol_is_unchanged` pins every declared constant and a hash of every primary and sweep city's settings. `delegation/data/` is checked out byte for byte on every platform (`.gitattributes`), so the manifest's beliefs hash is the committed file's. No primary or sweep city was simulated before the freeze. Any later change to frozen material is a dated amendment.

**Benchmark published (2026-11-19).** Both runs were made overnight from the freeze's merge commit `a50ebcc` on a clean checkout (primary 200 cities in 62 min, sweeps 912 cities in 300 min) and are published in `eval/benchmarks/delegation_frontier_v1/`: both reports byte for byte and both manifests (gzipped), CSV summaries (`thresholds`, `levels` with the recomputed simultaneous band, `frontier`, `decomposition`, `measures`), four figures and hash manifests. The city records (about 7 MB) stay local: the benchmark's `.gitignore` excludes them and `metadata.json` keeps their hashes. `python -m eval.delegation_frontier publish` packages the runs, including the city records, and refuses anything but the frozen, clean, complete, self-analysed runs; `verify` checks every committed hash and the runs' provenance, and where the city records are present also rebuilds the summaries byte for byte and re-reads every verdict with the current runner and protocol (about 30 s; the tests that need the records skip without them); `python -m eval.plot_delegation_frontier` draws the figures. Frozen H1 verdict: *overhead condition not met where liquid is ahead*. Liquid's fidelity crosses the representative's between turnout 0.1 and 0.2 (nominal 95% set (0.1, 0.3]), but under 95% of cities keep liquid's overhead at or below 10% at 0.2 (empty-record residents keep their own vote) and at 0.9 (delegation loops). Per level, 0.3 to 0.8 read *supported, gain of at least δ*, +10.2 points at the Swiss marker; topic specialisation is real but never shown worth Δ. All 19 sweep points are ahead at 0.45; only engagement spread 1.0 gives a clean crossing; 12 sweep points have unbounded threshold sets because the frozen band's studentisation rule meets sparse cap-meeting levels at 48 cities. Any change to that band is a dated exploratory amendment. Liquid's handover curve on the overhead-fidelity plane is not in the recorded runs; it is published separately as the exploratory `eval/benchmarks/delegation_handover_v1/` (declared after the freeze, run from `1d92e08` on the 200 primary cities): fidelity rises with every topic handed over up to turnout 0.7 and falls from 0.8, the calibrated point lies on the curve short of its end (depth 8 beats it on both measures at 0.3 to 0.5), and no depth brings mean overhead under the cap at 0.1, 0.2 or 0.9. Its wrong-ballot table (a contrary ballot scored as -1) moves liquid's lead over direct voting about two levels down the dial.

**Walkthrough (2026-11-19 to 11-20, slices A to E of `prompts/demo-5-walkthrough.md`).** `/liquid` is a static long page, "Who Votes for You?", that tells the study's story top to bottom. It is deliberately not styled like the apportionment essay: until every section's content exists it is plain (the site's neutral surfaces through `.story.liquid-story`, no pinned scroll steps, no decorative animation), and its design and animation come after. It holds the frozen verdict word for word, three ways to be represented, the city, the two measures, the mechanism acted out (choosing from the record, routing, chains, loops, lost votes, the calibration) and the overhead-fidelity plane, with one turnout dial shared by every figure and a frozen/design/exploratory/proposal/illustration label on each section. Every quoted number comes from `public/data/liquid-story/`: `scripts/build_liquid_story.py` reads only committed benchmark files and pins inputs and outputs in a manifest; `scripts/build_liquid_example_city.py` recomputes primary city 1 at every level with the frozen code (checked against the recorded city where the local records exist; `--check` rebuilds byte for byte). The dot motif shows one featured question chosen by a fixed rule. `eval/tests/test_liquid_story.py` checks the build, the city's invariants and a byte-for-byte recompute at Swiss turnout. Slice C adds the result (the benchmark's Figure 1), the two edges (with the city coloured by why each resident decides), the ladder and attendance (Figure 2), from `results.json` and the city's `liquid_reason`; slice D adds the sweeps (in the benchmark's own panels), the costs (concentration, poor representation, the cold start and the router's measured errors) and individuals against outcomes (with the city's Ostrogorski-style cases); slice E adds the exploratory handover curve and wrong-ballot table (`exploratory.json`, from `eval/benchmarks/delegation_handover_v1`), the proposals (with the personal agent's bars, 63.2% and 74.7% at Swiss turnout), what is left out, and the methods and sources. The content is complete. A draft outline (2026-11-20, "The story" in that plan) makes `/liquid` a five-part story (the idea, how it works, the result, where it breaks, what we'd build) and moves these sections, as built, to `/liquid/study` as the full study. Slice F built that split: `/liquid/study` holds the sections as built (with GitHub links to the benchmarks), and `/liquid` tells the story in five parts from the same components, each part ending with links to the study's sections. Parts 1 and 2 read at Swiss turnout (`TurnoutProvider`'s `fixed` note replaces their dials) and the dial arrives in part 3; each bottleneck in part 4 names the part 5 proposal that targets it; the app closes part 5. Ben revised the outline the same day: the idea and the basic mechanism first, as if everyone votes; each break followed by its fix; the verdict held back to the turnout section. The everyone-votes reference run (R1, exploratory, `eval/benchmarks/delegation_everyone_votes_v1`) is published: with everyone voting, liquid reaches 81.0% fidelity at 18.3% overhead against the representative's 63.3% at 1%, and all of that overhead is loops. F2 rebuilt `/liquid` to the revised outline (parts 1 and 2 read the everyone-votes data through `useSetting()`). Slice G animated every part on one shared stage (`components/liquid/story/stage.tsx`: votes as orbs, a player that plays once on scroll with replay and a reduced-motion end state), with swipe-through fixes in part 3 and the assembled design in part 5. The fallback study (R2, exploratory, `eval/benchmarks/delegation_fallback_v1`) is published: the representative as default is supported at turnout 0.1 to 0.3 and does nothing for the high end. Slice V (2026-11-23) opened the page with a video Ben records, set in `lib/liquid/explainer-video.ts` and empty until it exists. The old parts 1 and 2 became its readable version (`<details id="read">`, open until the video is set), and the main path became three parts trimmed from 29 figures to 11, with the rest left to the full study. Part 1's dials start at an "everyone votes" stop (`TurnoutProvider`'s `everyoneStop`). Slice H keeps the app simple (Ben, 2026-11-23): a vote nobody casts is not counted, and no remedy goes into the app. H1 (2026-12-01) made part 1's two no-vote breaks problems only, followed by one "Remedies for a missing vote" section (`RemediesFigure` swipes through them on both breaks), and cut part 3's rail to what the app does. H2 (2026-12-02) wrote the city's direct-voting history, judged it, and chose the city's delegates from it (see "History and choice by record"); `GET /scenario` reports the calibration under `history`, and profiles list a resident's past votes. H3 (2026-12-02) added the viewer's authored past record, recommendations in the delegate sheets (`delegation.record.recommend`, `POST /recommendations`), a scorecard on the viewer's profile comparing their delegations, their district's elected representative (`delegation/representatives.py`) and one personal proxy on the closed questions (`POST /scorecard`; only the viewer's vote changes), and three preset scenarios beside Reset demo, each showing one break from part 1 (`delegation/presets.py`). Next: the styling pass.

**The model (2026-12-07 to 12-08; card `prompts/demo-5-model.md`, build plan `prompts/demo-5-model-build.md`).** The essay moves from the frozen test to a fixed, versioned model of the city with sweeps: no hypothesis, verdict or gate, every claim phrased as what happens in the model, and v1 stays published on `/liquid/study`. It runs five arrangements on v1's 200 primary cities and seeds: direct democracy; representative democracy; representative democracy with direct voting, the base every liquid arrangement builds on; and liquid democracy with a representative fallback (the design the essay argues for) or an abstention fallback. Your own vote always counts. A resident delegates a topic to the candidate whose record on that topic, corrected for luck (beta-binomial empirical Bayes, per topic only), beats their own representative's; chains stop at the first person who votes. The lead measure is stand-in fidelity: on the questions a resident does not vote on, the share where the ballot counted matches them. Code: `delegation/model/` (imports `delegation/comparison/` read-only, so v1 is unchanged) and the runner `scripts/run_liquid_model.py` (`smoke`, `main`, `sweeps`, `analyse`; resumable, one file per city, bound to one commit). The main run (200 cities) and 20 sweep points in nine families (48 cities each) ran from `d823f3b` and are published in `eval/benchmarks/delegation_model_v1/` (`python -m eval.delegation_model verify`; the city records and the sweeps report stay local and hashed). In the model, liquid's stand-ins match residents more often than representatives at every turnout level (by 3.0 points at 10%, 8.8 at 50% and 13.2 at 90%) and at every level of every sweep point; the length of the record moves it most. Candidates are judged per topic by design: judging them by their other topics too adds 3.4 points at 50% but gathers each delegator's topics on 3.8 people instead of 6.6, and the essay says so. A ladder run (card Revision 11, `delegation/model/ladder.py`, `scripts/run_liquid_ladder.py`) adds the personal proxy, one delegate for every topic chosen on the whole record, by record and with perfect information, on the main run's cities and the three belief-structure points; it splits liquid's difference from arrangement 3 into dilution (3 to the proxy) and bundling (the proxy to the per-topic choice). At 50% the proxy by record leads 3 by 12.9 points and the per-topic choice falls 4.1 short of the proxy; with perfect information splitting by topic adds 0.8, and 1.5 when topics form two blocks. Its 3, 4 and perfect per-topic results are the main and sweep runs' exactly. It ran from `f528422` and is published in `eval/benchmarks/delegation_model_proxy_v1/` (`python -m eval.delegation_model_proxy verify`). A record run (Revision 12, `--mode ladder_record`) reads the same ladder at 10, 20 and 100 past questions per topic and at the judging point: per-topic choice by record stays short of the proxy at every record length and level (by 2.3 points at 90% with 100 per topic), and judging by other topics too narrows the shortfall to 0.6 at 50%. It ran from `23c098d` and is published in `eval/benchmarks/delegation_model_proxy_record_v1/` (`python -m eval.delegation_model_proxy verify --mode ladder_record`). `scripts/build_liquid_story.py` writes every committed summary to `public/data/liquid-story/model.json`, and `scripts/build_liquid_model_city.py` recomputes the example city (city 1) at every level into `public/data/liquid-story/model-city.json`: the city as data rather than scenes, every resident and question at every level and vote by vote at 50%, checked against the recorded city (build plan item 27); since city version 2 it also holds the personal proxy's two arrangements at every level and, at 50%, each resident's proxy (checked against the ladder's recorded city where its local records are present) and their stand-ins' agreement with them on the model's 1,000 new questions per topic. `/liquid` is now the essay built on them (outline `prompts/demo-5-essay.md`; the walkthrough's study stays at `/liquid/study`): Ben's text in `content/liquid-essay/`, one Markdown file per section with `{{figure: name}}` markers, and figures registered in `lib/liquid/essay/figures.ts` that read `model.json`, `model-city.json` and `router.json` (`scripts/build_liquid_router_story.py`, from the router benchmark's recorded judgments; nothing calls a model). Numbers the prose quotes that those files don't hold directly (summaries of the example city, the winner's-curse illustration, Geneva's turnout beside the model's, the fitted belief structure) are computed by `scripts/build_liquid_essay_numbers.py` into `essay-numbers.json`, pinned in the story manifest (`--check` rebuilds byte for byte; `eval/tests/test_liquid_essay_numbers.py`; Figure 1 checks its featured resident against it).

**Next (vision revised 2026-11-14):** build steps 5 to 8 in the design doc, each its own PR: the population model and four arrangements with history-based delegate choice in `delegation/`; a reproducible frontier benchmark under `eval/benchmarks/delegation_frontier_v1/` (published 2026-11-19); the `/liquid` research walkthrough (planned 2026-11-19 in `prompts/demo-5-walkthrough.md`: five slices, starting with an exploratory handover benchmark); then regenerate the account scenario with history-based delegation and add delegate recommendations and a representation scorecard to the app. Build step 5 is implemented in `delegation/comparison/` (population, delegate choice from vote history, the arrangements, measures); delegates are chosen simultaneously and loops are left to the resolution rule. A full-turnout corner (fidelity 1, overhead 1) is the reference and the winner every arrangement's outcome is compared with; direct voting at real turnout sits below it.

**Done:**
- `delegation/` core (PR #77): voter-written categories, the per-voter routing rule, creation-time loop checks, per-question resolution in which everyone on a loop keeps the decision, vote copying through `voting/`, and concentration metrics. It reads judgments as plain probabilities and makes no network calls. Tests cover the nine resolution invariants over 300 seeded random networks; `mypy --strict` is clean on the package.
- Jev judgments: `delegation/judgments.py` records the first response per question and category and replays it, failing closed when a judgment is missing; `delegation/nesting.py` does the same for which categories sit inside which; `delegation/jev.py` is the adapter, pinned to `jev-1.14.0` over plain HTTP, and is the one module that uses the network. The key is read from `TYPESAFE_API_KEY` in the environment or `.env.local`.
- Router evaluation: `eval/delegation_router.py` and `python -m eval.run_delegation_router_eval` (`plan`, `smoke`, `collect`, `report`; the paid commands need `--live`), with recorded answers, summary and README in `eval/benchmarks/delegation_router_v1/`. The report rebuilds byte for byte from the recorded answers with no network use.
- Network and API: `delegation/simulate.py` builds the seeded population, its dated delegation changes, homes, turnout and sincere ballots; `delegation/ballots.py` maps each ballot type to its `voting/` method; `delegation/data/scenario_v4.json` holds the city, the category pool, the twelve ballot papers and their measures, the direct-voting history (past questions with their topics at the threshold, and their dated papers), the viewer's account and its past, and the recorded judgments and nesting. `scripts/build_delegation_scenario.py` builds it from the hand-written `measures_v3.json` and `history_v1.json` and the recorded answers: the evaluation's for measures worded as they were judged there, and `delegation/data/recorded_v3/judgments.jsonl.gz` (gzipped) for the eight reworded since and for the city's past questions (`plan`, `collect --live`, `build --strict`). Routes under `/api/delegation`: `GET /scenario`, `GET /people/{person_id}`, `POST /delegations/validate`, `POST /judgments`, `POST /resolve`, `GET /city`, `GET /city/votes/{question_id}`, `POST /trace`, `POST /backtest`. Requests carry only the viewer's delegations and votes; resolution reads recorded judgments only. The server asks Jev about a viewer-written category only when it has the API key and `DELEGATION_LIVE_JUDGMENTS` is switched on, and records the answers under `.cache/delegation/`.
- The account app (`app/liquid/(app)/`, `components/liquid/`): its screens sit in a route group whose layout stays dynamic (it needs the Python service per request); its hub renders at the foot of the static walkthrough at `/liquid` (`components/liquid/story/app-section.tsx`, which loads the scenario in the browser through `getDelegationScenarioAction`), and the app's Hub links go to `/liquid#app`. `AppShell` is the frame: a top bar with people search (name or `@username`), a notifications bell (votes that close within a week and wait on the viewer, and what delegates last decided for them) and the signed-in account, top right; a side menu (Hub, Incoming Votes, City Results, Activity, Profile, About this demo, Reset demo); and the current screen. The look is a dark control surface scoped by `.liquid-app` in `app/globals.css` (violet and blue on near-black, glass panels, mono readout labels); the shell also carries `dark`, and sheets, which render outside it, repeat both classes. `/liquid` is the Hub: readouts and a left-to-right node graph (`hub-graph.tsx`) with the people who hand the viewer a category on the left, the viewer in the middle and their delegates on the right (two lists below 1024px). An outgoing node opens a side sheet to change the delegate or the category, each with a confirmation step, to remove it, or to view the profile; an incoming node opens that person and the open votes of theirs that reach the viewer; adding a delegate is a search by name or `@username` followed by a free-text category. `/liquid/votes` is Incoming Votes: open votes, soonest to close first, in two boxes (needs you, with your delegates); `/liquid/votes/[questionId]` is one vote in full with the viewer's receipt, the votes that reached them and, once closed, the delegated result beside the direct one. `/liquid/people/[username]` is anyone's profile: stats, the same node graph and their voting history (voted, delegated or not voted, each tagged), each tab openable full screen. `/liquid/about` holds the method and limits. `AccountProvider` keeps the viewer's delegations and votes in the browser's local storage and re-resolves the open ballot papers on every change. Typed client `lib/delegation-api.ts`, Zod schemas `lib/validations/delegation-schemas.ts`, read-only Server Actions `actions/delegation-actions.ts`. The demo needs the Python service; without it, it says so.

- City results, activity and delegate notices: `GET /api/delegation/city` reports every closed question (ballots that counted with delegation, people who voted themselves, delegated share, largest share, whether the result changed), the same per ballot paper, totals, and the twelve people who decided the most votes for others; a profile lists the dated delegation changes its person made or was party to. `/liquid/city` shows the totals as a stat strip with a trend per ballot paper, the top deciders and a filterable list of closed questions; `/liquid/activity` is the viewer's timeline of delegation changes, categories handed to them and votes cast by or for them, with what they did in this browser on top (kept in local storage with the account). The notifications bell also lists open votes that close within a week, sit with a delegate and have nothing cast.

- Routing tracer: `POST /api/delegation/trace` routes one question through today's network with the viewer's delegations and returns the decision model's score for every category in use, the categories votes left under, who decides them, why the rest stayed, and the same question at each threshold from 0.50 to 0.95. A curated question, open or closed, reads recorded judgments. A drafted yes/no measure uses recorded judgments for its exact wording first and is sent to Jev only when live judgments are on, at most `DELEGATION_LIVE_DAILY_MEASURES` (default 100) new drafts a day; without judgments it fails closed and nobody delegates. `components/liquid/routing-tracer.tsx` renders it below the app window, in the site's own theme, as three steps: the score ladder, where votes go, and the threshold sweep. Profiles gained a Changes tab listing a person's dated delegation changes, and the library-site approval vote moved to the citywide advisory paper so the viewer can cast it.

- Category grouping: `delegation/grouping.py` derives groups of same-meaning wordings from the recorded containment judgments; the builder plans and collects the judgments for the other wordings and writes `groups` into the scenario, leaving out any wording not fully judged; every category in the API carries `same_as`. In the app (`components/liquid/categories.ts`) a profile's Trusted with panel counts wordings together and lists how each was written, the category field shows what other people write as the viewer types and how many hand it over, the add-a-delegate sheet suggests what people already hand that person, and changing a delegate suggests the people most trusted with the category across its wordings.

- Backtest on edit: `POST /api/delegation/backtest` takes the viewer's delegations as they are and with a change, and routes the viewer's vote on each of the 40 closed questions issued to them through the network of the day its paper closed, once under each set. It returns how many votes each set would have handed to a delegate, how often that delegate's recorded choice matched the account's own position, and the questions that would have gone somewhere else. Votes the viewer cast themself are set aside, and it reads recorded judgments only, so a category never judged against the closed questions is named instead of replayed. `components/liquid/backtest-panel.tsx` shows it as "Looking back" in the confirm step of adding, changing and removing a delegation.

- City map: every district in `GET /scenario` carries its part of the unit square, and `GET /api/delegation/city/votes/{question_id}` gives one closed question resident by resident (voted, delegated or not voted, who decided it, and the ballot that counted), the measure's sites, how far a site's pull reaches, and the counted ballots per option in each district. `components/liquid/city-map.tsx` draws it on City Results from the coordinates the simulation already had: the three districts and every home, with the people who decided the most votes for others drawn larger. Picking a closed question colours each home by the ballot that counted for it, marks the sites, draws a line from each delegated vote to whoever decided it, and, for a yes/no measure about one place, compares the yes share near the site with the rest. A table gives the counts by district. The city has no streets and no districting run; only distance to a site matters.

**Next, in order:**
1. Rebuild the essay's Part 1 on the model (`model.json` and `model-city.json`); v1's verdict box and "Why the gate was the wrong test" move to the study page. Ben does not want it tied to the old essay, whose flow did not set up each idea and then show it with data: outline the ideas first, then pick what the city shows.
2. Design pass on the account app and the tracer.
3. Decide the nesting threshold, and switch live judgments on for the deployed API.
4. *(Deferred)* Delegate recommendations driven by demo 2's preference posterior, saved networks, ranked backup delegates.

# S-009 - Stack The Agents

> Generated from LLM Workbench v2.3. Stable path
> `specs/S-009-stack-the-agents/SPEC.md`; never move between status folders.

**Spec ID:** S-009
**Status:** planned
**Priority:** 2
**Owner:** Kayden (product); Engineer unassigned
**Updated:** 2026-11-30
**Catalog description:** Let coworkers play the game alone before the meeting and stack agents themselves, from one Worker cleaning a room to Directors running the floors of an office the player runs as Executive.
**Blockers:** S-005 delivery of the Swarm House engine work (PR #10, open with serious review findings)
**Latest event:** Kayden approved the to-tickets breakdown TK-002 to TK-012, published as GPT_OS #441 with sub-issues #442 to #452 on Main Board.
**Next gate:** Claim TK-002; TK-003 and TK-008 wait on PR #10.

## Owner Statements

Kayden, 2026-11-30, on the purpose of the presentation:

> "The initial idea of this presentation was to show off that it is now just as easy to have a website created than create a power point. And I wanted this to be something that I could send to my coworkers before the meeting I had with them and they could play through it and learn like it was a game. I wanted it to show off what the Agents are capable of now, and what its possible to do with the systems around them."

Kayden, 2026-11-30, on what the game should show, correcting a proposal to end
the game with how agents built this site:

> "Not ending in agents building the site. I still want to keep the metaphor objective of clean the room -> house -> warehouse -> Office (instead of factory). And then it should show Worker -> Worker + Manger -> Worker + Manger + Director -> Worker + Manger + Director + Executive. It should show how you can start to stack the agents once you can place them in the rooms"

Kayden, 2026-11-30, answering OD-1 to OD-3. This answer supersedes the separate
warehouse scale and the placed Executive in the statement above:

> "Good call, reading through this, I was adding an unneeded layer with the executive because the user is the executive.
>
> 1. Before AI, Chat Window, Agent Tools, Clean the Room, Clean the House, Run the Office.
>
> 2. Worker -> Manger -> Director -> Executive. instead of Implementor -> Dispatcher -> Orchestrator -> Executive.
> 3. The user is the executive. The office has multiple floors, each floor is just like the warehouse, and when a task needs to happen, Like pick up the break room, answer phones, work on computers, sort mail. Each floor has a task. the executive can start different tasks."

## Owner Answers

- **OD-1, the mode ladder:** six modes, in this order: Before AI, Chat Window,
  Agent Tools, Clean the Room, Clean the House, Run the Office.
- **OD-2, role words:** Worker, Manager, Director, Executive. These replace
  Implementor, Dispatcher and Orchestrator on screen.
- **OD-3, the Executive:** the player is the Executive. No agent plays the
  Executive. The Office has several floors. Each floor works like the current
  house swarm scene (the "warehouse", `WarehouseScene`) and has its own task,
  such as picking up the break room, answering phones, working on computers or
  sorting mail. The Executive starts the floors' tasks.

## Problem Statement

Kayden wants to send the site to coworkers before a meeting so that each of
them can play it alone, like a game, and arrive already understanding what
agents can do today and what the systems around them make possible. The site is
built for a presenter: Presenter Mode is on by default, and the hard moments
(the jam, the live-work checkpoint, the final report) depend on someone who
knows when to click. A coworker playing alone can miss the lesson.

The ladder also stops short of the story Kayden wants told. The game never
shows the organisation growing with the job. Swarm House puts every role on
screen at once, so a player never sees why each layer appears. The player
watches agents but never places them, so "you can start to stack the agents
once you can place them in the rooms" is never something they do. The game
also never makes the player's own role explicit: the person giving the goal is
the Executive.

## Solution

A coworker opens the link alone and plays six modes in order:

| Mode | What the player learns | Stack below the player (the Executive) |
|---|---|---|
| Before AI | You do every piece of the work yourself. | none |
| Chat Window | AI answers, but nothing in the room changes. | none |
| Agent Tools | The chat can act, one action per request. | none |
| Clean the Room | One Worker takes a goal and finishes the room on its own. | Worker |
| Clean the House | A Manager splits the house across Workers and checks their work. | Manager → Workers |
| Run the Office | Each floor has a Director running Managers and Workers; you start the floors' tasks. | Directors → Managers → Workers |

The player is always the Executive: the one who sets the goal and accepts the
result. From Clean the Room on, the player places agents into rooms. Each new
role arrives because the job outgrew the stack below it, and the game says so
in plain words. A Worker cleans one room. When the rooms multiply, a Manager
runs the Workers. When there is more than one floor to run, a Director runs
each floor. The player learns the hierarchy by building it, not by being shown
a finished org chart.

Run the Office is the finale. The office has several floors, each working like
today's house swarm, with its own task: picking up the break room, answering
phones, working on computers, sorting mail. As Executive, the player starts
whichever floors' tasks they choose, watches each Director run its floor, makes
the decisions that come back up the stack, and accepts the results.

The game teaches itself. Every mode states its goal, what the player can place
or start, what just changed and how to advance, without a presenter. Presenter
Mode stays available for the meeting itself.

## User Stories

1. As a coworker who received the link, I want to open it and know within a few seconds what the game is and how long it takes, so that I decide to play it before the meeting.
2. As a coworker, I want to play all six modes alone without a presenter, so that I can learn on my own time.
3. As a coworker, I want each mode to tell me its goal in one sentence, so that I always know what "done" looks like.
4. As a coworker, I want Before AI to make me do every step myself, so that I feel the work an agent will take over.
5. As a coworker, I want Chat Window to answer me without changing the room, so that I see the limit of a chat window.
6. As a coworker, I want Agent Tools to take one action per request, so that I see tools without autonomy.
7. As a coworker, I want to place a Worker in Clean the Room and watch it finish the room on its own, so that I see an agent complete a job from one goal.
8. As a coworker, I want to see which roles I can place in each mode, so that I know what my tools are.
9. As a coworker, I want to place Workers in more than one room of the house, so that I see agents work in parallel.
10. As a coworker, I want to feel the cost of briefing every Worker myself as rooms multiply, so that I understand why a Manager helps.
11. As a coworker, I want a Manager to become available in Clean the House when the house outgrows what I can brief, so that the new role arrives for a reason I just felt.
12. As a coworker, I want to give the Manager one goal and watch it split the house across Workers, so that I see one instruction become many tasks.
13. As a coworker, I want the Manager to check its Workers' results before reporting, so that I see delegated work reviewed.
14. As a coworker, I want to see that the Manager assigns and checks but does no cleaning itself, so that I learn what a manager agent is for.
15. As a coworker, I want Run the Office to show several floors, each with its own task, so that I see the same structure apply to different kinds of work.
16. As a coworker, I want each floor to have a Director running its Managers and Workers, so that I see why a third layer appears when there is more than one floor.
17. As a coworker, I want to start a floor's task myself, as the Executive, so that I feel what it is to direct an organisation of agents.
18. As a coworker, I want to start different floors' tasks in any order and have several running at once, so that I see the office work in parallel.
19. As a coworker, I want floor tasks that look like office work (picking up the break room, answering phones, working on computers, sorting mail), so that I connect the game to my own job.
20. As a coworker, I want each Director to review its Managers' reports before reporting to me, so that I see review at every layer.
21. As a coworker, I want to be told plainly that I am the Executive, so that I know my role is to set goals, make the calls that come up and accept results.
22. As a coworker, I want each new role introduced with one plain sentence on what it owns, so that I learn the role without reading a manual.
23. As a coworker, I want to see work go down the stack and results and blockers come back up, so that I understand delegation and reporting.
24. As a coworker, I want to see a blocked item travel up the stack one layer at a time and reach me, so that I learn that a good system knows when to ask a human.
25. As a coworker, I want to make the decision when a blocker reaches me, so that I feel the Executive's role.
26. As a coworker, I want to add new work while a floor is busy and see it absorbed without a restart, so that I see the system adapt.
27. As a coworker, I want to accept each floor's result, or not, so that I see that the human owns the outcome.
28. As a coworker, I want to see the whole stack side by side at the end (Worker, Manager, Director, and me as Executive), so that I can recall the shape after I close the tab.
29. As a coworker, I want to move to the next mode when I finish one and to go back to an earlier one, so that I control my pace.
30. As a coworker, I want my progress kept while I play in this tab, so that a reload does not throw me back to the start.
31. As a coworker, I want to finish the whole game in about the time it takes to read a short deck, so that it fits before the meeting.
32. As a coworker on a laptop, I want every control and the current lesson on screen together, so that I never hunt for the next step.
33. As a coworker who opens the link on a phone, I want the game to work without broken layout, so that I can still play.
34. As a coworker who uses a keyboard, I want to place agents, start floor tasks and advance without a mouse, so that I can play the whole game.
35. As a coworker using a screen reader, I want role changes, blockers and results announced, so that I can follow the run.
36. As a coworker, I want the game to work whether or not the live AI is available, and to say honestly which one planned the work, so that I trust what I see.
37. As a coworker, I want my play to stay private to my browser tab, so that nothing I do is stored or shared.
38. As Kayden presenting in the meeting, I want Presenter Mode to still give me the next teaching beat in each mode, so that I can walk the room through it live.
39. As Kayden, I want the role words in the game to be Worker, Manager, Director and Executive, so that the audience learns the words I use.
40. As Kayden, I want the game to show what agents can do now and what the systems around them make possible, so that coworkers leave with a sense of what is possible.
41. As an agent working on this repository, I want the mode ladder and the stack defined in one place, so that pages, tests and the presenter guide cannot drift apart.

## Implementation Decisions

- **Six modes, one-to-one with today's routes.** Before AI takes over Manual,
  Chat Window stays Chat Window, Agent Tools takes over Tool Use, Clean the Room
  takes over Single Agent, Clean the House takes over Small Team, and Run the
  Office takes over Swarm House. Existing paths keep working or redirect safely,
  as the legacy `/room` and `/warehouse` redirects do today.
- **One ladder definition.** A single pure module defines the six modes: name,
  goal sentence, the roles available, what the player places or starts, what
  each role owns, why a role unlocks, and the advance condition. Pages, the
  presenter cue and the role cards read from it. It has the same shape as the
  existing Swarm role and handoff module: plain data plus pure functions from
  run state to on-screen text.
- **The player is the Executive throughout.** No agent plays the Executive. The
  game names the player's role from the first mode where agents act on the
  player's goal, and makes it explicit in Run the Office, where the player
  starts floor tasks, decides blockers and accepts results.
- **Roles.** Workers do the work and check it themselves. Managers assign and
  review Workers' results and do none of the work themselves. Directors run a
  floor: they split its task across Managers and review their reports.
  Blockers travel up one layer at a time to the Executive. Resolving a blocker
  is not accepting the result. These match the orchestration model with
  Kayden's words: Worker for Implementor, Manager for Dispatcher, Director for
  the orchestrator above Managers.
- **Placement is the core verb.** From Clean the Room on, the player places
  agents into rooms (pointer and keyboard paths). The engine executes: "AI plans,
  engine executes" holds, sprites stay in the imperative canvas engine and no
  React render happens per frame.
- **Each role unlocks for a reason the player just felt.** A Manager unlocks
  when the house's rooms outgrow the player's briefing; Directors arrive when
  the job spans more than one floor. Unlock text states that reason.
- **Run the Office is floors of the house swarm.** Each floor reuses the
  current house swarm engine, with its live work, jam escalation and final
  report, and gets its own task and map. Kayden's examples are picking up the
  break room, answering phones, working on computers and sorting mail. The
  first build reads them as four floors, one task each. The Executive starts a
  floor's task, and several floors can run at once.
- **Self-guided first, presenter second.** A player who never touches Presenter
  Mode still gets each goal, unlock reason and next step in the game itself.
  Presenter Mode stays the meeting's pacing layer. Progress is kept per tab in
  the browser only; nothing is sent to a server or stored across people.
- **AI budget unchanged.** No model call is added without Kayden's approval.
  Today a swarm run may make about four calls. Run the Office must stay inside
  that budget, using the deterministic fallback for the planning beyond it, and
  label every plan's source honestly as S-007 requires. Raising the budget for
  more floors is a request to Kayden, not a build choice.
- **One vocabulary.** Worker, Manager, Director and Executive go into
  `LEXICON.md`. They replace Boss, Agent, Implementor, Dispatcher and the mixed
  wording across pages, logs, API prompts, test labels and the presenter guide.

## Testing Decisions

- A good test drives the game the way a player does and asserts what the player
  sees and can do: the goal on screen, the roles placeable, the unlock text, a
  floor task started, a blocker reaching the Executive, the final stack. It does
  not assert internal state names or timings.
- **Seam 1, the route in a browser (primary).** Extend the existing Playwright
  suites with a solo playthrough: a fresh tab, Presenter Mode untouched, from
  the home page through all six modes to accepting the Office floors' results.
  It runs on the fallback planner at 1366×768 and 1920×1080, plus a layout
  check at 390×844, and includes keyboard-only placement and floor starts.
  Prior art: the route contracts in the end-to-end suite, the viewport
  walkthrough and the Swarm rehearsal script.
- **Seam 2, the ladder module (unit).** Table tests over the ladder
  definition: mode order and names; each mode adds at most one role, in the
  order Worker, Manager, Director; the player is the Executive in every mode;
  unlock and advance conditions; floor tasks. Prior art: the orchestration and
  warehouse-rules unit tests.
- No other seam. Every check runs without an API key; the live-AI path stays
  optional proof.

## Out of Scope

- Ending the game with, or visualising, how agents built this website (rejected
  by Kayden 2026-11-30).
- A factory, a separate warehouse mode, or an agent playing the Executive.
- New model calls, paid services, a database, auth, multiplayer or any shared or
  server-side state.
- Mobile-first redesign; laptops stay the primary target and phones must only
  work.
- Map hold, worktrees, merging, clean-up, model tiers and other repository
  mechanics from the orchestration draft.
- Fixing PR #10's review findings, which belong to S-005; deployment, which
  belongs to S-008; and the Next.js upgrade, which belongs to S-004.

## Dependencies And Blockers

- S-005's Swarm House engine work (PR #10) should land first. PR #10 carries
  serious review findings recorded on it on 2026-11-30. Run the Office builds on
  its live work, escalation and acceptance. Its Implementor and Dispatcher
  wording is replaced here by Worker and Manager.
- S-007 supplies the fallback and provenance contract.

## Vertical Implementation Slices

| Ticket | Slice | Status | Blockers | Proof |
|---|---|---|---|---|
| TK-001 | Record Kayden's answers to OD-1 to OD-3 | done | none | Owner Statements and Owner Answers sections, 2026-11-30; doctor passed |
| TK-002 | One ladder definition drives the home page and six mode pages | ready | none | pending; GPT_OS #442 |
| TK-003 | Worker, Manager, Director and Executive are the only role words | blocked | PR #10 | pending; GPT_OS #443 |
| TK-004 | The game teaches itself without a presenter | ready | TK-002 | pending; GPT_OS #444 |
| TK-005 | Clean the Room: the player places a Worker | ready | TK-002 | pending; GPT_OS #445 |
| TK-006 | Clean the House: the player briefs a Worker in each room | ready | TK-005 | pending; GPT_OS #446 |
| TK-007 | Clean the House: the Manager unlocks and runs the Workers | ready | TK-006 | pending; GPT_OS #447 |
| TK-008 | Prefactor: a swarm floor is data, not code in WarehouseScene | blocked | PR #10 | pending; GPT_OS #448 |
| TK-009 | Run the Office: the player starts the break-room floor's task | ready | TK-003, TK-008 | pending; GPT_OS #449 |
| TK-010 | Run the Office: a mail floor, and floors run at once | ready | TK-009 | pending; GPT_OS #450 |
| TK-011 | Run the Office: phones and computers floors | ready | TK-010 | pending; GPT_OS #451 |
| TK-012 | Final stack recap and the solo playthrough proof | ready | TK-004, TK-007, TK-011 | pending; GPT_OS #452 |

Kayden approved this breakdown on 2026-11-30 and asked for it on GPT_OS's
[Main Board](https://github.com/users/KaydenClark/projects/5) for now: the Spec
is [GPT_OS #441](https://github.com/KaydenClark/GPT_OS/issues/441) and each
ticket is its sub-issue, with native blocking links. `PR #10` means this
repository's PR #10 landing on `main`; edit those rows to `ready` with blocker
`none` when it lands. Current URLs stay; only on-screen mode names change.

### Ticket Close Contracts

| Ticket | Done criteria | Required proof |
|---|---|---|
| S-009/TK-002 | One pure ladder module defines the six modes; home, page headers and previous/next links read from it; old paths still land; `AGENTS.md` and `BLUEPRINT.md` ladder lists renamed. | Ladder table unit tests plus landing, redirect and navigation browser assertions. |
| S-009/TK-003 | Only Worker, Manager, Director and Executive appear as role words in pages, logs, API prompts, tests, `LEXICON.md` and `PRESENTATION.md`; behaviour unchanged. | Wording search result plus full verification suite. |
| S-009/TK-004 | Each mode shows goal, controls, next step and the player's Executive role together without Presenter Mode; tab progress survives reload; home states what and how long. | Browser assertions at 1366×768 and 1920×1080, reload check, Presenter cue check. |
| S-009/TK-005 | The player places a Worker by pointer or keyboard and it finishes the room alone. | Pointer and keyboard placement, completion and Reset browser assertions. |
| S-009/TK-006 | The player places and briefs Workers in several house rooms, which work in parallel. | Multi-room placement and completion browser assertions. |
| S-009/TK-007 | The Manager unlocks with its reason, splits and reviews, does no cleaning, and absorbs live work. | Unlock, split, review and live-work browser assertions on the fallback. |
| S-009/TK-008 | The engine runs the house from one floor definition; Swarm House unchanged. | Unchanged Swarm end-to-end, pathing and rules tests plus a floor-reachability unit test. |
| S-009/TK-009 | Run the Office's break-room floor: the player starts it, a Director delegates and reviews, a blocker climbs to the player, decide and accept are separate. | Start, escalation, decision and acceptance browser assertions within the call budget. |
| S-009/TK-010 | A mail floor joins; two floors run at once inside the model-call budget with labelled provenance. | Parallel-floor and provenance browser assertions on the fallback. |
| S-009/TK-011 | Phones and computers floors run from floor definitions with pipeline-made sprites; four floors can run at once. | Browser assertions, `npm run sprites`, Visual QA matrix. |
| S-009/TK-012 | Final stack recap; screen-reader announcements; a solo six-mode playthrough passes; docs describe the new flow. | Solo Playwright playthrough at 1366×768, 1920×1080 and 390×844 with keyboard path, Visual QA matrix, full suite and doctor. |

## Acceptance Criteria

- [ ] The home page and routes present the six modes in order: Before AI, Chat
      Window, Agent Tools, Clean the Room, Clean the House, Run the Office; old
      links still land on the right mode.
- [ ] A coworker in a fresh tab, never touching Presenter Mode, can play all six
      modes and accept the Office floors' results with no outside help.
- [ ] The stack grows in the order Worker, Manager, Director, and each new role
      states why it unlocked.
- [ ] The player is the Executive in every mode, and no agent plays the
      Executive.
- [ ] The player places agents into rooms by pointer and by keyboard.
- [ ] Run the Office has several floors, each with its own task and a Director;
      the player starts floor tasks, and more than one can run at once.
- [ ] Workers do the work; Managers and Directors delegate and review and do
      none of it themselves; only the Executive accepts.
- [ ] A blocker travels up the stack to the Executive, and resolving it is shown
      as different from accepting the result.
- [ ] Live new work is absorbed without a restart in Clean the House and Run the
      Office.
- [ ] The goal, controls and next step are on screen together at 1366×768 and
      1920×1080, and nothing breaks at 390×844.
- [ ] Only Worker, Manager, Director and Executive appear as role words across
      pages, logs, API prompts, Lexicon and the presenter guide.
- [ ] No model call is added without Kayden's approval; every mode completes on
      the fallback with honest provenance.
- [ ] Lint, unit, build, end-to-end, walkthrough and doctor pass on the exact
      candidate, and Presenter Mode still cues each mode.

## Documentation Impact

- `BLUEPRINT.md`: product surfaces table, ladder rule and non-goals ("new
  modes" in S-006 terms) for the renamed six modes.
- `AGENTS.md` project guardrails: the preserved six-mode ladder list.
- `LEXICON.md`: the six mode names; Worker, Manager, Director, Executive; floor.
- `PRESENTATION.md`, `README.md` and `RUNBOOK.md` QA steps for the new flow.

## Append-Only Evidence And Execution Log

| Date | Ticket | Event | Verification | Docs | Remaining gap |
|---|---|---|---|---|---|
| 2026-11-30 | planning | Created from Kayden's statement of purpose and his scale-ladder correction, after a critic review of PR #10 against the GPT_OS orchestration draft. | `node tools/spec-workbench.mjs doctor` after render. | Added S-009; recorded the purpose in `BLUEPRINT.md`. | OD-1 to OD-3, then tickets. |
| 2026-11-30 | TK-001 | Recorded Kayden's answers: six renamed modes ending in Run the Office; Worker, Manager, Director, Executive; the player is the Executive; office floors each like the house swarm, with their own tasks, started by the Executive. | `node tools/spec-workbench.mjs doctor` after render. | Rewrote the Spec around the answers; updated the purpose line in `BLUEPRINT.md`. | `to-tickets` writes the build slices. |
| 2026-11-30 | planning | Kayden approved the to-tickets breakdown and asked for it on GPT_OS's board: Spec GPT_OS #441, tickets #442 to #452 with native blocking links. | `node tools/spec-workbench.mjs render` then `doctor`. | Added TK-002 to TK-012 and their close contracts. | Build TK-002 onward; PR #10 gates TK-003 and TK-008. |

## Completion Result

Pending.

## Remaining Limitations Or Follow-Up Specs

- None yet.

## Supersession

- Supersedes: S-006's mode names and the content of its modes 5 and 6 (Small
  Team and Swarm House), once this spec completes
- Superseded by: none

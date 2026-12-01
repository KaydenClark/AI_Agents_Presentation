# S-009 - Stack The Agents

> Generated from LLM Workbench v2.3. Stable path
> `specs/S-009-stack-the-agents/SPEC.md`; never move between status folders.

**Spec ID:** S-009
**Status:** planned
**Priority:** 2
**Owner:** Kayden (product); Engineer unassigned
**Updated:** 2026-11-30
**Catalog description:** Let coworkers play the game alone before the meeting and watch agents stack as the cleanup grows from a room to a house, a warehouse and an office.
**Blockers:** Owner decisions OD-1 to OD-3 below; S-005 delivery of the Swarm House role work (PR #10, open with serious review findings)
**Latest event:** Spec created from Kayden's 2026-11-30 statement of the presentation's purpose and its scale ladder.
**Next gate:** Kayden answers OD-1 to OD-3; then `to-tickets` writes the slices.

## Owner Statements

Kayden, 2026-11-30, on the purpose of the presentation:

> "The initial idea of this presentation was to show off that it is now just as easy to have a website created than create a power point. And I wanted this to be something that I could send to my coworkers before the meeting I had with them and they could play through it and learn like it was a game. I wanted it to show off what the Agents are capable of now, and what its possible to do with the systems around them."

Kayden, 2026-11-30, on what the game should show, correcting a proposal to end
the game with how agents built this site:

> "Not ending in agents building the site. I still want to keep the metaphor objective of clean the room -> house -> warehouse -> Office (instead of factory). And then it should show Worker -> Worker + Manger -> Worker + Manger + Director -> Worker + Manger + Director + Executive. It should show how you can start to stack the agents once you can place them in the rooms"

## Problem Statement

Kayden wants to send the site to coworkers before a meeting so that each of
them can play it alone, like a game, and arrive already understanding what
agents can do today and what the systems around them make possible. The site is
built for a presenter: Presenter Mode is on by default, and the hard moments
(the jam, the live-work checkpoint, the final report) depend on someone who
knows when to click. A coworker playing alone can miss the lesson.

The ladder also stops short of the story Kayden wants told. The game never
shows the organisation growing with the job. Swarm House puts the Executive,
Director, Dispatchers and Implementors on screen all at once, so a player never
sees why each layer appears. The player watches agents but never places them,
so "you can start to stack the agents once you can place them in the rooms" is
never something they do.

## Solution

A coworker opens the link alone and plays a cleanup that grows in scale. Each
scale adds exactly one role to the stack:

| Scale | Stack the player works with |
|---|---|
| Room | Worker |
| House | Worker + Manager |
| Warehouse | Worker + Manager + Director |
| Office | Worker + Manager + Director + Executive |

The player places agents into rooms. Once one Worker can clean one room, the
player places Workers in more rooms. When there are too many rooms for the
player to brief each Worker, a Manager appears to run them. When there are too
many Managers, a Director appears. At the Office the Executive completes the
stack. Each new role arrives because the job outgrew the previous stack, and the
game says so in plain words. The player learns the hierarchy by building it,
not by being shown a finished org chart.

The game teaches itself. Every scale states its goal, what the player can place,
what just changed and how to advance, without a presenter. Presenter Mode stays
available for the meeting itself. The first steps of the existing ladder
(manual, chat, tool use) still explain why an agent is different from a chat
window. The scale ladder is where the agents stack.

## User Stories

1. As a coworker who received the link, I want to open it and know within a few seconds what the game is and how long it takes, so that I decide to play it before the meeting.
2. As a coworker, I want to play the whole game alone without a presenter, so that I can learn on my own time.
3. As a coworker, I want each scale to tell me its goal in one sentence, so that I always know what "done" looks like.
4. As a coworker, I want to see which roles I can place at this scale, so that I know what my tools are.
5. As a coworker, I want to place a Worker in a messy room and watch it clean that room on its own, so that I see an agent finish a job I would otherwise do myself.
6. As a coworker, I want to place Workers in more than one room, so that I see several agents work in parallel.
7. As a coworker, I want to feel the cost of briefing every Worker myself as rooms multiply, so that I understand why a Manager helps.
8. As a coworker, I want a Manager to become available when the house outgrows what I can brief, so that the new role arrives for a reason I just felt.
9. As a coworker, I want to place a Manager over a group of rooms and give it one goal, so that I see one instruction turn into many Worker tasks.
10. As a coworker, I want the Manager to check its Workers' results before reporting, so that I see that delegated work gets reviewed.
11. As a coworker, I want a Director to become available at the warehouse when there are more Managers than I can follow, so that the third layer arrives for a reason.
12. As a coworker, I want the Director to split the warehouse goal across Managers, so that I see planning at a higher level.
13. As a coworker, I want the Director to review the Managers' reports, so that I see review follow delegation at every layer.
14. As a coworker, I want the Executive to complete the stack at the Office, so that I see where a human's judgment and acceptance sit.
15. As a coworker, I want the game to show the whole stack side by side at the end (Worker, Manager, Director, Executive), so that I can recall the shape after I close the tab.
16. As a coworker, I want each new role introduced with one plain sentence on what it owns, so that I learn the role without reading a manual.
17. As a coworker, I want to see work go down the stack and results and blockers come back up, so that I understand the direction of delegation and reporting.
18. As a coworker, I want to see a blocked item travel up the stack to the right person, so that I learn that a good system knows when to ask a human.
19. As a coworker, I want to make the decision when a blocker reaches me, so that I feel what the Executive's role is.
20. As a coworker, I want to add new mess while the stack is working and see it absorbed without a restart, so that I see the system adapt.
21. As a coworker, I want to accept or not accept the result at the end, so that I see that the human owns the outcome.
22. As a coworker, I want the clean-the-mess goal to stay the same across scales, so that only the size of the job and the stack change.
23. As a coworker, I want to see how the earlier modes (manual, chat, tool use) lead into placing agents, so that the contrast between a chat window and an agent stays clear.
24. As a coworker, I want to move to the next scale when I finish one and to go back to an earlier one, so that I control my pace.
25. As a coworker, I want my progress kept while I play in this tab, so that a reload does not throw me back to the start.
26. As a coworker, I want to finish the whole game in about the time it takes to read a short deck, so that it fits before the meeting.
27. As a coworker on a laptop, I want every control and the current lesson on screen together, so that I never have to hunt for the next step.
28. As a coworker who opens the link on a phone, I want the game to work without broken layout, so that I can still play.
29. As a coworker who uses a keyboard, I want to place agents and advance without a mouse, so that I can play the whole game.
30. As a coworker using a screen reader, I want role changes, blockers and results announced, so that I can follow the run.
31. As a coworker, I want the game to work whether or not the live AI is available, and to say honestly which one planned the work, so that I trust what I see.
32. As a coworker, I want my play to stay private to my browser tab, so that nothing I do is stored or shared.
33. As Kayden presenting in the meeting, I want Presenter Mode to still give me the next teaching beat at each scale, so that I can walk the room through it live.
34. As Kayden, I want to point the meeting at "the stack you built", so that the discussion starts from shared experience.
35. As Kayden, I want the role words in the game to match the words I use in the meeting, so that the audience is not taught two vocabularies.
36. As Kayden, I want the stack in the game to match my orchestration model (who delegates, who reviews, who accepts), so that the game does not teach something I would correct later.
37. As Kayden, I want the game to show what agents can do now and what the systems around them make possible, so that coworkers leave with a sense of what is possible.
38. As an agent working on this repository, I want the scale ladder defined in one place, so that the pages, tests and presenter guide cannot drift apart.

## Implementation Decisions

- **One ladder definition.** A single pure module defines the four scales: the
  roles available at each, what the player places, the goal sentence, what each
  role owns, the reason a new role unlocks, and the condition for advancing.
  Pages, the presenter cue and the role cards read from it. It has the same
  shape as the existing Swarm role and handoff module: plain data plus pure
  functions from run state to on-screen text.
- **Placement is the core verb.** The player places agents into rooms (pointer
  and keyboard paths). The engine executes: "AI plans, engine executes" holds,
  sprites stay in the imperative canvas engine and no React render happens per
  frame.
- **Each role unlocks for a reason the player just felt.** A Manager unlocks
  when the rooms outgrow the player's briefing; a Director when the Managers
  outgrow the player's attention; the Executive role completes the stack at the
  Office. Unlock text states that reason.
- **One goal across scales.** The objective stays "clean the mess"; only the
  scale (Room, House, Warehouse, Office) and the stack change. The Office
  replaces the factory idea.
- **Roles follow the orchestration model.** Workers do the work and check it
  themselves. Managers assign and review Workers' results and do no cleaning
  themselves. Directors split the goal across Managers and review their reports.
  The Executive sets the goal, decides blockers that come up the stack and
  alone accepts the result. Blockers travel up one layer at a time. Resolving a
  blocker is not acceptance.
- **Self-guided first, presenter second.** A player who never touches Presenter
  Mode still gets each goal, unlock reason and next step in the game itself.
  Presenter Mode keeps its role as the meeting's pacing layer. Progress is kept
  per tab in the browser only; nothing is sent to a server or stored across
  people.
- **Existing ladder kept as the lead-in.** Manual, Chat and Tool Use stay as the
  contrast between doing the work, getting an answer and taking one action.
  Where the four scales sit among the six current modes is OD-1.
- **AI budget unchanged.** No model call is added. Each scale is completable on
  the deterministic fallback, with honest provenance labels as S-007 requires.
  Any added call needs Kayden's approval first.
- **Swarm engine reused.** The house engine, live work, jam/escalation and final
  report carry forward into the larger scales rather than being rebuilt.
- **Vocabulary is settled once.** The role words chosen in OD-2 go into
  `LEXICON.md` and replace the old Boss/Manager/Agent and mixed wording across
  pages, logs, API prompts and the presenter guide.

## Testing Decisions

- A good test drives the game the way a player does and asserts what the player
  sees and can do: the goal on screen, the roles placeable, the unlock text, a
  blocker reaching the Executive, the final stack. It does not assert internal
  state names or timings.
- **Seam 1, the route in a browser (primary).** Extend the existing Playwright
  suites with a solo playthrough: a fresh tab, Presenter Mode untouched, from
  the home page through Room, House, Warehouse and Office to acceptance. It runs
  on the fallback planner at 1366×768 and 1920×1080, plus a layout check at
  390×844, and includes a keyboard-only placement path. Prior art: the route
  contracts in the end-to-end suite, the viewport walkthrough and the Swarm
  rehearsal script.
- **Seam 2, the ladder module (unit).** Table tests over the ladder definition:
  each scale adds exactly one role in the order Worker, Manager, Director,
  Executive; unlock and advance conditions; role text. Prior art: the
  orchestration and warehouse-rules unit tests.
- No new seam beyond these two. The build-history seam first proposed was
  dropped with the build-story ending (see Owner Statements).
- Every check runs without an API key. The live-AI path stays optional proof.

## Owner Decisions

These block ticket writing. Each lists the proposal that reads Kayden's
2026-11-30 words most directly, and the main alternative.

- **OD-1: where the four scales sit in the mode ladder.** Proposal: Manual, Chat
  and Tool Use stay as the lead-in; Single Agent becomes the Room (one Worker);
  Small Team moves into the House (Worker + Manager); Swarm House becomes the
  Warehouse (adds the Director); a new Office completes the stack (adds the
  Executive). Alternative: keep all six current modes unchanged and add the four
  scales as a separate "stack the agents" path after them.
- **OD-2: role words on screen.** Worker and Manager (Kayden's words
  2026-11-30), or Implementor and Dispatcher (the orchestration draft and
  PR #10), or one shown as an alias of the other.
- **OD-3: who the Executive is at the Office.** The player as the human
  Executive (the orchestration draft's meaning), or an agent the player places,
  with the player above it.

## Out of Scope

- Ending the game with, or visualising, how agents built this website (rejected
  by Kayden 2026-11-30).
- A factory scale.
- New model calls, paid services, a database, auth, multiplayer or any shared or
  server-side state.
- Mobile-first redesign; laptops stay the primary target and phones must only
  work.
- Map hold, worktrees, merging, clean-up, model tiers and other repository
  mechanics from the orchestration draft.
- Fixing PR #10's review findings, which belong to S-005; deployment, which
  belongs to S-008; and the Next.js upgrade, which belongs to S-004.

## Dependencies And Blockers

- OD-1 to OD-3 must be answered before tickets are written.
- S-005's Swarm House role work (PR #10) should land first. PR #10 carries
  serious review findings recorded on it on 2026-11-30, and this spec builds on
  its roles, live work and escalation.
- S-007 supplies the fallback and provenance contract.

## Vertical Implementation Slices

| Ticket | Slice | Status | Blockers | Proof |
|---|---|---|---|---|
| TK-001 | Record Kayden's answers to OD-1 to OD-3 here and write the build slices with `to-tickets` | blocked | OD-1, OD-2, OD-3 | pending |

The build slices are written by `to-tickets` after the owner decisions.

## Acceptance Criteria

- [ ] A coworker in a fresh tab, never touching Presenter Mode, can play from
      the home page through Room, House, Warehouse and Office to acceptance with
      no outside help.
- [ ] Each scale adds exactly one role, in the order Worker, Manager, Director,
      Executive, and states why it unlocked.
- [ ] The player places agents into rooms by pointer and by keyboard.
- [ ] Every role behaves as the orchestration model says: Workers do the work,
      Managers and Directors delegate and review and do none of it themselves,
      and only the Executive accepts.
- [ ] A blocker travels up the stack to the Executive, and resolving it is shown
      as different from accepting the result.
- [ ] Live new work is absorbed without a restart at the larger scales.
- [ ] The goal, controls and next step are on screen together at 1366×768 and
      1920×1080, and nothing breaks at 390×844.
- [ ] One role vocabulary appears across pages, logs, API prompts, Lexicon and
      the presenter guide.
- [ ] No model call is added; every scale completes on the fallback with honest
      provenance.
- [ ] Lint, unit, build, end-to-end, walkthrough and doctor pass on the exact
      candidate, and Presenter Mode still cues each scale.

## Documentation Impact

- `BLUEPRINT.md`: purpose, product surfaces and the ladder rule once OD-1 is
  answered.
- `AGENTS.md` project guardrails: the preserved ladder list once OD-1 is
  answered.
- `LEXICON.md`: Scale ladder, Room/House/Warehouse/Office and the OD-2 role
  words.
- `PRESENTATION.md`, `README.md` and `RUNBOOK.md` QA steps for the new flow.

## Append-Only Evidence And Execution Log

| Date | Ticket | Event | Verification | Docs | Remaining gap |
|---|---|---|---|---|---|
| 2026-11-30 | planning | Created from Kayden's statement of purpose and his scale-ladder correction, after a critic review of PR #10 against the GPT_OS orchestration draft. | `node tools/spec-workbench.mjs doctor` after render. | Added S-009; recorded the purpose in `BLUEPRINT.md`. | OD-1 to OD-3, then tickets. |

## Completion Result

Pending.

## Remaining Limitations Or Follow-Up Specs

- None yet.

## Supersession

- Supersedes: S-006's ladder shape for the modes OD-1 changes, once answered
- Superseded by: none

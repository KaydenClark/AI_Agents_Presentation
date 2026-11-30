// End-to-end smoke test for the game modes, driven with a real browser.
//
//   1. npm run dev                       # serves on :3000
//   2. npx playwright install chromium   # one-time, downloads the browser
//   3. npm run test:e2e                  # in another terminal
//
// Point at a different origin with E2E_BASE, e.g.
//   E2E_BASE=http://localhost:3100 npm run test:e2e
// Use a pre-installed browser instead of the Playwright download with
//   E2E_CHROMIUM=/path/to/chromium npm run test:e2e
import { chromium } from "playwright";

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const results = [];
let failures = 0;

function check(name, cond, detail = "") {
  const ok = !!cond;
  if (!ok) failures++;
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function postRaw(path, body) {
  const response = await fetch(new URL(path, BASE), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  return { status: response.status, body: await response.json() };
}

async function itemsLeft(page) {
  const txt = await page.getByText(/item(s)? left/i).first().innerText();
  const m = txt.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : NaN;
}

async function submitEnabled(page) {
  return !(await page.getByRole("button", { name: "Submit" }).isDisabled());
}

async function waitSubmitEnabled(page, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await submitEnabled(page)) return true;
    await sleep(120);
  }
  return false;
}

// After a manual step, Submit re-enables UNLESS that step cleared the last
// task (all done -> Submit stays disabled by design).
async function waitIdleOrClean(page, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await submitEnabled(page)) return true;
    if ((await page.getByText(/Room clean/i).count()) > 0) return true;
    await sleep(120);
  }
  return false;
}

async function run() {
  const browser = await chromium.launch(
    process.env.E2E_CHROMIUM
      ? { executablePath: process.env.E2E_CHROMIUM }
      : {},
  );
  const page = await browser.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // The malformed-JSON API contract checks above intentionally provoke 400
    // responses, which Chromium logs as resource errors. Don't count those.
    const url = m.location()?.url ?? "";
    if (/\/api\/(boss|manager)-plan/.test(url) && /status of 400/.test(m.text())) return;
    consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(e.message));

  // ---------- Landing ----------
  await page.goto(BASE, { waitUntil: "networkidle" });
  const landingShell = page.locator("main").first();
  const landingStyles = await landingShell.evaluate((el) => {
    const styles = window.getComputedStyle(el);
    return {
      backgroundColor: styles.backgroundColor,
      color: styles.color,
      display: styles.display,
    };
  });
  check("Landing CSS bundle is applied",
    landingStyles.backgroundColor === "rgb(10, 10, 10)" &&
    landingStyles.color === "rgb(247, 247, 247)" &&
    landingStyles.display === "flex",
    `bg=${landingStyles.backgroundColor}, color=${landingStyles.color}, display=${landingStyles.display}`);
  check("Landing has all six game mode links",
    (await page.getByRole("link", { name: /Manual Game/i }).count()) > 0 &&
    (await page.getByRole("link", { name: /Chat Window/i }).count()) > 0 &&
    (await page.getByRole("link", { name: /Tool Use/i }).count()) > 0 &&
    (await page.getByRole("link", { name: /Single Agent/i }).count()) > 0 &&
    (await page.getByRole("link", { name: /Small Team/i }).count()) > 0 &&
    (await page.getByRole("link", { name: /Swarm House/i }).count()) > 0);

  // ---------- Legacy redirects ----------
  await page.goto(`${BASE}/room`, { waitUntil: "networkidle" });
  check("Legacy /room redirects to Single Agent",
    page.url().includes("/agent") &&
    (await page.getByText(/Single Agent/i).count()) > 0);
  await page.goto(`${BASE}/warehouse`, { waitUntil: "networkidle" });
  check("Legacy /warehouse redirects to Swarm House",
    page.url().includes("/swarm") &&
    (await page.getByText(/Swarm House/i).count()) > 0);

  // ---------- API fallback contracts ----------
  const managerApi = await page.evaluate(async () => {
    const response = await fetch("/api/manager-plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        managerId: "KITCHEN",
        managerName: "Kitchen Manager",
        instruction: "Clean the house",
        agents: [{ id: "K1" }, { id: "K2" }],
        jobs: [{ id: "dish-1", workUnits: 2 }, { id: "dish-2", workUnits: 1 }],
      }),
    });
    return { status: response.status, body: await response.json() };
  });
  check("Manager API covers every submitted job",
    managerApi.status === 200 &&
    ["ai", "fallback"].includes(managerApi.body.source) &&
    managerApi.body.agentQueues?.length === 2 &&
    managerApi.body.agentQueues.flatMap((q) => q.jobIds).sort().join(",") === "dish-1,dish-2",
    JSON.stringify(managerApi));

  const badManagerApi = await postRaw("/api/manager-plan", "not json");
  check("Manager API rejects malformed JSON without crashing",
    badManagerApi.status === 400 && badManagerApi.body.source === "fallback",
    JSON.stringify(badManagerApi));

  const bossApi = await page.evaluate(async () => {
    const response = await fetch("/api/boss-plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        instruction: "Clean the house",
        scenario: {
          id: "test",
          title: "Test house",
          urgency: "normal",
          groups: [
            { id: "dishes", label: "dishes", managerId: "KITCHEN", room: "Kitchen", quantity: 2, workUnits: 2, traits: ["fragile"] },
            { id: "laundry", label: "laundry", managerId: "LAUNDRY", room: "Laundry", quantity: 2, workUnits: 2, traits: [] },
            { id: "books", label: "books", managerId: "OFFICE", room: "Office", quantity: 2, workUnits: 2, traits: [] },
          ],
        },
        managers: [
          { id: "KITCHEN", name: "Kitchen Manager", specialty: "Dishes", agentCount: 2 },
          { id: "LAUNDRY", name: "Laundry Manager", specialty: "Laundry", agentCount: 2 },
          { id: "OFFICE", name: "Office Manager", specialty: "Books", agentCount: 2 },
        ],
      }),
    });
    return { status: response.status, body: await response.json() };
  });
  check("Boss API assigns every group to the three Managers",
    bossApi.status === 200 &&
    ["ai", "fallback"].includes(bossApi.body.source) &&
    bossApi.body.assignments?.length === 3 &&
    bossApi.body.assignments.flatMap((a) => a.groupIds).sort().join(",") === "books,dishes,laundry",
    JSON.stringify(bossApi));

  const badBossApi = await postRaw("/api/boss-plan", "not json");
  check("Boss API rejects malformed JSON without crashing",
    badBossApi.status === 400 && badBossApi.body.source === "fallback",
    JSON.stringify(badBossApi));

  // ---------- Mode 1: Manual Game ----------
  await page.goto(`${BASE}/manual`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);

  check("Manual Game shows a drag task list with destinations",
    (await page.getByText(/Trash -> Trash can/i).count()) > 0 &&
    (await page.getByText(/Cup -> Sink/i).count()) > 0 &&
    (await page.getByText(/Book -> Bookshelf/i).count()) > 0);
  check("Manual Game shows top-down drag room",
    (await page.getByLabel(/Manual drag room/i).count()) > 0 &&
    (await page.getByText(/Trash can/i).count()) > 0 &&
    (await page.getByText(/Bookshelf/i).count()) > 0);
  check("Manual Game: no agent worker present",
    (await page.getByText(/Agent worker/i).count()) === 0);

  await page.getByRole("button", { name: /^Trash item/i }).click();
  check("Manual Game: selected item gives visible destination guidance",
    (await page.getByText(/Trash selected\. Choose Trash can\./i).count()) > 0);
  await page.getByRole("button", { name: /^Sink destination/i }).click();
  check("Manual Game: wrong destination shows a visible recovery message",
    (await page.getByText(/Try again: Trash belongs at Trash can, not Sink\./i).count()) > 0);

  const manualMoves = [
    ["Trash", "Trash can"],
    ["Cup", "Sink"],
    ["Book", "Bookshelf"],
  ];
  for (const [item, dest] of manualMoves) {
    await page.getByRole("button", { name: new RegExp(`^${item} item`, "i") }).click();
    await page.getByRole("button", { name: new RegExp(`^${dest} destination`, "i") }).click();
  }
  check("Manual Game: player can put every item where it belongs",
    (await page.getByText(/Manual room complete/i).count()) > 0);

  await page.getByRole("button", { name: /Reset/i }).click();
  await page.waitForTimeout(200);
  check("Manual Game: Reset restores three draggable items",
    (await page.getByText(/3 jobs left/i).count()) > 0);

  // ---------- Mode 2: Chat Window ----------
  await page.goto(`${BASE}/chat`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const chatStartCount = await itemsLeft(page);
  await page.getByLabel(/Prompt/i).fill("tidy the room");
  await page.getByRole("button", { name: "Submit" }).click();
  check("Chat: produces an answer",
    (await page.getByText(/Here is a plan/i).count()) > 0);
  check("Chat: room state does not change from output alone",
    (await itemsLeft(page)) === chatStartCount,
    `started ${chatStartCount}, now ${await itemsLeft(page)}`);

  // ---------- Mode 3: Tool Use ----------
  await page.goto(`${BASE}/tool-use`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);

  const startCount = await itemsLeft(page);
  check("Tool Use starts with 6-8 messes", startCount >= 6 && startCount <= 8, `got ${startCount}`);
  check("Tool Use shows top-down tool room",
    (await page.getByLabel(/Top-down tool-use room/i).count()) > 0 &&
    (await page.getByText(/Bookshelf tool/i).count()) > 0 &&
    (await page.getByText(/Sink tool/i).count()) > 0);
  check("Tool Use: no agent worker present",
    (await page.getByText(/Agent worker/i).count()) === 0);

  let prev = startCount;
  let stepBugs = 0;
  for (let i = 0; i < startCount; i++) {
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("button", { name: "Submit" }).click({ force: true }).catch(() => {});
    const ok = await waitIdleOrClean(page);
    if (!ok) { stepBugs++; break; }
    const now = await itemsLeft(page);
    if (now !== prev - 1) stepBugs++;
    prev = now;
  }
  check("Tool Use: each submit clears exactly one item (no double-processing)", stepBugs === 0, `${stepBugs} anomalies`);
  check("Tool Use: room reaches 0 items", prev === 0, `ended at ${prev}`);
  check("Tool Use: 'Room clean' indicator appears",
    (await page.getByText(/Room clean/i).count()) > 0);
  check("Tool Use: progress bar reads done",
    (await page.getByText(new RegExp(`${startCount}/${startCount} done`)).count()) > 0);
  check("Tool Use: completion card matches the number of submitted actions",
    (await page.getByText(new RegExp(`Done - it took ${startCount} separate submits\\.`)).count()) > 0);
  check("Tool Use: submit disabled when all tasks are done",
    await page.getByRole("button", { name: "Submit" }).isDisabled());

  await page.getByRole("button", { name: /Reset room/i }).click();
  await page.waitForTimeout(300);
  check("Tool Use: Reset restocks the room", (await itemsLeft(page)) === startCount);

  // Repetition nudge appears after a few manual submits.
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Submit" }).click();
    await waitIdleOrClean(page);
  }
  check("Tool Use: nudge to try Agent mode appears after repeated submits",
    (await page.getByText(/Getting repetitive/i).count()) > 0);

  // ---------- Mode 4: Single Agent ----------
  await page.goto(`${BASE}/agent`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  check("Agent: starts with a full room", (await itemsLeft(page)) === startCount);
  check("Agent: agent worker is present",
    (await page.getByText(/Agent worker/i).count()) > 0);

  await page.getByRole("button", { name: "Submit" }).click();
  const agentStart = Date.now();
  let agentCleared = false;
  while (Date.now() - agentStart < 45000) {
    if ((await page.getByText(/Room clean/i).count()) > 0 && (await itemsLeft(page)) === 0) {
      agentCleared = true; break;
    }
    await sleep(300);
  }
  check("Agent: one submit cleans the whole room on its own", agentCleared);
  check("Agent: loop self-terminates (submit disabled at end)",
    await page.getByRole("button", { name: "Submit" }).isDisabled());

  // ---------- Mode 4: route controls locked while busy ----------
  await page.getByRole("button", { name: /Reset room/i }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Submit" }).click();
  await page.waitForTimeout(900);
  check("Agent: dedicated route has no manual-mode toggle",
    (await page.getByRole("button", { name: "manual" }).count()) === 0);
  check("Agent: Reset is disabled mid-run",
    await page.getByRole("button", { name: /Reset room/i }).isDisabled());
  let lockRunCleared = false;
  const lockRunStart = Date.now();
  while (Date.now() - lockRunStart < 45000) {
    if ((await page.getByText(/Room clean/i).count()) > 0 && (await itemsLeft(page)) === 0) {
      lockRunCleared = true; break;
    }
    await sleep(300);
  }
  check("Agent: locked busy run still completes", lockRunCleared);

  // ---------- Mode 5: Small Team ----------
  await page.goto(`${BASE}/team`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  check("Team shows manager and two agents",
    (await page.getByText(/1 Manager/i).count()) > 0 &&
    (await page.getByText(/2 Agents/i).count()) > 0);
  await page.getByRole("button", { name: "Submit" }).click();
  let teamDone = false;
  const teamStart = Date.now();
  while (Date.now() - teamStart < 30000) {
    if ((await page.getByText(/Team report delivered/i).count()) > 0) { teamDone = true; break; }
    await sleep(300);
  }
  check("Team: one manager splits work across two agents", teamDone);
  check("Team: both agents report complete",
    (await page.getByText(/Agent [AB]: complete/i).count()) === 2,
    `${await page.getByText(/Agent [AB]: complete/i).count()} agents`);
  check("Team uses a two-room house with a left mess room and right work room",
    (await page.getByText(/Messy living room/i).count()) > 0 &&
    (await page.getByText(/Team work room/i).count()) > 0 &&
    (await page.getByText(/Play room mess/i).count()) === 0 &&
    (await page.getByText(/Kitchen work room/i).count()) === 0 &&
    (await page.getByText(/Laundry work room/i).count()) === 0);

  // ---------- Mode 6: Swarm ----------
  await page.goto(`${BASE}/swarm`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  check("Warehouse shows top-down facility map",
    (await page.getByLabel(/Top-down swarm facility/i).count()) > 0 &&
    (await page.getByText(/Director office/i).count()) > 0 &&
    (await page.getByText(/Report paths/i).count()) > 0);
  check("Warehouse uses fixed Clean the house instruction",
    (await page.getByText(/Your instruction as Executive/i).count()) > 0 &&
    (await page.getByText(/^Clean the house$/i).count()) > 0);
  const handoffText = (role) => page.locator(`[data-handoff="${role}"]`).innerText();
  check("Warehouse: exhibits all four roles in delegation order",
    (await page.locator("[data-handoff]").evaluateAll((nodes) => nodes.map((n) => n.dataset.handoff))).join(",") ===
      "Executive,Director,Dispatcher,Implementor");
  check("Warehouse: the human owns the start and acceptance is unavailable",
    await handoffText("Executive") === "Set the goal" &&
    await page.getByRole("button", { name: "Accept as Executive" }).count() === 0);
  check("Warehouse: Presenter Mode is on by default",
    await page.getByLabel(/Presenter mode/i).isChecked().catch(() => false));
  check("Warehouse: Presenter cue starts with the first live-demo step",
    (await page.getByText(/One instruction enters the system\. Click Submit\./i).count()) > 0);
  check("Warehouse: palette is dormant before Submit",
    await page.getByRole("button", { name: /Plate/i }).isDisabled());
  await page.getByRole("button", { name: "Submit" }).click();

  const decisionStart = Date.now();
  let bossDecision = false;
  while (Date.now() - decisionStart < 20000) {
    if ((await page.getByText(/Director decision: why each Dispatcher got this work/i).count()) > 0) {
      bossDecision = true; break;
    }
    await sleep(300);
  }
  check("Warehouse: Director decision panel appears", bossDecision);
  check("Warehouse: Presenter cue explains the Director decision step",
    (await page.getByText(/Director assigned the rooms\. Open the decision to see why\./i).count()) > 0);
  check("Warehouse: Director decision is expanded in Presenter Mode",
    (await page.getByText(/Priority \d: /i).count()) >= 3,
    `${await page.getByText(/Priority \d: /i).count()} visible priorities`);
  check("Warehouse: Dispatchers produce per-implementor plans",
    (await page.getByText(/Dispatcher (AI|fallback)/).count()) === 3,
    `${await page.getByText(/Dispatcher (AI|fallback)/).count()} manager badges`);
  const workingStart = Date.now();
  while (Date.now() - workingStart < 12000) {
    if ((await page.getByText(/^Working$/).count()) > 0) break;
    await sleep(250);
  }
  check("Warehouse: palette is enabled once Agents are working",
    !(await page.getByRole("button", { name: /Plate/i }).isDisabled()));

  // Drops are intentionally rejected (with a visible hint) until the Boss has
  // dispatched the plan, so wait for the dispatch note before clicking, then
  // retry the click like a presenter would if a drop does not register.
  const dispatchStart = Date.now();
  while (Date.now() - dispatchStart < 15000) {
    if ((await page.getByText(/Director assigned a plan/i).count()) > 0) break;
    await sleep(250);
  }
  await page.getByRole("button", { name: /Plate/i }).click();
  const map = page.getByLabel(/Top-down swarm facility/i).first();
  const box = await map.boundingBox();
  async function dropPlateUntil(count, xFrac, yFrac, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (box) {
        await map.click({
          position: { x: box.width * xFrac, y: box.height * yFrac },
        });
      }
      const settle = Date.now();
      while (Date.now() - settle < 2500) {
        if ((await page.getByText(/Player dropped a plate/i).count()) >= count) return true;
        await sleep(250);
      }
    }
    return false;
  }
  async function waitForLiveWorkCheckpoint(timeout = 50000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if ((await page.getByText(/Live-work checkpoint: add another item or finish the rehearsal\./i).count()) > 0) {
        return true;
      }
      await sleep(400);
    }
    return false;
  }
  async function waitForWarehouseWorking(timeout = 12000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if ((await page.getByText(/^Working$/).count()) > 0) return true;
      await sleep(250);
    }
    return false;
  }
  const spawnedWork = await dropPlateUntil(1, 0.25, 0.48);
  check("Warehouse: player can spawn one palette item into the live house", spawnedWork);
  const secondSpawnedWork = await dropPlateUntil(2, 0.35, 0.62);
  check("Warehouse: selected palette item stays armed for repeated drops", secondSpawnedWork);
  check("Warehouse: Presenter cue explains live new work after a drop",
    (await page.getByText(/New work entered without resetting the run\./i).count()) > 0);

  const liveWorkCheckpoint = await waitForLiveWorkCheckpoint();
  check("Warehouse: Presenter Mode holds a live-work checkpoint after queues drain", liveWorkCheckpoint);
  check("Warehouse: checkpoint keeps the palette and Reset available",
    !(await page.getByRole("button", { name: /Plate/i }).isDisabled()) &&
    !(await page.getByRole("button", { name: "Reset" }).isDisabled()));
  const finishRehearsal = page.getByRole("button", { name: "Finish rehearsal" });
  const finishActionAvailable = (await finishRehearsal.count()) === 1;
  check("Warehouse: checkpoint exposes an explicit finish action", finishActionAvailable);
  check("Warehouse: Presenter Mode cannot be disabled at the checkpoint",
    await page.getByLabel(/Presenter mode/i).isDisabled());

  const checkpointSpawnedWork = await dropPlateUntil(3, 0.45, 0.55);
  check("Warehouse: checkpoint accepts another live item", checkpointSpawnedWork);
  let checkpointExited = false;
  const checkpointExitStart = Date.now();
  while (Date.now() - checkpointExitStart < 5000) {
    if ((await page.getByText(/Live-work checkpoint: add another item or finish the rehearsal\./i).count()) === 0) {
      checkpointExited = true;
      break;
    }
    await sleep(100);
  }
  check("Warehouse: checkpoint-added work resumes execution", checkpointExited);
  check("Warehouse: checkpoint-added work returns to the checkpoint",
    await waitForLiveWorkCheckpoint());

  await page.getByRole("button", { name: "Reset" }).click();
  await page.waitForTimeout(300);
  check("Warehouse: checkpoint Reset returns to the idle start state",
    await submitEnabled(page) &&
    (await page.getByText(/One instruction enters the system\. Click Submit\./i).count()) > 0 &&
    await page.getByRole("button", { name: /Plate/i }).isDisabled() &&
    (await finishRehearsal.count()) === 0);

  // Start one clean presenter run after proving Reset so the final-report
  // assertions remain independent from the reset path.
  await page.getByRole("button", { name: "Submit" }).click();
  check("Warehouse: reset rehearsal reaches working state",
    await waitForWarehouseWorking());
  await page.getByRole("button", { name: /Plate/i }).click();
  check("Warehouse: reset rehearsal accepts live work",
    await dropPlateUntil(1, 0.3, 0.52));
  check("Warehouse: reset rehearsal reaches the checkpoint",
    await waitForLiveWorkCheckpoint());

  if ((await finishRehearsal.count()) === 1) await finishRehearsal.click();
  const whStart = Date.now();
  let finalReport = false;
  while (Date.now() - whStart < 15000) {
    if ((await page.getByText(/Final report to the human/i).count()) > 0) { finalReport = true; break; }
    await sleep(400);
  }
  check("Warehouse: produces a final report", finalReport && finishActionAvailable);
  check("Warehouse: Presenter cue explains the final report",
    (await page.getByText(/Read the report: completed work, added work, human help\./i).count()) > 0);
  check("Warehouse: the Director presents, but the Executive has not accepted",
    await handoffText("Director") === "Presented the house report" &&
    await handoffText("Executive") === "Review the result" &&
    await handoffText("Dispatcher") === "3 of 3 room reports submitted");
  const report = page.getByText(/^Director report:/i).or(page.locator("pre")).first();
  const beforeAccept = await report.textContent();
  await page.getByRole("button", { name: "Accept as Executive" }).click();
  check("Warehouse: Executive acceptance is explicit and leaves the report intact",
    await handoffText("Executive") === "Result accepted by you" &&
    await report.textContent() === beforeAccept);
  check("Warehouse: final report includes player-added work",
    (await page.getByText(/player-added item/i).count()) > 0);
  check("Warehouse: all 3 manager rooms report complete",
    (await page.getByText(/^Reported$/).count()) === 3,
    `${await page.getByText(/^Reported$/).count()} rooms`);

  // A finished presenter report is immutable, so the jam rehearsal starts from
  // the fresh-page setup documented in RUNBOOK.md instead of resetting it.
  await page.goto(`${BASE}/swarm`, { waitUntil: "networkidle" });
  await page.getByLabel(/Show Jam controls/i).check();
  await page.getByRole("button", { name: "Submit" }).click();
  await page.waitForTimeout(1000);
  const jamBtns = page.getByRole("button", { name: /Jam/ });
  let humanBanner = false;
  if ((await jamBtns.count()) > 0) {
    await jamBtns.first().click().catch(() => {});
    await page.waitForTimeout(700);
    humanBanner = (await page.getByText(/Needs human input/i).count()) > 0;
    check("Warehouse: Presenter cue explains the human exit point",
      (await page.getByText(/This is the human exit point\./i).count()) > 0);
    check("Warehouse: a jam calls for an Executive decision",
      await handoffText("Executive") === "Decision needed from you" &&
      await handoffText("Director") === "Escalated to the Executive" &&
      await handoffText("Dispatcher") === "Escalated a blocked room");
    const resolve = page.getByRole("button", { name: /Resolve/i });
    if ((await resolve.count()) > 0) {
      await resolve.click();
      check("Warehouse: the Executive’s decision returns the room to work",
        await handoffText("Executive") === "Goal authorized");
    }
  }
  check("Warehouse: Jam button surfaces a 'Needs human input' exit point", humanBanner);

  // ---------- Console / page errors ----------
  check("No uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
  check("No console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

  await browser.close();

  console.log("\n==== TEST RESULTS ====");
  for (const r of results) console.log(r);
  console.log(`\n${failures === 0 ? "ALL PASSED" : `${failures} FAILURE(S)`}`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error("Workbench crashed:", e);
  process.exit(2);
});

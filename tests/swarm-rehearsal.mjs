// End-to-end no-credentials rehearsal at the presentation sizes in S-005.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.env.E2E_BASE || "http://localhost:3000";
const evidence = process.env.SWARM_EVIDENCE_DIR;
const browser = await chromium.launch(
  process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
);
if (evidence) await mkdir(evidence, { recursive: true });

try {
  for (const [label, width, height] of [
    ["laptop", 1366, 768],
    ["projector", 1920, 1080],
    ["phone", 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const role = (name) => page.locator(`[data-handoff="${name}"]`);
    const report = page.locator("pre");
    const checkWidth = async () => assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true, `${label} has no horizontal overflow`,
    );

    await page.goto(new URL("/swarm", base).href, { waitUntil: "networkidle" });
    assert.match(await page.title(), /Swarm House/);
    await page.getByRole("heading", { name: "Who owns the work?" }).waitFor();
    await checkWidth();
    const roles = page.getByRole("region", { name: "Who owns the work?" });
    if (evidence && label !== "projector") {
      await roles.screenshot({ path: join(evidence, `swarm-${label}-roles.png`) });
    }
    if (label === "phone") {
      assert.deepEqual(errors, []);
      await page.close();
      console.log("PASS phone: idle four-role view renders without overflow or errors");
      continue;
    }

    await page.getByLabel(/Show Jam controls/i).check();
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByText("fallback decision", { exact: true }).waitFor();
    assert.equal(await page.getByText("Dispatcher fallback", { exact: true }).count(), 3);
    await page.getByRole("button", { name: "Jam" })
      .and(page.locator("button:enabled")).first().click();
    assert.equal(await role("Executive").innerText(), "Decision needed from you");
    assert.equal(await role("Director").innerText(), "Escalated to the Executive");
    assert.equal(await role("Dispatcher").innerText(), "Escalated a blocked room");
    assert.equal(await page.getByRole("button", { name: "Accept as Executive" }).count(), 0);
    await page.getByRole("button", { name: /Resolve/i }).click();

    const finish = page.getByRole("button", { name: "Finish rehearsal" });
    await finish.waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: /Plate/i }).click();
    const map = page.getByLabel("Top-down swarm facility", { exact: true });
    const box = await map.boundingBox();
    assert.ok(box);
    await map.click({ position: { x: box.width * .33, y: box.height * .50 } });
    await page.getByText("New work entered without resetting the run.").waitFor();
    await finish.click({ timeout: 60000 });
    await page.getByRole("button", { name: "Accept as Executive" }).waitFor();
    assert.equal(await role("Executive").innerText(), "Review the result");
    assert.equal(await role("Dispatcher").innerText(), "3 of 3 room reports submitted");
    const copy = await report.innerText();
    assert.match(copy, /player-added item/i);
    assert.match(copy, /human help was needed/i);
    await checkWidth();
    if (evidence && label === "laptop") {
      await report.locator("..").screenshot({ path: join(evidence, "swarm-laptop-report.png") });
    }
    await page.getByRole("button", { name: "Accept as Executive" }).click();
    assert.equal(await role("Executive").innerText(), "Result accepted by you");
    assert.equal(await report.innerText(), copy);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`PASS ${label}: fallback, jam, Executive resolution, live work, room reports, and explicit acceptance`);
  }
} finally {
  await browser.close();
}

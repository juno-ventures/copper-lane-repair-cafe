// Checks the Phase 2 job-to-tool matcher: the page form, the assistant's action and the
// shared bridge action all use js/job-matcher.js, so they must give the same answer.
// Run from the repository root: node --test "site/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Calendar } from "../js/calendar.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

Calendar.fixedToday = "2026-11-11";
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), "http://localhost:8080/");
globalThis.Option = StubOption;
document.provide('input[type="date"]', ["search-checkIn", "search-checkOut", "book-checkIn", "book-checkOut", "job-checkIn", "job-checkOut"].map((id) => document.getElementById(id)));
for (const prefix of ["search-", "book-", "manage-"]) document.provide(`.field-error[id^="${prefix}"]`, []);
const { JobMatcher } = await import("../js/job-matcher.js");
const { App } = await import("../js/app.js");
const { JobMatcherPanel } = await import("../js/job-matcher-panel.js");
const { registerActions } = await import("../site-actions.js");
const { registerActions: registerBridgeActions } = await import("../bridge/bridge-actions.js");

function definitions(register) {
  const list = [];
  register({ register: (d) => list.push(d) });
  return new Map(list.map((d) => [d.name, d]));
}
const page = definitions(registerActions);
const bridge = definitions(registerBridgeActions);
const search = (stay) => App.page.searchRooms(stay);

test("a job in plain words finds the right tool", () => {
  const cases = {
    "what do I need to lay patio tiles?": "harbor-view",
    "clean my driveway": "lantern",
    "clear the gutters": "garden",
    "sand the floorboards in the bedroom": "net-loft",
  };
  for (const [job, toolId] of Object.entries(cases)) {
    const result = JobMatcher.match({ job });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.matches[0].toolId, toolId, job);
    assert.equal(result.availabilityChecked, false);
  }
});

test("an unknown job matches nothing and says what the library lends", () => {
  const result = JobMatcher.match({ job: "tune a piano" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.matches, []);
  assert.match(result.note, /wet tile saw/);
});

test("an empty job, a too long job and half a date range are refused", () => {
  assert.equal(JobMatcher.match({ job: "   " }).field, "job");
  assert.equal(JobMatcher.match({ job: "x".repeat(301) }).field, "job");
  const half = JobMatcher.match({ job: "lay tiles", checkIn: "2026-11-20" }, search);
  assert.equal(half.ok, false);
});

test("with dates, each match says whether the tool is free, as the site's search does", () => {
  const stay = { checkIn: "2026-11-20", checkOut: "2026-11-22", guests: 2 };
  const result = JobMatcher.match(Object.assign({ job: "lay patio tiles" }, stay), search);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.availabilityChecked, true);
  const free = new Set(search(stay).freeRooms.map((r) => r.roomId));
  for (const match of result.matches) {
    assert.equal(match.free, free.has(match.toolId));
  }
  const bad = JobMatcher.match({ job: "lay patio tiles", checkIn: "2026-11-22", checkOut: "2026-11-20", guests: 2 }, search);
  assert.equal(bad.ok, false);
});

test("the assistant's action and the shared bridge action give the matcher's answer", async () => {
  for (const args of [{ job: "lay patio tiles" }, { job: "clean the patio", checkIn: "2026-11-20", checkOut: "2026-11-22", guests: 2 }]) {
    const expected = JobMatcher.match(args, search);
    assert.deepEqual(await page.get("match_job_to_tools").execute(args), expected);
    assert.deepEqual(await bridge.get("match_job_to_tools").execute(args), expected);
  }
  assert.equal(page.get("match_job_to_tools").effect, "read");
  assert.equal(bridge.get("match_job_to_tools").effect, "read");
});

test("the page form shows the matched tool without an AI key", () => {
  const doc = globalThis.document;
  doc.getElementById("job-text").value = "lay patio tiles";
  const result = JobMatcherPanel.show(doc);
  assert.equal(result.matches[0].toolId, "harbor-view");
  const items = doc.getElementById("job-results").children;
  assert.equal(items.length, 1);
  assert.equal(items[0].children[0].textContent, "Wet Tile Saw");
});

test("the front agent can call the matcher", async () => {
  const network = JSON.parse(await readFile(new URL("../copper_lane_repair_cafe.network.json", import.meta.url), "utf8"));
  const front = network.tools.find((t) => t.name === "copper_lane_assistant");
  assert.ok(front.tools.includes("website_match_job_to_tools"));
  assert.ok(network.tools.some((t) => t.name === "website_match_job_to_tools"));
});

test("each tool card describes its own tool, and the ladder does not repeat the tile saw text", async () => {
  const { GuesthouseData } = await import("../js/guesthouse-data.js");
  const byName = new Map(GuesthouseData.ROOMS.map((tool) => [tool.name, tool]));
  const ladder = byName.get("Extension Ladder");
  const saw = byName.get("Wet Tile Saw");
  assert.ok(ladder && saw);
  assert.notEqual(ladder.beds, saw.beds, "The Extension Ladder card repeats the Wet Tile Saw text.");
  assert.doesNotMatch(ladder.beds, /tile/i, "The Extension Ladder card talks about tiles.");
  assert.match(ladder.beds, /gutter|roof|high|height/i);
  const specs = GuesthouseData.ROOMS.map((tool) => tool.beds);
  assert.equal(new Set(specs).size, specs.length, "Two tool cards share the same spec line.");
});

test("the published assistant lists no localhost partner networks", async () => {
  const network = await readFile(new URL("../copper_lane_repair_cafe.network.json", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  for (const [name, text] of [["network", network], ["manifest", JSON.stringify(manifest)], ["index.html", html]]) {
    assert.doesNotMatch(text, /localhost|\[::1\]|127\.0\.0\.1|marrow_point|little_oven/, `${name} still names a local demo partner.`);
  }
  assert.deepEqual(manifest.allowed_peers, ["https://juno-ventures.github.io"]);
  assert.doesNotMatch(html, /example\.com\/">/, "A partner link on the page points at an example domain.");
});

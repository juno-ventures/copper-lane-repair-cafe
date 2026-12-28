
// Repair Cafe tests: diagnosis, the shared diagnose_repair action, and the live federation
// link to Copper Lane Tool Library.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { RepairDiagnosis } from "../js/repair-diagnosis.js";
import { siteBase } from "../js/bridge-client.js";

const site = (name) => readFile(new URL("../" + name, import.meta.url), "utf8");
const LIBRARY = "https://juno-ventures.github.io/copper-lane-agentic-web/";
const LIBRARY_NETWORK = LIBRARY + "copper_lane_tool_library";

test("a broken item is diagnosed to a bench and a library job", () => {
  const cases = [
    ["my patio tiles are cracked", "lay patio tiles"],
    ["the driveway is covered in moss", "clean the driveway with a pressure washer"],
    ["the gutters are blocked", "clean the gutters"],
    ["the floorboards are scratched", "sand the floorboards"],
  ];
  for (const [item, job] of cases) {
    const d = RepairDiagnosis.diagnose(item);
    assert.equal(d.ok, true, item);
    assert.equal(d.matched, true, item);
    assert.equal(d.libraryJob, job, item);
  }
});

test("repairs that need no library tool are diagnosed without a library job", () => {
  const d = RepairDiagnosis.diagnose({ item: "my toaster stopped working" });
  assert.equal(d.matched, true);
  assert.equal(d.libraryJob, null);
});

test("an unknown item is reported honestly, and empty or long input is refused", () => {
  const d = RepairDiagnosis.diagnose("something odd");
  assert.equal(d.matched, false);
  assert.equal(d.libraryJob, null);
  assert.equal(RepairDiagnosis.diagnose("  ").ok, false);
  assert.equal(RepairDiagnosis.diagnose("x".repeat(301)).ok, false);
});

test("the cafe shares diagnose_repair through its bridge as a read for any agentic site", async () => {
  const bridge = await site("bridge/bridge-actions.js");
  assert.match(bridge, /name: "diagnose_repair"/);
  const manifest = JSON.parse(await site("agent-manifest.json"));
  assert.ok(manifest.actions.agentTools.includes("diagnose_repair"));
  const page = await site("site-actions.js");
  assert.match(page, /name: "diagnose_repair"/);
});

test("the cafe publishes the Tool Library as a live https peer", async () => {
  const network = JSON.parse(await site("copper_lane_repair_cafe.network.json"));
  const manifest = JSON.parse(await site("agent-manifest.json"));
  const links = JSON.parse(await site("links.json"));
  const front = network.tools.find((t) => t.name === "copper_lane_assistant");
  assert.ok(front.tools.includes(LIBRARY_NETWORK));
  assert.equal(network.link_labels?.[LIBRARY_NETWORK], "Copper Lane Tool Library");
  assert.deepEqual(manifest.allowed_peers, ["https://juno-ventures.github.io"]);
  assert.equal(links.networks.copper_lane_repair_cafe.copper_lane_tool_library, LIBRARY_NETWORK);
  assert.equal(manifest.networks[0].name, "copper_lane_repair_cafe");
});

test("the cafe page is a repair cafe with the no-key federation flow and a live library link", async () => {
  const html = await site("index.html");
  assert.match(html, /<title>Copper Lane Repair Cafe/);
  assert.ok(html.includes('href="' + LIBRARY + '"'));
  assert.ok(html.includes('id="fed-form"'));
  assert.ok(html.includes("Try live cross-site federation"));
  assert.ok(html.includes('id="fed-trace"'));
  assert.doesNotMatch(html, /Tool Library ·|localhost|127\.0\.0\.1/);
  const panel = await site("js/federation-panel.js");
  assert.match(panel, /callSharedAction\(library, "match_job_to_tools"/);
  assert.equal(siteBase(LIBRARY + "agent-manifest.json"), LIBRARY);
});

test("no em dash in the cafe pages", async () => {
  for (const f of ["index.html", "policies.html", "js/federation-panel.js", "js/repair-diagnosis.js"]) {
    assert.ok(!(await site(f)).includes("\u2014"), f + " has an em dash");
  }
});

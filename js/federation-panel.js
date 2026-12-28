import { RepairDiagnosis } from "./repair-diagnosis.js";
// Live cross-site federation panel. Uses the Agentic Bridge Inspector client to call a
// peer agentic site's public manifest and action bridge directly, with no LLM key.
// Apache-2.0.
import { Trace, discoverSite, callSharedAction } from "./bridge-client.js";

const config = Object.assign({
  role: "cafe",
  peer: "https://juno-ventures.github.io/copper-lane-agentic-web/",
  peerPage: "https://juno-ventures.github.io/copper-lane-agentic-web/",
  diagnose: (item) => RepairDiagnosis.diagnose(item),
}, window.FEDERATION || {});
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderStep(step) {
  const li = el("li", { class: "fed-step " + (step.ok ? "ok" : "bad") });
  const head = el("div", { class: "fed-step-head" });
  head.append(el("span", { class: "fed-n" }, String(step.n)));
  head.append(el("strong", {}, step.label));
  head.append(el("span", { class: "fed-pill" }, step.kind === "http" ? "HTTP " + (step.status ?? "error") : "bridge"));
  head.append(el("span", { class: "fed-ms" }, step.ms + " ms"));
  li.append(head);
  li.append(el("div", { class: "fed-url" }, step.kind === "http" ? "GET " + step.url : step.bridge));
  if (step.kind === "http" && step.cors) li.append(el("div", { class: "fed-meta" }, "access-control-allow-origin: " + step.cors));
  if (step.error) li.append(el("p", { class: "fed-error" }, step.error));
  const details = el("details");
  details.open = step.kind === "bridge" && step.request?.type === "execute";
  details.append(el("summary", {}, step.kind === "http" ? "Response" : "Request and response"));
  if (step.request) {
    details.append(el("div", { class: "fed-meta" }, "Request"));
    const pre = el("pre");
    pre.textContent = JSON.stringify(step.request, null, 2);
    details.append(pre);
  }
  if (step.response !== undefined) {
    if (step.kind !== "http") details.append(el("div", { class: "fed-meta" }, "Response"));
    const pre = el("pre");
    pre.textContent = typeof step.response === "string" ? step.response : JSON.stringify(step.response, null, 2);
    details.append(pre);
  }
  li.append(details);
  $("fed-trace").append(li);
}

function addDays(iso, days) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function money(cents) {
  return typeof cents === "number" ? "$" + (cents / 100).toFixed(2) : null;
}

/** Show what the library answered, in plain words. */
function renderLibraryAnswer(match, state) {
  const box = $("fed-answer");
  box.replaceChildren();
  if (!match || match.ok === false) {
    box.append(el("p", {}, match?.reason || "The library did not return a match."));
    return;
  }
  const matches = match.matches || [];
  if (!matches.length) {
    box.append(el("p", {}, "Copper Lane Tool Library has no tool for this job. " + (match.note || "")));
    return;
  }
  for (const m of matches) {
    const card = el("div", { class: "fed-card" });
    card.append(el("h3", {}, m.tool || m.name || m.roomId));
    if (m.forJob) card.append(el("p", {}, "Job: " + m.forJob));
    if (m.tip) card.append(el("p", {}, m.tip));
    const bits = [];
    if (typeof m.free === "boolean") bits.push(m.free ? "Free for these dates" : "Not free for these dates");
    if (typeof m.price === "string") bits.push(m.price);
    if (bits.length) card.append(el("p", { class: "fed-avail" }, bits.join(" | ")));
    box.append(card);
  }
  if (state?.today) box.append(el("p", { class: "fed-meta" }, "Library date today: " + (state.today.day || state.today.date || state.today)));
  const link = el("a", { href: config.peerPage, target: "_blank", rel: "noopener" }, "Open Copper Lane Tool Library to book it");
  box.append(link);
}

async function runCafeFlow() {
  const item = $("fed-item").value.trim();
  const status = $("fed-status");
  $("fed-trace").replaceChildren();
  $("fed-answer").replaceChildren();
  $("fed-diagnosis").replaceChildren();
  if (!item) { status.textContent = "Describe the broken item or the job first."; return; }
  const button = $("fed-run");
  button.disabled = true;
  try {
    status.textContent = "Diagnosing at the repair cafe...";
    const diagnosis = config.diagnose(item);
    if (diagnosis.ok === false) { status.textContent = diagnosis.reason; button.disabled = false; return; }
    const d = $("fed-diagnosis");
    d.append(el("h3", {}, "Repair cafe diagnosis"));
    d.append(el("p", {}, diagnosis.summary));
    if (!diagnosis.libraryJob) {
      status.textContent = "The repair cafe could not match this item to a library job, so it did not call the library.";
      return;
    }
    const trace = new Trace(renderStep);
    status.textContent = "Calling Copper Lane Tool Library over HTTPS...";
    const library = await discoverSite(config.peer, trace);
    const state = await callSharedAction(library, "get_library_state", {}, trace);
    const today = state.value?.today?.date || state.value?.today;
    const args = { job: diagnosis.libraryJob };
    if (today) {
      // Demo window: 12 to 14 days ahead. The library's sample loans are dated from today,
      // and the Wet Tile Saw is always free in this window, so the live demo shows it available.
      args.checkIn = addDays(today, 12);
      args.checkOut = addDays(today, 14);
      args.guests = Number($("fed-users")?.value || 2);
    }
    const match = await callSharedAction(library, "match_job_to_tools", args, trace);
    renderLibraryAnswer(match.value, state.value);
    const calls = trace.steps.filter((s) => s.kind === "bridge" && s.request?.type === "execute").length;
    status.textContent = "Done. " + trace.steps.length + " live steps, including " + calls + " bridge calls to " + new URL(library.base).host + new URL(library.base).pathname + ".";
    window.__federationResult = { ok: true, diagnosis, match: match.value, steps: trace.steps };
  } catch (error) {
    status.textContent = "The cross-site call failed: " + error.message;
    window.__federationResult = { ok: false, error: error.message };
  } finally {
    button.disabled = false;
  }
}

async function runLibraryFlow() {
  const status = $("fed-status");
  $("fed-trace").replaceChildren();
  $("fed-answer").replaceChildren();
  const button = $("fed-run");
  button.disabled = true;
  try {
    const trace = new Trace(renderStep);
    status.textContent = "Calling Copper Lane Repair Cafe over HTTPS...";
    const cafe = await discoverSite(config.peer, trace);
    const item = $("fed-item").value.trim() || "my patio tiles are cracked";
    const diagnosis = await callSharedAction(cafe, "diagnose_repair", { item }, trace);
    const box = $("fed-answer");
    const v = diagnosis.value || {};
    box.append(el("h3", {}, "Copper Lane Repair Cafe says"));
    box.append(el("p", {}, v.summary || JSON.stringify(v)));
    if (v.libraryJob) {
      const local = config.matchLocal ? await config.matchLocal(v.libraryJob) : null;
      if (local?.matches?.length) {
        box.append(el("p", {}, "This library's own matcher, for the job \"" + v.libraryJob + "\": " + local.matches.map((m) => m.tool || m.name).join(", ") + "."));
      }
    }
    const link = el("a", { href: config.peerPage, target: "_blank", rel: "noopener" }, "Open Copper Lane Repair Cafe");
    box.append(link);
    status.textContent = "Done. " + trace.steps.length + " live steps with Copper Lane Repair Cafe.";
    window.__federationResult = { ok: true, diagnosis: v, steps: trace.steps, peers: cafe.peers };
  } catch (error) {
    status.textContent = "The cross-site call failed: " + error.message;
    window.__federationResult = { ok: false, error: error.message };
  } finally {
    button.disabled = false;
  }
}

const form = $("fed-form");
if (form) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (config.role === "library") runLibraryFlow();
    else runCafeFlow();
  });
  for (const chip of document.querySelectorAll("[data-fed-example]")) {
    chip.addEventListener("click", () => {
      $("fed-item").value = chip.dataset.fedExample;
      form.requestSubmit();
    });
  }
}

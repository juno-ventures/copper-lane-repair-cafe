// Agentic Bridge Inspector: a zero-dependency client for the Open Agentic Web.
//
// It reads a public agentic website the way another agentic site's runtime does:
// agent-manifest.json, the network file, links.json, then the site's action bridge in a
// hidden frame, over the nsdeploy-actions-v1 MessageChannel protocol. It can then call
// the read actions the bridge shares with this page. No LLM and no key are involved.
//
// Apache-2.0. Part of the Copper Lane Tool Library entry by Juno Ventures.

const PROTOCOL = "nsdeploy-actions-v1";

/** Turn a site URL, a manifest URL or a network URL into the site's base folder. */
export function siteBase(input) {
  const url = new URL(String(input).trim());
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Use an http or https URL.");
  url.hash = "";
  url.search = "";
  let path = url.pathname;
  if (/\/(agent-manifest\.json|index\.html)$/.test(path)) {
    path = path.replace(/[^/]*$/, "");
  } else if (!path.endsWith("/")) {
    // A network URL is the site folder plus the network name, with no file extension.
    const last = path.slice(path.lastIndexOf("/") + 1);
    path = last.includes(".") ? path.slice(0, path.lastIndexOf("/") + 1) : path + "/";
  }
  url.pathname = path;
  return url.href;
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** Collects every step of a federation call, so a page can show each live request and response. */
export class Trace {
  constructor(onStep) {
    this.steps = [];
    this.onStep = onStep;
  }
  add(step) {
    const entry = { n: this.steps.length + 1, at: new Date().toISOString(), ...step };
    this.steps.push(entry);
    this.onStep?.(entry);
    return entry;
  }
}

async function getFile(url, trace, label) {
  const started = now();
  const crossOrigin = typeof location !== "undefined" && new URL(url).origin !== location.origin;
  let response;
  try {
    response = await fetch(url, { credentials: "omit", cache: "no-store" });
  } catch (error) {
    trace?.add({ kind: "http", label, method: "GET", url, ok: false, ms: Math.round(now() - started), error: "The browser could not read this file (" + error.message + "). It may be missing, offline, or served without CORS." });
    throw new Error("Could not read " + url + ": " + error.message);
  }
  const text = await response.text();
  const cors = response.headers.get("access-control-allow-origin");
  const step = {
    kind: "http", label, method: "GET", url, status: response.status, ok: response.ok,
    ms: Math.round(now() - started),
    contentType: response.headers.get("content-type"),
    crossOrigin,
    cors: cors ?? (crossOrigin ? "not exposed to scripts (the read succeeded, so the browser accepted it)" : "same origin, header not needed"),
  };
  let json = null;
  try { json = JSON.parse(text); } catch { /* recorded below */ }
  step.response = json ?? text.slice(0, 400);
  trace?.add(step);
  if (!response.ok) throw new Error(url + " answered " + response.status + ".");
  if (json === null) throw new Error(url + " is not JSON.");
  return { json, step };
}

/** A connection to one site's action bridge, held in a hidden frame. */
export class BridgeConnection {
  constructor(url, trace, label) {
    this.url = url;
    this.trace = trace;
    this.label = label || "action bridge";
    this.pending = new Map();
    this.seq = 0;
  }

  connect(timeoutMs = 10000) {
    const origin = new URL(this.url).origin;
    return new Promise((resolve, reject) => {
      const started = now();
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.title = "Site action bridge";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.setAttribute("aria-hidden", "true");
      this.frame = frame;
      const cleanup = () => { clearTimeout(timer); window.removeEventListener("message", receive); };
      const receive = (event) => {
        if (event.source !== frame.contentWindow || event.origin !== origin || event.data?.protocol !== PROTOCOL || event.data?.type !== "ready") return;
        cleanup();
        const channel = new MessageChannel();
        this.port = channel.port1;
        this.port.onmessage = ({ data }) => {
          const p = this.pending.get(data?.id);
          if (!p) return;
          this.pending.delete(data.id);
          clearTimeout(p.timer);
          const ms = Math.round(now() - p.started);
          this.trace?.add({ kind: "bridge", label: this.label, protocol: PROTOCOL, request: p.request, ok: !!data.ok, ms, response: data.ok ? data.value : { error: data.error }, bridge: this.url, callerOrigin: location.origin });
          data.ok ? p.resolve({ value: data.value, ms }) : p.reject(new Error(data.error));
        };
        frame.contentWindow.postMessage({ protocol: PROTOCOL, type: "connect" }, origin, [channel.port2]);
        this.trace?.add({ kind: "bridge", label: this.label + ": handshake", protocol: PROTOCOL, request: { protocol: PROTOCOL, type: "connect", transport: "MessageChannel port" }, ok: true, ms: Math.round(now() - started), response: { type: "ready", bridgeOrigin: origin }, bridge: this.url, callerOrigin: location.origin });
        resolve();
      };
      const timer = setTimeout(() => {
        cleanup();
        this.close();
        const message = "The action bridge did not answer in 10 s. Check that the bridge page can be framed.";
        this.trace?.add({ kind: "bridge", label: this.label + ": handshake", ok: false, ms: Math.round(now() - started), error: message, bridge: this.url });
        reject(new Error(message));
      }, timeoutMs);
      window.addEventListener("message", receive);
      frame.src = this.url;
      document.body.append(frame);
    });
  }

  request(type, payload = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error("The action bridge timed out.")); }, 20000);
      const request = { ...payload, type };
      this.pending.set(id, { resolve, reject, timer, started: now(), request });
      this.port.postMessage({ ...request, id });
    });
  }

  close() {
    this.port?.close();
    this.port = null;
    this.frame?.remove();
    this.frame = null;
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error("Action bridge closed.")); }
    this.pending.clear();
  }
}

/** Peer networks a site publishes: partner URLs in agent tools and links.json bindings. */
export function peerLinks(site) {
  const peers = new Set();
  for (const n of site.networks || []) {
    for (const agent of n.config?.tools || []) {
      for (const tool of agent.tools || []) {
        if (typeof tool === "string" && /^https?:\/\//.test(tool)) peers.add(tool);
      }
    }
  }
  for (const bindings of Object.values(site.links?.networks || {})) {
    for (const url of Object.values(bindings || {})) {
      if (typeof url === "string" && /^https?:\/\//.test(url)) peers.add(url);
    }
  }
  return [...peers];
}

/**
 * Discover a public agentic website: its manifest, networks, links and the actions its
 * bridge shares with this page.
 */
export async function discoverSite(input, trace = new Trace()) {
  let base = siteBase(input);
  // A network URL (folder plus network name) has no extension. If that folder has no
  // manifest, the name is the network, and the site folder is its parent.
  const given = new URL(String(input).trim()).pathname;
  const last = given.replace(/\/$/, "").split("/").pop();
  if (!given.endsWith("/") && last && !last.includes(".")) {
    const probe = await fetch(new URL("agent-manifest.json", base).href, { credentials: "omit", cache: "no-store" }).catch(() => null);
    if (!probe || !probe.ok) base = new URL("../", base).href;
  }
  const site = { base, trace, checks: [] };
  const check = (name, ok, detail, level = "fail") => site.checks.push({ name, status: ok ? "pass" : level, detail });

  const manifestUrl = new URL("agent-manifest.json", base).href;
  const { json: manifest, step } = await getFile(manifestUrl, trace, "agent manifest");
  site.manifest = manifest;
  site.manifestUrl = manifestUrl;
  check("Manifest is a JSON object", !!manifest && typeof manifest === "object");
  const networks = Array.isArray(manifest.networks) ? manifest.networks : [];
  check("Manifest lists at least one network", networks.length > 0);
  for (const n of networks) {
    check("Network " + n.name + " names its front agent and network file", !!(n.name && n.front_man && n.hocon));
  }
  check("Manifest declares a peer policy", !!(manifest.allowed_peers || manifest.peer_policy), "The spec asks for a peer policy.", "warn");
  if (step.crossOrigin) check("Manifest readable cross-origin (CORS)", true);

  site.networks = [];
  for (const n of networks) {
    if (!n.hocon) continue;
    const url = new URL(n.hocon, base).href;
    try {
      const { json } = await getFile(url, trace, "network " + n.name);
      const agents = Array.isArray(json.tools) ? json.tools.map((t) => t.name) : [];
      site.networks.push({ name: n.name, front_man: n.front_man, url, agents, description: n.description, sample_queries: n.sample_queries, config: json });
      check("Network file for " + n.name + " loads and lists agents", agents.length > 0, agents.join(", "));
      check("Front agent " + n.front_man + " is in the network", agents.includes(n.front_man));
    } catch (error) {
      site.networks.push({ name: n.name, url, error: error.message });
      check("Network file for " + n.name + " loads", false, error.message);
    }
  }

  try {
    const { json } = await getFile(new URL("links.json", base).href, trace, "links.json");
    site.links = json;
    check("links.json is public JSON", !!json && typeof json === "object");
  } catch (error) {
    site.links = null;
    check("links.json is published", false, error.message, "warn");
  }

  site.sharedActions = [];
  if (manifest.actions?.bridge) {
    const bridgeUrl = new URL(manifest.actions.bridge, base).href;
    site.bridgeUrl = bridgeUrl;
    const conn = new BridgeConnection(bridgeUrl, trace, "bridge catalog");
    try {
      await conn.connect();
      const { value } = await conn.request("catalog");
      site.sharedActions = Array.isArray(value) ? value : [];
      check("Action bridge answers the catalog request", Array.isArray(value), site.sharedActions.length + " action(s) shared with " + location.origin);
      for (const a of site.sharedActions) {
        check("Shared action " + a.name + " is a read", a.effect === "read", "effect: " + a.effect, "warn");
      }
    } catch (error) {
      check("Action bridge answers the catalog request", false, error.message);
    } finally {
      conn.close();
    }
  } else {
    check("Manifest declares an action bridge", false, "No actions.bridge in the manifest.", "warn");
  }
  site.peers = peerLinks(site);
  return site;
}

/**
 * Call one shared action on a site's bridge. Only reads are called: the bridge itself
 * refuses writes outside the owning site's own window, and this client never tries.
 */
export async function callSharedAction(site, name, args = {}, trace = site.trace) {
  const definition = (site.sharedActions || []).find((a) => a.name === name);
  if (!definition) throw new Error(site.base + " does not share an action named " + name + " with this page.");
  if (definition.effect !== "read") throw new Error(name + " is a " + definition.effect + " action. Only read actions are called here.");
  if (!site.bridgeUrl) throw new Error("This site has no action bridge.");
  const conn = new BridgeConnection(site.bridgeUrl, trace, "bridge call " + name);
  try {
    await conn.connect();
    const requestId = "inspector-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    const { value, ms } = await conn.request("execute", { name, args, requestId, slyData: {} });
    return { value, ms };
  } finally {
    conn.close();
  }
}

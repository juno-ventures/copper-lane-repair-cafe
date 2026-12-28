# Copper Lane Repair Cafe: an open agentic website

Partner site of [Copper Lane Tool Library](https://juno-ventures.github.io/copper-lane-agentic-web/),
part of the entry by **Juno Ventures** for the
[Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

**Live site:** https://juno-ventures.github.io/copper-lane-repair-cafe/

Copper Lane Repair Cafe is a volunteer repair cafe. A visitor describes a broken household item or a
DIY repair. The page diagnoses it, then calls Copper Lane Tool Library's live public action bridge over
HTTPS, in the browser, to ask which tool suits the job and whether it is free. The live trace shows
every request and response. This works without an AI key.

The cafe also publishes its own agent network, and shares a `diagnose_repair` read action through its
action bridge, so the tool library and other agentic sites can ask it what a broken item needs.
Its assistant can ask the tool library's assistant when a visitor adds an LLM key.

The site is plain HTML, CSS and JavaScript, with no build step and no server. Apache-2.0.

## Run and check

```shell
node --test "site/tests/*.test.mjs"
```

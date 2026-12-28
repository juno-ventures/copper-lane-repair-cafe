// Job-to-tool matcher for Copper Lane Tool Library.
//
// Visitors often know the job ("lay patio tiles") but not the tool. This module maps a
// plain-language job to the library's tools, deterministically and without a model, so the
// page works for visitors who never enter an LLM key. The assistant calls the same function
// through the website_match_job_to_tools action, and other agent sites can call it through
// the action bridge, so all three give the same answer.
//
// When the visitor also gives dates and users, the matcher checks the library's own
// availability search, so a recommendation says whether the tool is free.
import { GuesthouseData } from "./guesthouse-data.js";

export class JobMatcher {
  /**
   * Jobs the library knows, each with the words visitors use for it and the tools that do it.
   * toolIds are ids from GuesthouseData.ROOMS, best fit first.
   */
  static JOBS = [
    {
      id: "lay-tiles",
      job: "Cutting or laying tiles",
      keywords: ["tile", "tiles", "tiling", "patio tile", "porcelain", "ceramic", "mosaic", "splashback"],
      toolIds: ["harbor-view"],
      tip: "Measure the tiles first: the wet tile saw cuts tiles up to 600 mm. It weighs 22 kg, so bring a helper.",
    },
    {
      id: "clean-outdoors",
      job: "Cleaning a patio, driveway, deck or outside wall",
      keywords: ["pressure wash", "pressure washer", "jet wash", "patio clean", "clean the patio", "driveway", "deck", "moss", "algae", "wash the", "power wash"],
      toolIds: ["lantern"],
      tip: "You need an outdoor tap and a power socket within 10 m. The patio cleaner nozzle is included.",
    },
    {
      id: "work-at-height",
      job: "Reaching gutters, roofs, high walls or ceilings",
      keywords: ["gutter", "gutters", "roof", "ladder", "high wall", "ceiling", "height", "fascia", "paint the outside", "tree", "hedge", "light bulb"],
      toolIds: ["garden"],
      tip: "The stabiliser bar, tool tray and stand-off come with the ladder. Have someone hold it at the bottom.",
    },
    {
      id: "sand-floor",
      job: "Sanding or refinishing a wooden floor",
      keywords: ["sand", "sanding", "sander", "floorboard", "floorboards", "wooden floor", "wood floor", "refinish", "parquet", "varnish", "floor"],
      toolIds: ["net-loft"],
      tip: "The sander weighs 45 kg; we help you load it at the counter. Ear defenders and spare belts are included.",
    },
  ];

  /**
   * Longest job description accepted, in characters.
   */
  static MAX_LENGTH = 300;

  /**
   * Find the tools for a job.
   *
   * :param request: {job, checkIn?, checkOut?, guests?}. Dates and users are optional, but
   *   dates and users must all be given together to check availability.
   * :param search: Optional function (stay) => search result, the site's own availability
   *   search. Without it, availability is not checked.
   * :return: {ok: true, job, matches, otherJobs, availabilityChecked} or a refusal
   *   {ok: false, reason, field, errors}.
   */
  static match(request, search) {
    const job = typeof request.job === "string" ? request.job.trim() : "";
    if (job === "") {
      return JobMatcher.refusal("job", "Describe the job, for example \"lay patio tiles\".");
    }
    if (job.length > JobMatcher.MAX_LENGTH) {
      return JobMatcher.refusal("job", `Keep the job under ${JobMatcher.MAX_LENGTH} characters.`);
    }
    const wantsDates = request.checkIn !== undefined || request.checkOut !== undefined || request.guests !== undefined;
    let free = null;
    let availability = null;
    if (wantsDates) {
      if (request.checkIn === undefined || request.checkOut === undefined || request.guests === undefined) {
        return JobMatcher.refusal("checkIn", "To check availability, give the pick-up date, the return date and the number of users.");
      }
      if (!search) {
        return JobMatcher.refusal("checkIn", "Availability cannot be checked here.");
      }
      availability = search({ checkIn: request.checkIn, checkOut: request.checkOut, guests: request.guests });
      if (availability.ok === false) {
        return availability;
      }
      free = new Map();
      for (const room of availability.freeRooms) {
        free.set(room.roomId, room);
      }
    }

    const text = " " + job.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
    const scored = [];
    for (const entry of JobMatcher.JOBS) {
      let score = 0;
      const words = [];
      for (const keyword of entry.keywords) {
        const needle = " " + keyword.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        // Match the start of a word, so "tile" also finds "tiles" and "tiling" does not find "textile".
        if (text.includes(needle)) {
          score += keyword.includes(" ") ? 2 : 1;
          words.push(keyword);
        }
      }
      if (score > 0) {
        scored.push({ entry, score, words });
      }
    }
    scored.sort((a, b) => b.score - a.score);

    const matches = [];
    const seen = new Set();
    for (const hit of scored) {
      for (const toolId of hit.entry.toolIds) {
        if (seen.has(toolId)) {
          continue;
        }
        seen.add(toolId);
        const tool = GuesthouseData.findById(GuesthouseData.ROOMS, toolId);
        const match = {
          toolId,
          tool: tool ? tool.name : toolId,
          forJob: hit.entry.job,
          matchedWords: hit.words,
          tip: hit.entry.tip,
        };
        if (tool) {
          match.dailyRateCents = tool.nightlyRate;
          match.maxUsers = tool.maxGuests;
        }
        if (free) {
          match.free = free.has(toolId);
          if (free.has(toolId)) {
            match.price = free.get(toolId).price;
          }
        }
        matches.push(match);
      }
    }
    const otherJobs = [];
    for (const entry of JobMatcher.JOBS) {
      if (!scored.some((hit) => hit.entry.id === entry.id)) {
        otherJobs.push(entry.job);
      }
    }
    const result = {
      ok: true,
      job,
      matches,
      availabilityChecked: free !== null,
      otherJobs,
    };
    if (availability) {
      result.checkIn = availability.checkIn;
      result.checkOut = availability.checkOut;
      result.guests = availability.guests;
    }
    if (matches.length === 0) {
      result.note = "No tool in the library matches that job. The library lends a wet tile saw, a pressure washer, an extension ladder and a floor sander.";
    }
    return result;
  }

  /**
   * A refusal in the site's shape.
   *
   * :param field: The field at fault.
   * :param message: What is wrong.
   * :return: The refusal.
   */
  static refusal(field, message) {
    const errors = {};
    errors[field] = message;
    return { ok: false, reason: message, field, errors };
  }
}

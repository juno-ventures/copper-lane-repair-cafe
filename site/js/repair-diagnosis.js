// Repair diagnosis for Copper Lane Repair Cafe.
//
// A visitor describes a broken household item or a DIY repair. The cafe works out what is
// wrong, what the volunteers can do at a repair bench, and which job to ask Copper Lane
// Tool Library about. The library job text is what the cafe sends to the library's shared
// match_job_to_tools bridge action. Deterministic, so it works without an AI key.
// Apache-2.0.

export class RepairDiagnosis {
  static MAX_LENGTH = 300;

  static CASES = [
    {
      id: "cracked-tiles",
      problem: "Cracked or broken tiles",
      keywords: ["tile", "tiles", "patio tile", "porcelain", "ceramic"],
      bench: "Tile repair bench",
      advice: "Bring a spare tile if you have one, and a photo of the cracked area. Volunteers can help you lift the broken tile and cut a replacement.",
      libraryJob: "lay patio tiles",
    },
    {
      id: "dirty-outdoors",
      problem: "Dirty patio, driveway or outdoor furniture",
      keywords: ["pressure wash", "driveway", "moss", "grime", "dirty patio", "deck", "outdoor furniture", "algae"],
      bench: "Outdoor cleaning bench",
      advice: "Tell us the surface and whether there is an outdoor tap nearby. Volunteers can show you how to clean it without damaging the joints.",
      libraryJob: "clean the driveway with a pressure washer",
    },
    {
      id: "gutters",
      problem: "Blocked gutters or a job up high",
      keywords: ["gutter", "gutters", "roof", "ladder", "high wall", "downpipe"],
      bench: "Work-at-height bench",
      advice: "Never climb on a chair. Volunteers check your ladder technique and talk through working safely at height.",
      libraryJob: "clean the gutters",
    },
    {
      id: "worn-floor",
      problem: "Scratched or worn wooden floor",
      keywords: ["floor", "floorboard", "floorboards", "scratch", "scratched", "wooden floor", "sand", "parquet"],
      bench: "Furniture and floor bench",
      advice: "Bring a photo of the floor. Volunteers can tell you whether sanding is worth it, or whether a repair and a new finish is enough.",
      libraryJob: "sand the floorboards",
    },
    {
      id: "small-electrics",
      problem: "Small electrical item that stopped working",
      keywords: ["lamp", "toaster", "kettle", "radio", "cable", "plug", "electrical"],
      bench: "Electrical safety bench",
      advice: "Unplug it and bring it as it is. Our electrical volunteers test it before anyone opens it.",
      libraryJob: null,
    },
    {
      id: "torn-textile",
      problem: "Torn clothes, bags or fabric",
      keywords: ["torn", "zip", "zipper", "seam", "jeans", "jacket", "fabric", "clothes"],
      bench: "Sewing bench",
      advice: "Bring the item and any loose parts, such as a zip pull or a button.",
      libraryJob: null,
    },
  ];

  /**
   * Diagnose an item in the visitor's words.
   *
   * :param input: A string, or an object with an "item" string.
   * :return: The diagnosis, with the library job to ask about when there is one.
   */
  static diagnose(input) {
    const item = typeof input === "string" ? input : String(input?.item ?? "");
    const trimmed = item.trim();
    if (!trimmed) return { ok: false, reason: "Describe the broken item or the repair." };
    if (trimmed.length > RepairDiagnosis.MAX_LENGTH) {
      return { ok: false, reason: "Keep the description under " + RepairDiagnosis.MAX_LENGTH + " characters." };
    }
    const text = " " + trimmed.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
    let best = null;
    for (const c of RepairDiagnosis.CASES) {
      let score = 0;
      const words = [];
      for (const keyword of c.keywords) {
        const needle = " " + keyword.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (text.includes(needle)) {
          score += keyword.includes(" ") ? 2 : 1;
          words.push(keyword);
        }
      }
      if (score > 0 && (!best || score > best.score)) best = { c, score, words };
    }
    if (!best) {
      return {
        ok: true,
        item: trimmed,
        matched: false,
        summary: "The repair cafe could not match this item to one of its benches. Bring it along on a Saturday and a volunteer will look at it.",
        benches: RepairDiagnosis.CASES.map((c) => c.bench),
        libraryJob: null,
      };
    }
    const c = best.c;
    const library = c.libraryJob
      ? " If you want to do the repair yourself, Copper Lane Tool Library lends the tool for this job."
      : " This repair does not need a library tool.";
    return {
      ok: true,
      item: trimmed,
      matched: true,
      caseId: c.id,
      problem: c.problem,
      bench: c.bench,
      matchedWords: best.words,
      advice: c.advice,
      libraryJob: c.libraryJob,
      summary: c.problem + ". Try the " + c.bench + ". " + c.advice + library,
    };
  }
}

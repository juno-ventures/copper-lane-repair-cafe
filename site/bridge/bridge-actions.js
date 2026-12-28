// The read actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no booking
// page. So it reads the guesthouse data and a fresh reservation book, and fetches the
// page's HTML for its facts. Each action has the name the page's own action has
// (site-actions.js), so the network's instructions fit both.
import { BookingPage } from "../js/booking-page.js";
import { GuesthouseData } from "../js/guesthouse-data.js";
import { HousePolicies } from "../js/house-policies.js";
import { ReservationBook } from "../js/reservation-book.js";
import { JobMatcher } from "../js/job-matcher.js";
import { RepairDiagnosis } from "../js/repair-diagnosis.js";
// Parsing a page needs the runtime's Trusted Types policy where the site turns them on.
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Shares four reads with the partner sites that call this site's network: the rooms with
 * today's date and the page's facts, the house policies, the free rooms for a stay, and
 * the price of a stay.
 *
 * A partner's agent calls them from the partner's page, and each call runs here, in a
 * hidden frame on this site's origin. The reservation book starts from the site's fixed
 * bookings, like a fresh booking page. A real site would read its own server here.
 */
class BridgeActions {
  /**
   * The sites allowed to call these actions. These reads show only public facts,
   * so "*" shares them with any agentic site, such as a repair cafe.
   */
  static CALLERS = [
    "*",
  ];

  /**
   * The site's page, next to this folder.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared reads with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.readPoliciesAction());
    actions.register(BridgeActions.searchRoomsAction());
    actions.register(BridgeActions.matchJobAction());
    actions.register(BridgeActions.diagnoseRepairAction());
    actions.register(BridgeActions.quoteStayAction());
  }

  /**
   * List the ids of the rooms or the extras.
   *
   * :param list: GuesthouseData.ROOMS or GuesthouseData.EXTRAS.
   * :return: The ids.
   */
  static ids(list) {
    const ids = [];
    for (const item of list) {
      ids.push(item.id);
    }
    return ids;
  }

  /**
   * Describe a date argument.
   *
   * :param description: What the date is.
   * :return: The schema.
   */
  static dateField(description) {
    return {
      type: "string",
      format: "date",
      description: description,
    };
  }

  /**
   * Describe the guest count, as the page's actions do.
   *
   * :return: The schema.
   */
  static guestsField() {
    return {
      type: "integer",
      minimum: 0,
      maximum: 20,
      description: "Number of users the visitor gave, counted as the library policies say.",
    };
  }

  /**
   * Describe a stay in one room: room, dates, guests and extras, as the page's actions do.
   *
   * :return: The schema's properties.
   */
  static stayProperties() {
    return {
      roomId: {
        type: "string",
        enum: BridgeActions.ids(GuesthouseData.ROOMS),
        description: "Tool id from website_get_library_state.",
      },
      checkIn: BridgeActions.dateField("Pick-up date the visitor wants, YYYY-MM-DD."),
      checkOut: BridgeActions.dateField("Return date the visitor wants, YYYY-MM-DD."),
      guests: BridgeActions.guestsField(),
      extras: {
        type: "array",
        maxItems: 10,
        items: {
          type: "string",
          enum: BridgeActions.ids(GuesthouseData.EXTRAS),
        },
        description: "Extra ids from website_get_library_state, each once. Leave out for none.",
      },
    };
  }

  /**
   * Describe the shared read of the rooms, the terms and the page's facts.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_library_state",
      description: "Read the tools (beds, user limit, rates, amenities, access, safety briefing), extras, fees, loan limits, arrival times, cancellation fees, today's date and the home page's facts (contact, payment, changing a loan, tours, getting here, demo note). It does not show which tools are free. Work out dates from today's date here.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the state that needs no page, and the facts from the page's HTML.
   *
   * :return: A promise of today, the rooms, the extras, the terms and the page's facts.
   */
  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    return Object.assign(BookingPage.siteState(), {
      pageFacts: BookingPage.factsIn(page),
    });
  }

  /**
   * Describe the shared read of the house policies page.
   *
   * :return: The action definition.
   */
  static readPoliciesAction() {
    return {
      name: "get_library_policies",
      description: "Read the library policies page: pick-up and return, length of loan, cancellation and changes, fees and payment, safety briefing, quiet hours, children and who counts as a user, and accessibility. Returns each section's text, table rows and links. When children come, call it with your first read: it says who counts as a user.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readPolicies,
    };
  }

  /**
   * Read the policies page, which HousePolicies finds next to its own module.
   *
   * :return: A promise of the page's sections.
   */
  static readPolicies() {
    return HousePolicies.read();
  }

  /**
   * Describe the shared availability search. Its input is the same as the page's
   * search_rooms (a test checks it).
   *
   * :return: The action definition.
   */
  static searchRoomsAction() {
    return {
      name: "search_tools",
      description: "Find the tools that are free for a loan and fit the users, each with its price for the days, inspection and cleaning fee and upkeep levy, without extras. Changes nothing. Returns ok false with the site's reason when the dates or users break a loan rule.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "checkOut", "guests"],
        properties: {
          checkIn: BridgeActions.dateField("Pick-up date the visitor wants, YYYY-MM-DD."),
          checkOut: BridgeActions.dateField("Return date the visitor wants, YYYY-MM-DD."),
          guests: BridgeActions.guestsField(),
        },
      },
      execute: BridgeActions.searchRooms,
    };
  }

  /**
   * Search through a fresh reservation book, with the page's own code.
   *
   * :param args: The validated arguments with checkIn, checkOut and guests.
   * :return: The free rooms with prices, or ok false with a reason.
   */
  static searchRooms(args) {
    return BridgeActions.pageWithoutDocument().searchRooms(args);
  }

  /**
   * Describe the shared job-to-tool matcher, so a partner site's agent (for example a
   * repair cafe asked "what do I need to lay patio tiles?") can find the tool here.
   *
   * :return: The action definition.
   */
  static matchJobAction() {
    return {
      name: "match_job_to_tools",
      description: "Find which Copper Lane Tool Library tools suit a job described in plain words, such as 'lay patio tiles'. Give checkIn, checkOut and guests together to also see whether each tool is free and its price. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["job"],
        properties: {
          job: { type: "string", minLength: 1, maxLength: 300, description: "The job in the visitor's words." },
          checkIn: BridgeActions.dateField("Optional pick-up date, YYYY-MM-DD. Give with checkOut and guests."),
          checkOut: BridgeActions.dateField("Optional return date, YYYY-MM-DD. Give with checkIn and guests."),
          guests: BridgeActions.guestsField(),
        },
      },
      execute: (args) => JobMatcher.match(args, (stay) => BridgeActions.pageWithoutDocument().searchRooms(stay)),
    };
  }

  /**
   * Describe the shared repair diagnosis, so a partner site such as the tool library can
   * ask the cafe what a broken item needs.
   *
   * :return: The action definition.
   */
  static diagnoseRepairAction() {
    return {
      name: "diagnose_repair",
      description: "Diagnose a broken household item or DIY repair described in plain words, such as 'my patio tiles are cracked'. Returns the likely problem, the repair bench that can help, advice, and the job to ask Copper Lane Tool Library about when the repair needs a borrowed tool. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["item"],
        properties: {
          item: { type: "string", minLength: 1, maxLength: 300, description: "The broken item or repair in the visitor's words." },
        },
      },
      execute: (args) => RepairDiagnosis.diagnose(args),
    };
  }

  /**
   * Describe the shared price quote for one room. Its input is the same as the page's
   * quote_stay (a test checks it).
   *
   * :return: The action definition.
   */
  static quoteStayAction() {
    return {
      name: "quote_loan",
      description: "Price a loan in one tool with extras, line by line, after checking the loan rules and that the tool is free. Changes nothing. Returns ok false with the site's reason otherwise.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests"],
        properties: BridgeActions.stayProperties(),
      },
      execute: BridgeActions.quoteStay,
    };
  }

  /**
   * Price a stay through a fresh reservation book, with the page's own code.
   *
   * :param args: The validated stay.
   * :return: The priced stay, or ok false with a reason.
   */
  static quoteStay(args) {
    return BridgeActions.pageWithoutDocument().quoteStay(args);
  }

  /**
   * Make a booking page object with a fresh reservation book but no document.
   * searchRooms and quoteStay use only the book, so they work on it.
   *
   * :return: The page object.
   */
  static pageWithoutDocument() {
    const page = Object.create(BookingPage.prototype);
    page.book = new ReservationBook();
    return page;
  }

  /**
   * Fetch one of the site's pages and parse it, so its facts can be read as on the page.
   *
   * :param url: The page's address.
   * :return: A promise of the parsed document, with links resolved against the page.
   * :raises Error: When there is no DOMParser, or the page cannot be read.
   */
  static async readPage(url) {
    // Check first: Node has fetch but no DOMParser, so a test never sends a real request.
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    // A parsed page resolves links against this frame's address. A base element makes
    // them resolve against the page's own address, as they do on the page.
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;

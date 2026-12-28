// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps an operation of the running booking page (App.page) or the house
// policies reader. The business rules stay in js/reservation-book.js and js/stay-rules.js.
// Operations return {ok: false, reason, field, errors} when they refuse input, before
// changing anything. A throw is reported as "unknown".
// js/app.js is imported by the same URL that index.html uses, so there is one page state.
import { App } from "./js/app.js";
import { GuesthouseData } from "./js/guesthouse-data.js";
import { HousePolicies } from "./js/house-policies.js";
import { JobMatcher } from "./js/job-matcher.js";
import { RepairDiagnosis } from "./js/repair-diagnosis.js";

/**
 * Describes the guesthouse's operations as actions the agents can call.
 *
 * Each action wraps a function the page already uses, so the assistant and the manual
 * UI share one set of rules. The runtime validates arguments against inputSchema before
 * execute runs, and asks the visitor to confirm "irreversible" actions first.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.readPoliciesAction());
    actions.register(SiteActions.searchRoomsAction());
    actions.register(SiteActions.matchJobAction());
    actions.register(SiteActions.diagnoseRepairAction());
    actions.register(SiteActions.quoteStayAction());
    actions.register(SiteActions.fillBookingFormAction());
    actions.register(SiteActions.lookUpBookingAction());
    actions.register(SiteActions.placeBookingAction());
    actions.register(SiteActions.cancelBookingAction());
  }

  /**
   * List the ids of one of the site's catalogs, for an enum.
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
   * Describe the guest count. The bound is looser than the site's, so the site's own
   * message explains a count that no room fits.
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
   * Describe a room id, limited to the real rooms.
   *
   * :return: The schema.
   */
  static roomField() {
    return {
      type: "string",
      enum: SiteActions.ids(GuesthouseData.ROOMS),
      description: "Tool id from website_get_library_state.",
    };
  }

  /**
   * Describe a list of extra ids, limited to the real extras. The site refuses one listed twice.
   *
   * :return: The schema.
   */
  static extrasField() {
    return {
      type: "array",
      maxItems: 10,
      items: {
        type: "string",
        enum: SiteActions.ids(GuesthouseData.EXTRAS),
      },
      description: "Extra ids from website_get_library_state, each once. Leave out for none.",
    };
  }

  /**
   * Describe a stay in one room: room, dates, guests and extras.
   *
   * :return: The schema's properties.
   */
  static stayProperties() {
    return {
      roomId: SiteActions.roomField(),
      checkIn: SiteActions.dateField("Pick-up date the visitor wants, YYYY-MM-DD."),
      checkOut: SiteActions.dateField("Return date the visitor wants, YYYY-MM-DD."),
      guests: SiteActions.guestsField(),
      extras: SiteActions.extrasField(),
    };
  }

  /**
   * Describe the read action that returns the site's data and the page's state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_library_state",
      description: "Read the tools (beds, user limit, rates, amenities, access, safety briefing), extras, fees, loan limits, arrival times, cancellation fees, today's date, the home page's facts (contact, payment, changing a loan, tours, getting here, demo note) and the page's state: the loan in the loan form with its total, the last search on the page, the latest loan made in this tab and the loan Manage my loan shows. It does not show other users' loans or which tools are free. Work out dates from today's date here. Call it again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.readState();
  }

  /**
   * Describe the read action that returns the house policies page.
   *
   * :return: The action definition.
   */
  static readPoliciesAction() {
    return {
      name: "get_library_policies",
      description: "Read the library policies page: pick-up and return, length of loan, cancellation and changes, fees and payment, safety briefing, quiet hours, children and who counts as a user, and accessibility. Returns each section's text, table rows and links. When children come, call it with your first read: it says who counts as a user.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readPolicies,
    };
  }

  /**
   * Read the policies page, which the visitor can also open from the menu.
   *
   * :return: The page's sections.
   * :raises Error: When the page cannot be loaded; the runtime then reports "unknown".
   */
  static readPolicies() {
    return HousePolicies.read();
  }

  /**
   * Describe the availability search, which reads and changes nothing.
   *
   * :return: The action definition.
   */
  static searchRoomsAction() {
    return {
      name: "search_tools",
      description: "Find the tools that are free for a loan and fit the users, each with its price for the days, inspection and cleaning fee and upkeep levy, without extras. Changes nothing on the page. Returns ok false with the site's reason when the dates or users break a loan rule.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "checkOut", "guests"],
        properties: {
          checkIn: SiteActions.dateField("Pick-up date the visitor wants, YYYY-MM-DD."),
          checkOut: SiteActions.dateField("Return date the visitor wants, YYYY-MM-DD."),
          guests: SiteActions.guestsField(),
        },
      },
      execute: SiteActions.searchRooms,
    };
  }

  /**
   * Search through the site's own availability check.
   *
   * :param args: The validated arguments with checkIn, checkOut and guests.
   * :return: The free rooms with prices, or ok false with a reason.
   */
  static searchRooms(args) {
    return App.page.searchRooms(args);
  }

  /**
   * Describe the job-to-tool matcher, a read that changes nothing.
   *
   * :return: The action definition.
   */
  static matchJobAction() {
    return {
      name: "match_job_to_tools",
      description: "Find which library tools suit a job the visitor describes in their own words, such as 'lay patio tiles' or 'clean the gutters'. Give checkIn, checkOut and guests together to also see whether each tool is free and its price. Changes nothing. Returns ok false with a reason when the job is empty or the dates break a loan rule.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["job"],
        properties: {
          job: { type: "string", minLength: 1, maxLength: 300, description: "The job in the visitor's words." },
          checkIn: SiteActions.dateField("Optional pick-up date, YYYY-MM-DD. Give with checkOut and guests."),
          checkOut: SiteActions.dateField("Optional return date, YYYY-MM-DD. Give with checkIn and guests."),
          guests: SiteActions.guestsField(),
        },
      },
      execute: SiteActions.matchJob,
    };
  }

  /**
   * Match a job with the page's own matcher and availability search.
   *
   * :param args: The validated arguments.
   * :return: The matches, or a refusal.
   */
  static matchJob(args) {
    return JobMatcher.match(args, (stay) => App.page.searchRooms(stay));
  }

  /**
   * Describe the repair diagnosis, which reads and changes nothing.
   *
   * :return: The action definition.
   */
  static diagnoseRepairAction() {
    return {
      name: "diagnose_repair",
      description: "Diagnose a broken household item or DIY repair described in plain words, such as 'my patio tiles are cracked'. Returns the likely problem, the repair bench that can help, advice, and the job to ask Copper Lane Tool Library about when the repair needs a borrowed tool. Changes nothing.",
      effect: "read",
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
   * Describe the price quote for one room, which reads and changes nothing.
   *
   * :return: The action definition.
   */
  static quoteStayAction() {
    return {
      name: "quote_loan",
      description: "Price a loan in one tool with extras, line by line, after checking the loan rules and that the tool is free. Changes nothing on the page. Returns ok false with the site's reason otherwise.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests"],
        properties: SiteActions.stayProperties(),
      },
      execute: SiteActions.quoteStay,
    };
  }

  /**
   * Price a stay through the site's own quote.
   *
   * :param args: The validated stay.
   * :return: The priced stay, or ok false with a reason.
   */
  static quoteStay(args) {
    return App.page.quoteStay(args);
  }

  /**
   * Describe a reversible write the agent may run without a confirmation dialog.
   *
   * :return: The action definition.
   */
  static fillBookingFormAction() {
    return {
      name: "fill_loan_form",
      description: "Call it only when the visitor asks to fill the loan form. Put a loan (tool, dates, users and extras) in the loan form on the page and show its price there, so the visitor can finish the loan on the page. Replaces the loan already in the form, but not the visitor's name or contact details. It does not book. Returns the form's new loan and total, or ok false with the site's reason, changing nothing.",
      // "write" runs immediately. The visitor can change or clear the form on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests"],
        properties: SiteActions.stayProperties(),
      },
      execute: SiteActions.fillBookingForm,
    };
  }

  /**
   * Fill the booking form through the page's own draft function.
   *
   * :param args: The validated stay.
   * :return: The booking form's new stay and total, or ok false with a reason.
   */
  static fillBookingForm(args) {
    return App.page.fillDraft(args);
  }

  /**
   * Describe the booking look-up, which reads and changes nothing.
   *
   * :return: The action definition.
   */
  static lookUpBookingAction() {
    return {
      name: "look_up_loan",
      description: "Find a loan by its confirmation code and the last name on it, as Manage my loan does. Returns the loan, its status, the page's note and what cancelling it today costs (cancellation.feeCents), or ok false when no loan matches. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName"],
        properties: {
          code: {
            type: "string",
            maxLength: 12,
            description: "Confirmation code the visitor gave, such as TW-XXXX.",
          },
          lastName: {
            type: "string",
            maxLength: 60,
            description: "The last name on the loan, as the visitor gave it.",
          },
        },
      },
      execute: SiteActions.lookUpBooking,
    };
  }

  /**
   * Look up a booking through the site's own check of code and last name.
   *
   * :param args: The validated arguments with code and lastName.
   * :return: The booking and today's cancellation fee, or ok false with a reason.
   */
  static lookUpBooking(args) {
    return App.page.lookUpBooking(args.code, args.lastName);
  }

  /**
   * Describe the booking, which the visitor must confirm.
   *
   * :return: The action definition.
   */
  static placeBookingAction() {
    const properties = SiteActions.stayProperties();
    properties.firstName = {
      type: "string",
      minLength: 1,
      maxLength: 60,
      description: "The first name the visitor gave.",
    };
    properties.lastName = {
      type: "string",
      minLength: 1,
      maxLength: 60,
      description: "The last name the visitor gave.",
    };
    properties.email = {
      type: "string",
      minLength: 1,
      maxLength: 120,
      description: "The email the visitor gave.",
    };
    properties.phone = {
      type: "string",
      maxLength: 20,
      description: "The phone number the visitor gave. Optional.",
    };
    properties.arrival = {
      type: "string",
      enum: GuesthouseData.ARRIVAL_TIMES.slice(),
      description: "When the visitor will arrive. Ask them; never choose for them.",
    };
    properties.requests = {
      type: "string",
      maxLength: 600,
      description: "Special requests the visitor gave. Optional. The library policies say what belongs here.",
    };
    return {
      name: "reserve_tool",
      description: "Book a loan. First ask for any missing tool, dates, users, name, email or arrival time. In the turn you call it, first call website_get_library_policies and wait for its result: it says what goes in special requests. The browser asks the visitor to confirm. Nothing is paid online: users pay at the library counter. Returns the loan with its confirmation code.",
      // "irreversible" makes the runtime open a confirmation dialog before execute runs.
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests", "firstName", "lastName", "email", "arrival"],
        properties: properties,
      },
      execute: SiteActions.placeBooking,
    };
  }

  /**
   * Book through the same function the page's own booking form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The booking with its code, or {ok: false, reason} when the site refuses it.
   * :raises Error: Only on an unexpected failure; the runtime then reports "unknown".
   */
  static placeBooking(args) {
    return App.page.placeStay(args);
  }

  /**
   * Describe the cancellation, which the visitor must confirm.
   *
   * :return: The action definition.
   */
  static cancelBookingAction() {
    return {
      name: "cancel_loan",
      description: "Cancel a loan under the cancellation policy. In the turn you call it, first call website_look_up_loan and wait for its result: this needs today's fee, and results from earlier turns are not kept. The site refuses if today's fee differs from expectedFeeCents. The browser asks the visitor to confirm. Returns the cancelled loan and the page's note on its fee.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName", "expectedFeeCents"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 12,
            description: "Confirmation code the visitor gave.",
          },
          lastName: {
            type: "string",
            minLength: 1,
            maxLength: 60,
            description: "The last name on the loan, as the visitor gave it.",
          },
          expectedFeeCents: {
            type: "integer",
            minimum: 0,
            maximum: 10000000,
            description: "cancellation.feeCents from website_look_up_loan in this turn.",
          },
        },
      },
      execute: SiteActions.cancelBooking,
    };
  }

  /**
   * Cancel through the same function the page's own cancel button uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The cancelled booking, or {ok: false, reason} when the site refuses it.
   * :raises Error: Only on an unexpected failure; the runtime then reports "unknown".
   */
  static cancelBooking(args) {
    return App.page.cancelStay(args.code, args.lastName, args.expectedFeeCents);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;

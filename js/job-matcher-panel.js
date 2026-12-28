// The "Which tool for my job?" form on the home page. It uses JobMatcher, the same
// function the assistant and other agent sites use, so the page needs no LLM key.
import { App } from "./app.js";
import { JobMatcher } from "./job-matcher.js";

export class JobMatcherPanel {
  /**
   * Connect the form, if the page has one.
   *
   * :param doc: the page's document
   */
  static start(doc) {
    const form = doc.getElementById("job-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", (event) => {
      if (event && event.preventDefault) {
        event.preventDefault();
      }
      JobMatcherPanel.show(doc);
    });
  }

  /**
   * Read the form, run the matcher and render the result.
   *
   * :param doc: the page's document
   * :return: the matcher's result
   */
  static show(doc) {
    const value = (id) => {
      const element = doc.getElementById(id);
      return element && typeof element.value === "string" ? element.value.trim() : "";
    };
    const request = { job: value("job-text") };
    const checkIn = value("job-checkIn");
    const checkOut = value("job-checkOut");
    if (checkIn !== "" || checkOut !== "") {
      request.checkIn = checkIn === "" ? undefined : checkIn;
      request.checkOut = checkOut === "" ? undefined : checkOut;
      const users = value("job-users");
      request.guests = users === "" ? 2 : Number(users);
      if (request.checkIn === undefined) request.checkIn = undefined;
    }
    const result = JobMatcher.match(request, (stay) => App.page.searchRooms(stay));
    JobMatcherPanel.render(doc, result);
    return result;
  }

  /**
   * Render a result or a refusal into the results list.
   *
   * :param doc: the page's document
   * :param result: the matcher's result
   */
  static render(doc, result) {
    const list = doc.getElementById("job-results");
    if (!list) {
      return;
    }
    list.replaceChildren();
    const item = (text, tag = "p") => {
      const li = doc.createElement("li");
      const p = doc.createElement(tag);
      p.textContent = text;
      li.append(p);
      return li;
    };
    if (result.ok === false) {
      list.append(item(result.reason));
      return;
    }
    if (result.matches.length === 0) {
      list.append(item(result.note));
      return;
    }
    for (const match of result.matches) {
      const li = doc.createElement("li");
      const h = doc.createElement("h3");
      h.textContent = match.tool;
      const why = doc.createElement("p");
      why.textContent = `For: ${match.forJob.toLowerCase()}. ${match.tip}`;
      li.append(h, why);
      if (result.availabilityChecked) {
        const free = doc.createElement("p");
        free.textContent = match.free
          ? `Free from ${result.checkIn} to ${result.checkOut}.`
          : `Not free from ${result.checkIn} to ${result.checkOut} for ${result.guests} users.`;
        li.append(free);
      }
      list.append(li);
    }
  }
}

JobMatcherPanel.start(document);

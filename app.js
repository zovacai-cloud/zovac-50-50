const $ = (selector) => document.querySelector(selector);
const workspace = $("#workspace");
const dialog = $("#editor");
const registry = {
  companies: {
    heading: "Companies", singular: "company", description: "Acquisition",
    stage: ["To research", "Founder found", "Request sent", "Connected", "Messaged", "Replied", "Qualified", "Parked", "Declined"],
    fields: [
      ["name", "Company name"], ["website", "Company website", "url"], ["market", "Market", ["India", "International"]],
      ["location", "Country or region"], ["companySize", "Company size"], ["contact", "Contact name"], ["founder", "Founder name"],
      ["linkedin", "Founder LinkedIn profile", "url"], ["email", "Contact email", "email"],
      ["stage", "Outreach stage"], ["firstTouch", "First touch · source / medium / campaign / content"],
      ["conversionTouch", "Conversion touch · source / medium / campaign / content"],
      ["next", "Next action"], ["due", "Follow-up date", "date"], ["notes", "Research and qualification notes", "textarea"]
    ]
  },
  challenges: {
    heading: "Challenges", singular: "challenge", description: "Qualification & delivery",
    stage: ["New", "Discovery", "Accepted", "In delivery", "Impact review", "Verified complete", "Paused", "Declined"],
    fields: [
      ["name", "Challenge title"], ["company", "Company", "companies"], ["stage", "Delivery stage"],
      ["owner", "Owner"], ["problem", "Operational problem", "textarea"], ["scope", "Agreed scope", "textarea"],
      ["baseline", "Baseline and measurement method", "textarea"], ["intervention", "Intervention", "textarea"],
      ["outcome", "Measured outcome", "textarea"], ["evidence", "Evidence reference", "textarea"],
      ["verifiedOn", "Verification date", "date"], ["permission", "Public use permission", ["Pending", "Approved", "Denied"]],
      ["next", "Next action"], ["due", "Follow-up date", "date"]
    ]
  },
  content: {
    heading: "Content", singular: "content item", description: "Production & attribution",
    stage: ["Idea", "Evidence", "Script or direction", "Production", "Review", "Published", "Reuse"],
    fields: [
      ["name", "Working title"], ["stream", "Stream", ["Launch and trust", "Existing-client proof", "Evergreen", "Challenge story", "Milestone report"]],
      ["stage", "Production stage"], ["challenge", "Source challenge", "challenges"],
      ["objective", "Objective"], ["audience", "Audience"], ["format", "Format"], ["platform", "Platform or variant"],
      ["trigger", "Event trigger"], ["evidence", "Source and evidence", "textarea"],
      ["permission", "Public use permission", ["Pending", "Approved", "Denied"]],
      ["url", "Publication URL", "url"], ["publishedOn", "Publication date", "date"], ["utm", "UTM content ID"],
      ["performance", "Engagement and qualified leads", "textarea"], ["next", "Next action"], ["due", "Due date", "date"]
    ]
  },
  activity: {
    heading: "Activity", singular: "activity", description: "Conversation history",
    fields: [
      ["name", "Activity summary"], ["company", "Company", "companies"], ["date", "Date", "date"],
      ["channel", "Channel", ["LinkedIn connection request", "LinkedIn connection DM", "LinkedIn new-prospect DM", "LinkedIn InMail", "LinkedIn personal post", "LinkedIn company post", "Reel", "Facebook community", "Opt-in email", "Partner referral", "Call", "Other"]],
      ["notes", "Conversation notes and outcome", "textarea"]
    ]
  }
};
let records = [];
let view = "overview";
let editing;
let ready = false;

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const get = (id) => records.find((row) => row.id === id);
const list = (kind) => records.filter((row) => row.kind === kind);
const stage = (row) => row.stage || registry[row.kind].stage?.[0] || "";
const dateFormat = new Intl.DateTimeFormat("en-CA", {year: "numeric", month: "2-digit", day: "2-digit"});
const today = () => dateFormat.format(new Date());
const sortDate = (a, b) => a.due.localeCompare(b.due);
const done = new Set(["Declined", "Parked"]);

async function api(path, payload) {
  const response = await fetch("/api/" + path, payload === undefined ? {} : {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

async function refresh() {
  records = await api("records");
  ready = true;
  render();
}

function notice(message) {
  $("#notice").hidden = !message;
  $("#notice").textContent = message;
}

function overview() {
  const completed = list("challenges").filter((row) => stage(row) === "Verified complete");
  const verified = completed.length;
  const businesses = new Set(completed.map((row) => row.company)).size;
  const active = list("challenges").filter((row) => ["Accepted", "In delivery", "Impact review"].includes(stage(row))).length;
  const followups = records.filter((row) => row.due && !done.has(stage(row))).sort(sortDate);
  const due = followups.filter((row) => row.due <= today()).length;
  const milestones = [1, 5, 10, 20, 25, 30, 40, 50];
  return `<div class="overview-grid">
    <section class="progress-panel">
      <p class="eyebrow">Verified campaign progress</p>
      <div class="big-count">${verified}<span> / 50</span></div>
      <p>Challenges completed across ${businesses} ${businesses === 1 ? "business" : "businesses"}</p>
      <progress max="50" value="${Math.min(verified, 50)}" aria-label="Verified challenges completed"></progress>
      <div class="milestones" aria-label="Completion milestones">${milestones.map((count) =>
        `<span class="${verified >= count ? "reached" : ""}">${count}</span>`).join("")}</div>
    </section>
    <section class="stats" aria-label="Campaign totals">
      <button data-jump="companies"><span>Companies in tracker</span><strong>${list("companies").length}</strong></button>
      <button data-jump="challenges"><span>Active challenges</span><strong>${active}</strong></button>
      <button data-jump="content"><span>Published content</span><strong>${list("content").filter((row) => stage(row) === "Published").length}</strong></button>
    </section>
  </div>
  <section class="ledger">
    <div class="section-head"><h2>Follow-up queue</h2><span>${due} due now</span></div>
    ${table(followups)}
  </section>`;
}

function table(rows) {
  if (!rows.length) return '<p class="empty">No records to show.</p>';
  return `<div class="table-scroll"><table>
    <thead><tr><th scope="col">${view === "companies" ? "Company" : "Record"}</th><th scope="col">${view === "activity" ? "Channel" : "Stage"}</th><th scope="col">${view === "companies" ? "Founder / next action" : "Company / next action"}</th><th scope="col">${view === "activity" ? "Date" : "Due date"}</th></tr></thead>
    <tbody>${rows.map((row) => {
      const linked = row.company ? get(row.company)?.name : row.kind === "companies" ? row.founder || row.contact : "";
      const date = row.due || (row.kind === "activity" ? row.date : "");
      return `<tr><th scope="row"><button class="row-open" data-record="${escape(row.id)}">${escape(row.name)}</button></th>
        <td>${escape(stage(row) || row.channel || "—")}</td>
        <td>${escape([linked, row.next].filter(Boolean).join(" · ") || "—")}</td>
        <td class="${row.due && row.due < today() ? "overdue" : ""}">${escape(date || "—")}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}

function render() {
  const config = registry[view];
  $("#heading").textContent = config?.heading || (view === "data" ? "Data & backups" : "Campaign overview");
  $("#subtitle").textContent = config?.description || (view === "data" ? "Campaign records" : "50 Businesses. 50 Challenges. Zero Fees.");
  $("#capture").hidden = !["overview", "companies"].includes(view);
  $("#add").hidden = view === "data";
  $("#add").textContent = "+ Add " + (config?.singular || "company");
  for (const button of document.querySelectorAll("[data-view]")) {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  workspace.setAttribute("aria-busy", String(!ready));
  if (!ready) {
    workspace.textContent = "Loading campaign records…";
    return;
  }
  if (view === "overview") workspace.innerHTML = overview();
  else if (view === "data") workspace.innerHTML = `<section class="ledger data-panel">
    <div><h2>Import form submissions</h2><p>Choose the CSV export of the Challenges sheet. Existing submissions are matched by fingerprint.</p><input type="file" accept=".csv,text/csv" aria-label="Challenges sheet CSV" id="intake"><button data-action="intake">Import CSV</button></div>
    <div><h2>Campaign backup</h2><p>Download all records, including activity, links and intake attribution. The file includes private contact details.</p><button data-action="backup">Download backup</button></div>
    <div><h2>Restore a backup</h2><p>Available when this tracker has an empty database.</p><input type="file" accept=".json,application/json" aria-label="Tracker backup JSON" id="restore" ${records.length ? "disabled" : ""}><button data-action="restore" ${records.length ? "disabled" : ""}>Restore backup</button></div>
  </section>`;
  else {
    workspace.innerHTML = `<section class="ledger"><div class="filters">
      <input id="search" aria-label="Search ${config.heading.toLowerCase()}" placeholder="Search ${config.heading.toLowerCase()}…">
      ${config.stage ? `<select id="stage-filter" aria-label="Filter by stage"><option value="">All stages</option>${config.stage.map((s) => `<option>${s}</option>`).join("")}</select>` : ""}
      ${view === "companies" ? '<select id="market-filter" aria-label="Filter by market"><option value="">All markets</option><option>India</option><option>International</option></select>' : ""}
      <span id="record-count" aria-live="polite"></span></div><div id="rows"></div></section>`;
    filter();
  }
}

function filter() {
  const query = $("#search").value.toLowerCase().trim();
  const status = $("#stage-filter")?.value;
  const market = $("#market-filter")?.value;
  const rows = list(view).filter((row) =>
    (!status || stage(row) === status) && (!market || row.market === market) &&
    [row.name, row.founder, row.contact, row.email, row.notes, row.problem, row.utm, get(row.company)?.name]
      .some((value) => String(value || "").toLowerCase().includes(query))
  ).reverse();
  $("#record-count").textContent = `${rows.length} shown`;
  $("#rows").innerHTML = table(rows);
}

function inputFor(key, type, value, required) {
  const attr = `id="field-${key}" name="${key}" ${required ? "required" : ""}`;
  if (type === "textarea") return `<textarea ${attr} rows="3">${escape(value)}</textarea>`;
  if (Array.isArray(type) || registry[type]) {
    const options = Array.isArray(type) ? type.map((name) => [name, name]) :
      list(type).map((row) => [row.id, row.name]);
    if (!options.some(([id]) => id === value) && value) options.push([value, value]);
    return `<select ${attr}><option value="">Select…</option>${options.map(([id, name]) =>
      `<option value="${escape(id)}"${id === value ? " selected" : ""}>${escape(name)}</option>`).join("")}</select>`;
  }
  return `<input ${attr} type="${type || "text"}" value="${escape(value)}">`;
}

function editor(kind, row, initial = {}) {
  editing = {kind, row};
  const config = registry[kind];
  $("#editor-title").textContent = row ? "Edit " + config.singular : "Add " + config.singular;
  $("#edit-error").hidden = true;
  $("#fields").innerHTML = config.fields.map(([key, label, type]) => {
    const value = row?.[key] ?? initial[key] ?? (key === "stage" ? config.stage[0] : key === "date" ? today() : "");
    return `<div class="field ${type === "textarea" || key === "name" ? "wide" : ""}">
      <label for="field-${key}">${label}</label>
      ${inputFor(key, key === "stage" ? config.stage : type, value, key === "name" || key === "company")}</div>`;
  }).join("");
  const history = row && kind === "companies" ? records.filter((item) => item.company === row.id)
    .sort((a, b) => (b.date || b.created).localeCompare(a.date || a.created)) : [];
  let profile;
  try {
    const url = new URL(row?.linkedin);
    if (url.protocol === "https:" && /(^|\.)linkedin\.com$/.test(url.hostname)) profile = url.href;
  } catch { /* A company can be captured before a profile is found. */ }
  $("#related").innerHTML = row && kind === "companies" ? `<section class="related">
    ${profile ? `<a href="${escape(profile)}" target="_blank" rel="noopener noreferrer">Open founder on LinkedIn ↗</a>` : ""}
    <div class="related-actions"><button type="button" data-related="activity">Log activity</button><button type="button" data-related="challenges">Add challenge</button></div>
    <h3>Activity & challenges</h3>
    ${history.length ? `<ul>${history.map((item) =>
      `<li><button type="button" class="row-open" data-record="${escape(item.id)}">${escape(item.name)}</button>
      <span>${escape([item.date, item.channel || stage(item)].filter(Boolean).join(" · "))}</span></li>`).join("")}</ul>` : "<p>No activity or challenges recorded.</p>"}
    </section>` : row?.intake ? `<details class="related"><summary>Original form submission</summary><dl>${Object.entries(row.intake)
      .filter(([key, value]) => key !== "Fingerprint" && value).map(([key, value]) =>
        `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`).join("")}</dl></details>` : "";
  if (!dialog.open) dialog.showModal();
  $("#field-name").focus();
}

async function dataAction(action) {
  if (action === "backup") {
    const current = await api("records");
    const url = URL.createObjectURL(new Blob([JSON.stringify({version: 1, records: current}, null, 2)], {type: "application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "zovac-5050-backup-" + today() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = $("#" + action).files[0];
  if (!file) throw new Error("Choose a file first.");
  const source = await file.text();
  const result = await api(action, action === "intake" ? {csv: source} : JSON.parse(source));
  await refresh();
  notice(action === "intake" ? `Imported ${result.count} new submissions.` : `Restored ${result.count} records.`);
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  const {view: page, jump, record, related, action} = target.dataset;
  if (page || jump) { view = page || jump; notice(""); render(); }
  if (record) {
    const row = get(record);
    if (row) editor(row.kind, row);
  }
  if (related) editor(related, null, {company: editing.row.id});
  if (action) {
    target.disabled = true;
    try { await dataAction(action); }
    catch (error) { notice(error.message); }
    finally { target.disabled = false; }
  }
});
workspace.addEventListener("input", (event) => {
  if (event.target.matches("#search, #stage-filter, #market-filter")) filter();
});
$("#add").onclick = () => editor(registry[view] ? view : "companies");
$("#close").onclick = $("#cancel").onclick = () => dialog.close();

$("#quick").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const row = await api("record", {kind: "companies", fields: {name: $("#quick-name").value, stage: "To research"}});
    event.target.reset();
    await refresh();
    notice(`${row.name} added to Companies.`);
  } catch (error) { notice(error.message); }
  finally { button.disabled = false; }
});

$("#edit-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#save").disabled = true;
  $("#edit-error").hidden = true;
  try {
    const {kind, row} = editing;
    await api("record", {kind, id: row?.id, updated: row?.updated, fields: Object.fromEntries(new FormData(event.target))});
    dialog.close();
    await refresh();
    notice("Record saved.");
  } catch (error) {
    const output = dialog.open ? $("#edit-error") : $("#notice");
    output.textContent = error.message;
    output.hidden = false;
  } finally { $("#save").disabled = false; }
});

render();
refresh().catch((error) => {
  workspace.setAttribute("aria-busy", "false");
  workspace.textContent = "Could not load campaign records. Reload the page to try again.";
  notice(error.message);
});

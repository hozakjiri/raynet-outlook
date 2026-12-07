/* global Office, RN */
"use strict";
// Obrazovky a akce doplňku. Jádro (API, čtení položky, pomocníci) je v core.js.

const $ = RN.$;
const NEW = "__new__";
const S = { info: null, config: null, lookup: null, client: null, tab: null, apptLinkId: null, agendaLoaded: false, codeBc: null, users: null, bcCodes: {} };

const TABS = {
  read: [["vBc", "Nový OP"], ["vAttach", "K OP"], ["vTask", "Úkol"], ["vMeeting", "Schůzka"], ["vAgenda", "Kalendář"]],
  compose: [["vLog", "Zalogovat"], ["vTask", "Úkol"], ["vMeeting", "Schůzka"], ["vAgenda", "Kalendář"]],
  appointment: [["vMeeting", "Do Raynetu"], ["vTask", "Úkol"], ["vAgenda", "Kalendář"]],
};

Office.onReady((info) => {
  if (info.host !== Office.HostType.Outlook) return RN.status("Doplněk běží pouze v Outlooku.", "error");

  // Všechny odkazy ven (Raynet, …) otevírat ve výchozím prohlížeči, ne uvnitř doplňku
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href || href === "#" || !/^https?:/i.test(href)) return;
    e.preventDefault();
    RN.openUrl(href);
  });

  $("settings").addEventListener("submit", onSaveSettings);
  $("sInstance").addEventListener("input", updateInstancePreview);
  $("btnSettings").addEventListener("click", () => showSettings(true));
  $("btnCancelSettings").addEventListener("click", showMain);
  $("btnBack").addEventListener("click", showMain);

  $("who").addEventListener("change", () => loadContext($("who").value).then(applyCodeBc));
  $("company").addEventListener("change", onCompanyChange);
  $("companySearch").addEventListener("input", RN.debounce(onCompanySearch, 350));
  $("btnAres").addEventListener("click", onAres);
  $("btnAresName").addEventListener("click", onAresName);
  $("ncName").addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), onAresName()));
  $("personPick").addEventListener("change", onPersonPick);
  $("btnOtherPerson").addEventListener("click", () => {
    S.otherPerson = true;
    clearPersonFields();
    $("btnOtherPerson").hidden = true;
    $("personNew").hidden = false;
    $("personPickWrap").hidden = true;
    $("createPersonWrap").hidden = true;
    $("personFields").hidden = false;
    $("btnCancelOtherPerson").hidden = false;
    $("personExisting").classList.add("replaced");
    $("personExisting").title = "K záznamu se přiřadí nová osoba místo této";
    $("npFirst").focus();
  });
  $("btnCancelOtherPerson").addEventListener("click", () => {
    S.otherPerson = false;
    $("personNew").hidden = true;
    $("btnOtherPerson").hidden = false;
    $("personExisting").classList.remove("replaced");
  });
  $("createPerson").addEventListener("change", (e) => {
    $("personFields").hidden = !e.target.checked;
    if (e.target.checked) $("personGenericHint").hidden = true;
  });

  $("vBc").addEventListener("submit", submitBusinessCase);
  $("bcDupCreate").addEventListener("click", () => submitBusinessCase({}, true));
  $("bcName").addEventListener("input", () => ($("bcDup").hidden = true));
  $("vAttach").addEventListener("submit", submitAttach);
  $("vTask").addEventListener("submit", submitTask);
  $("vMeeting").addEventListener("submit", submitMeeting);
  $("vLog").addEventListener("submit", submitLog);
  $("lOnSend").addEventListener("change", () => {
    if (!$("lOnSend").checked) $("lFollowUp").value = "";
    syncOnSend();
  });
  $("lFollowUp").addEventListener("change", () => {
    if ($("lFollowUp").value) $("lOnSend").checked = true;
    syncOnSend();
  });
  $("lBc").addEventListener("change", updateCodeButton);
  $("lCodeBtn").addEventListener("click", insertCodeToSubject);
  $("tResolver").addEventListener("change", onResolverChange);
  $("bcType").addEventListener("change", () => fillPhaseSelect($("bcPhase"), phasesForType($("bcType").value)));
  $("atBc").addEventListener("change", fillAttachPhases);
  for (const id of ["lBc", "company", "personPick", "createPerson"]) $(id).addEventListener("change", () => $("lOnSend").checked && syncOnSend());
  $("aRefresh").addEventListener("click", loadAgenda);
  document.querySelectorAll('input[name="aRange"]').forEach((r) => r.addEventListener("change", loadAgenda));
  document.querySelectorAll('input[name="mKind"]').forEach((r) => r.addEventListener("change", onKindChange));
  // rychlé volby: naplánovat na den v 8:00, deadline týž den v 16:00 (jako v Raynetu)
  document.querySelectorAll("#vTask .chip[data-days]").forEach((b) =>
    b.addEventListener("click", () => {
      const days = Number(b.dataset.days);
      $("tFrom").value = RN.toLocalInput(daysFromNow(days, 8));
      const dl = RN.fromLocalInput($("tDeadline").value);
      if (!dl || dl < RN.fromLocalInput($("tFrom").value)) $("tDeadline").value = RN.toLocalInput(daysFromNow(days, 16));
    }),
  );
  $("tNoPlan").addEventListener("click", () => ($("tFrom").value = ""));
  $("tOwner").addEventListener("change", onResolverChange);
  $("tSwap").addEventListener("click", () => {
    const o = $("tOwner").value;
    $("tOwner").value = $("tResolver").value;
    $("tResolver").value = o;
    onResolverChange();
  });
  $("tFrom").addEventListener("change", () => {
    const f = RN.fromLocalInput($("tFrom").value);
    const dl = RN.fromLocalInput($("tDeadline").value);
    if (f && (!dl || dl < f)) $("tDeadline").value = RN.toLocalInput(new Date(f.getFullYear(), f.getMonth(), f.getDate(), Math.max(16, f.getHours() + 1), 0));
  });
  $("tDone").addEventListener("change", () => ($("tSolutionBox").hidden = !$("tDone").checked));

  RN.settings = RN.loadSettings();
  if (!RN.settings) showSettings(false);
  else init().catch(fail);
});

// ============================== NASTAVENÍ ==============================

function showSettings(canCancel) {
  RN.status("");
  const s = RN.settings || {};
  $("sToken").value = s.token || "";
  $("sInstance").value = s.instance || "";
  $("sUser").value = s.user || "";
  $("sKey").value = s.key || "";
  $("sRating").value = s.rating || "B";
  $("sState").value = s.state || "A_POTENTIAL";
  $("sRole").value = s.role || "A_SUBSCRIBER";
  $("sAutoLog").checked = !!s.autoLogSent;
  $("btnCancelSettings").hidden = !canCancel;
  updateInstancePreview();
  $("title").textContent = "Nastavení";
  for (const id of ["loading", "main", "done"]) $(id).hidden = true;
  $("settings").hidden = false;
}

async function onSaveSettings(ev) {
  ev.preventDefault();
  RN.status("");
  const s = {
    token: $("sToken").value.trim().replace(/^Authorization:\s*/i, "").replace(/^Bearer\s+/i, "").replace(/\s+/g, ""),
    instance: parseInstance($("sInstance").value),
    user: $("sUser").value.trim(),
    key: $("sKey").value.trim(),
    rating: $("sRating").value,
    state: $("sState").value,
    role: $("sRole").value,
    autoLogSent: $("sAutoLog").checked,
  };
  if (!s.token && !(s.instance && s.user && s.key))
    return RN.status("Vložte API token, nebo vyplňte instanci, e-mail a API klíč.", "error");
  if (s.instance && !/^[a-z0-9._-]+$/.test(s.instance))
    return RN.status(
      "Název instance je technický název z adresy Raynetu (bez mezer a diakritiky), např. „technotrade“ z app.raynet.cz/technotrade. Nevyplňujte své jméno – pole můžete nechat i prázdné.",
      "error",
    );
  if (s.token && !/^[A-Za-z0-9_-]+$/.test(s.token))
    return RN.status("Token obsahuje nepovolené znaky – zkopírujte ho z Raynetu znovu (bez slova Bearer).", "error");
  if (s.user && /[^\x20-\x7e]/.test(s.user)) return RN.status("Přihlašovací e-mail obsahuje nepovolené znaky.", "error");

  const btn = $("btnSaveSettings");
  btn.disabled = true;
  btn.textContent = "Ověřuji…";
  try {
    const cfg = await RN.api("GET", "/config", null, s);
    if (!cfg.ownerId) throw new Error(`Uživatel ${cfg.user} v Raynetu nenalezen.`);
    if (cfg.instance) s.instance = cfg.instance; // skutečná instance podle tokenu
    await RN.saveSettings(s);
    const first = !RN.settings;
    RN.settings = s;
    if (first) {
      $("settings").hidden = true;
      await init();
    } else location.reload();
  } catch (e) {
    RN.status(e.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Uložit a ověřit připojení";
  }
}

function updateInstancePreview() {
  const inst = parseInstance($("sInstance").value);
  $("sInstancePreview").innerHTML = "";
  if (inst)
    $("sInstancePreview").append(
      "Odkazy povedou do instance ",
      RN.el("b", {}, inst),
      ` – např. app.raynet.cz/${inst}/`,
    );
}

/** Název instance z čehokoli, co uživatel vloží: „abc“, „app.raynet.cz/abc“, celá adresa stránky z Raynetu… */
function parseInstance(v) {
  let s = String(v || "").trim();
  if (!s) return "";
  const m = s.match(/raynet\.cz\/([^/?#\s]+)/i);
  if (m) s = m[1];
  return s.toLowerCase().replace(/[/?#].*$/, "");
}

// ============================== INIT ==============================

let initGen = 0; // ochrana proti souběhu při rychlém přepínání e-mailů

async function init() {
  const gen = ++initGen;
  loading("Načítám položku a Raynet…");
  S.info = await RN.readItem();
  // Konfiguraci (fáze, vlastník) stačí načíst jednou; dohledání kontaktu běží souběžně s ní
  const firstEmail = S.info.external[0]?.email || "";
  const lookupP = firstEmail ? fetchLookup(firstEmail) : null;
  if (!S.config) S.config = await RN.api("GET", "/config");
  // název instance pro odkazy podle tokenu – opraví i starou/špatnou hodnotu v Nastavení
  if (S.config.instance && RN.settings.instance !== S.config.instance) {
    RN.settings.instance = S.config.instance;
    RN.saveSettings(RN.settings).catch(() => {});
  }
  if (gen !== initGen) return;

  fillPhaseSelects();
  buildWho();
  buildTabs();
  prefillViews();
  resetApptLink();
  if (S.info.mode === "appointment") await loadApptLink();
  if (S.info.mode === "compose") await loadOnSendState();

  await loadContext($("who").value, lookupP);
  if (gen !== initGen) return;
  await detectBcCode();
  if (gen !== initGen) return;
  $("loading").hidden = true;
  showMain();
  registerItemChanged();
}

// Připnutý panel: při výběru jiného e-mailu / schůzky načíst vše znovu
let itemChangedRegistered = false;
function registerItemChanged() {
  if (itemChangedRegistered || !Office.context.mailbox.addHandlerAsync) return;
  itemChangedRegistered = true;
  Office.context.mailbox.addHandlerAsync(Office.EventType.ItemChanged, () => {
    S.agendaLoaded = false;
    if (!Office.context.mailbox.item) {
      initGen++;
      for (const id of ["main", "done", "settings"]) $(id).hidden = true;
      $("loading").hidden = true;
      RN.status("Vyberte e-mail nebo schůzku.", "info");
      return;
    }
    init().catch(fail);
  });
}

function resetApptLink() {
  S.apptLinkId = null;
  $("mLinked").hidden = true;
  $("mSubmit").textContent = "Uložit do Raynetu";
}

function fetchLookup(email) {
  const who = S.info.external.find((p) => p.email === email);
  return RN.api("GET", `/lookup?email=${encodeURIComponent(email)}&name=${encodeURIComponent(who?.name || "")}`);
}

function loading(text) {
  for (const id of ["settings", "main", "done"]) $(id).hidden = true;
  $("loadingText").textContent = text;
  $("loading").hidden = false;
}

function showMain() {
  RN.status("");
  $("title").textContent = { read: "Raynet – e-mail", compose: "Raynet – psaní", appointment: "Raynet – schůzka" }[S.info?.mode] || "Raynet";
  for (const id of ["settings", "done", "loading"]) $(id).hidden = true;
  $("main").hidden = false;
}

/** Stavy OP podle typu obchodu (každý typ má své stavy; bez typů se nabízejí všechny). */
function phasesForType(typeId) {
  const all = S.config.phases || [];
  if (!(S.config.types || []).length || !all.some((p) => p.typeId)) return all;
  if (!typeId) return all.filter((p) => !p.typeId);
  return all.filter((p) => String(p.typeId) === String(typeId) || !p.typeId);
}

function fillPhaseSelect(sel, phases) {
  const prev = sel.value;
  sel.innerHTML = "";
  if (sel.dataset.empty) sel.add(new Option(sel.dataset.empty, ""));
  for (const p of phases) sel.add(new Option(p.probability != null ? `${p.name} (${p.probability} %)` : p.name, p.id));
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function fillPhaseSelects() {
  const types = S.config.types || [];
  const sel = $("bcType");
  sel.innerHTML = "";
  for (const t of types) sel.add(new Option(t.name, t.id));
  $("bcTypeWrap").hidden = !types.length;
  if (types.length) {
    const last = RN.settings.bcTypeId;
    sel.value = types.some((t) => String(t.id) === String(last)) ? String(last) : String(types[0].id);
  }
  fillPhaseSelect($("bcPhase"), phasesForType(types.length ? sel.value : null));
  fillAttachPhases();
}

/** K OP: nabízet jen stavy, které patří k typu vybraného OP. */
function fillAttachPhases() {
  const all = S.config.phases || [];
  const typed = (S.config.types || []).length && all.some((p) => p.typeId);
  const bc = (S.bcById || {})[$("atBc").value];
  let list = all;
  if (typed && bc) {
    // typ OP; když ho Raynet v seznamu nevrátí, odvodí se ze současného stavu
    const typeId = bc.typeId || all.find((p) => String(p.id) === String(bc.phaseId))?.typeId;
    if (typeId) list = phasesForType(typeId);
  }
  fillPhaseSelect($("atPhase"), list);
}

function buildWho() {
  const sel = $("who");
  sel.innerHTML = "";
  for (const p of S.info.external) sel.add(new Option(`${p.name ? p.name + " – " : ""}${p.email} (${p.role})`, p.email));
  sel.add(new Option("— bez kontaktu (vyberu firmu ručně) —", ""));
  sel.value = S.info.external[0]?.email || "";
}

function buildTabs() {
  const nav = $("tabs");
  nav.innerHTML = "";
  for (const [id, label] of TABS[S.info.mode]) {
    nav.append(RN.el("button", { type: "button", role: "tab", "data-view": id, onclick: () => switchTab(id) }, label));
  }
  switchTab(TABS[S.info.mode][0][0]);
}

function switchTab(id) {
  S.tab = id;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === id));
  document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== id));
  $("ctx").hidden = id === "vAgenda";
  RN.status("");
  if (id === "vAgenda" && !S.agendaLoaded) loadAgenda();
  if (id === "vTask" && !S.users) loadUsers();
  // psaný e-mail: přílohy se mohly mezitím přidat → načíst znovu
  if (id === "vLog" && S.info?.compose)
    RN.listAttachments(Office.context.mailbox.item, true).then((list) => {
      S.info.attachments = list;
      renderAttachmentPicker("lAtt", list);
    });
}

function prefillViews() {
  const i = S.info;
  // Mobil: bez vytváření schůzky v kalendáři a bez exportu .eml
  if (RN.isMobile()) {
    document.body.classList.add("mobile");
    $("mOutlookWrap").hidden = true;
    $("mOutlook").checked = false;
    for (const id of ["bcEml", "atEml"]) {
      $(id).checked = false;
      $(id).closest("label").hidden = true;
    }
  }
  const subj = RN.cleanSubject(i.subject);
  const mailText = RN.mailHeader(i) + "\n\n" + RN.trimBody(i.body);

  // Nový OP
  $("bcName").value = subj;
  $("bcDesc").value = mailText;

  resetTaskForm();

  // Schůzka
  if (i.mode === "appointment") {
    $("mTitle").value = i.subject;
    $("mFrom").value = RN.toLocalInput(i.start);
    $("mTill").value = RN.toLocalInput(i.end);
    $("mPlace").value = i.location;
    $("mDesc").value = RN.trimBody(i.body, 3000);
    $("mOutlookWrap").hidden = true;
    $("mOutlook").checked = false;
  } else {
    const start = daysFromNow(1, 10);
    $("mTitle").value = subj ? `Schůzka: ${subj}` : "Schůzka";
    $("mFrom").value = RN.toLocalInput(start);
    $("mTill").value = RN.toLocalInput(new Date(start.getTime() + 3600e3));
    $("mDesc").value = RN.mailHeader(i);
  }

  // Přílohy
  renderAttachmentPicker("bcAtt", i.attachments);
  renderAttachmentPicker("atAtt", i.attachments);
  renderAttachmentPicker("lAtt", i.attachments);
  renderAttachmentPicker("tAtt", i.mode === "read" ? i.attachments : []);

  // Zalogovat (psaní)
  $("lPreview").value = `Předmět: ${i.subject}\n\n${RN.trimBody(i.body, 3000)}`;
}

async function loadApptLink() {
  S.apptLinkId = await RN.getCustomProp("raynetMeetingId");
  if (S.apptLinkId) {
    $("mLinked").hidden = false;
    $("mLinked").textContent = `Propojeno se schůzkou v Raynetu #${S.apptLinkId} – uložení ji aktualizuje.`;
    $("mSubmit").textContent = "Aktualizovat v Raynetu";
  }
}

// ============================== KONTEXT: FIRMA / OSOBA / OP ==============================

async function loadContext(email, lookupPromise) {
  RN.status("");
  const who = S.info.external.find((p) => p.email === email);
  S.lookup = email
    ? await (lookupPromise && email === S.info.external[0]?.email ? lookupPromise : fetchLookup(email))
    : { person: null, companies: [], suggestions: [], personCandidates: [], domain: "", freemail: true, email: "" };
  const lk = S.lookup;
  fillCompanies(lk.companies, true, lk.suggestions || []);
  prefillNewCompany(lk);

  // Osoba
  const cands = lk.person ? [] : lk.personCandidates || [];
  $("personPickWrap").hidden = !cands.length;
  $("personPick").innerHTML = "";
  if (cands.length) {
    for (const p of cands) $("personPick").add(new Option(`${p.name}${p.company ? " · " + p.company.name : ""}`, p.id));
    $("personPick").add(new Option("➕ Je to někdo jiný – založit novou osobu", ""));
    $("personPick").value = "";
    // Jediná osoba se shodným jménem i příjmením → předvybrat (a její firmu, je-li mezi návrhy)
    const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).sort().join(" ");
    const exact = cands.filter((p) => norm(p.name) === norm(who?.name));
    if (exact.length === 1) {
      $("personPick").value = String(exact[0].id);
      const cid = exact[0].company?.id;
      if (cid && [...$("company").options].some((o) => o.value === String(cid))) {
        $("company").value = String(cid);
        $("companyHint").textContent = `Firma vybrána podle osoby ${exact[0].name} – zkontrolujte, případně změňte.`;
      }
    }
  }
  // Osoba: existující se ukáže, jinak je vždy možné ji vyplnit (i bez kontaktu z e-mailu)
  S.otherPerson = false;
  clearPersonFields();
  $("personExisting").hidden = !lk.person;
  $("personExisting").classList.remove("replaced");
  $("btnOtherPerson").hidden = !lk.person;
  $("btnCancelOtherPerson").hidden = true;
  $("personNew").hidden = !!lk.person;
  $("personGenericHint").hidden = true;
  if (lk.person) {
    $("personExisting").textContent = `✓ ${lk.person.name}${lk.person.company ? " · " + lk.person.company.name : ""} (v Raynetu)`;
  } else if (!email) {
    // bez kontaktu: osobu lze přidat ručně
    $("createPerson").checked = false;
    $("personFields").hidden = true;
    onPersonPick();
  } else {
    const { first, last } = RN.splitName(who?.name, email);
    $("npFirst").value = first;
    $("npLast").value = last;
    $("npEmail").value = email;
    // Společné schránky (orders@, info@ …) nejsou osoby – zakládání osoby předem vypnout
    const generic = /^(info|office|orders?|order|sales|objednavky?|obchod|nakup|purchas\w*|buying|einkauf|verkauf|bestell\w*|kontakt|contact|mail|post|admin|support|servis|service|hello|team|ucetni|accounting|invoice\w*|faktur\w*|noreply|no-reply)([._-].*)?$/i;
    const isGeneric = generic.test(email.split("@")[0]);
    if (isGeneric) {
      // „Orders“, „Info“ apod. není jméno člověka
      $("npFirst").value = "";
      $("npLast").value = "";
    }
    $("createPerson").checked = !isGeneric;
    $("personFields").hidden = isGeneric;
    $("personGenericHint").hidden = !isGeneric;
    onPersonPick();
  }
  await onCompanyChange();
}

function fillCompanies(companies, fromLookup, suggestions = []) {
  const sel = $("company");
  sel.innerHTML = "";
  const label = (c) => {
    const extra = [c.city, c.regNumber ? "IČ " + c.regNumber : null].filter(Boolean).join(", ");
    return extra ? `${c.name} (${extra})` : c.name;
  };
  if (companies.length !== 1) sel.add(new Option("— vyberte firmu —", ""));
  for (const c of companies) sel.add(new Option(label(c), c.id));
  if (suggestions.length) {
    const g = document.createElement("optgroup");
    g.label = "Podobný název v Raynetu – je to některá z nich?";
    for (const c of suggestions) g.append(new Option(label(c), c.id));
    sel.append(g);
  }
  sel.add(new Option("➕ Založit novou firmu…", NEW));
  if (companies.length === 1) sel.value = String(companies[0].id);
  else if (!companies.length && !suggestions.length && fromLookup && S.lookup?.email && !S.lookup.freemail) sel.value = NEW;

  $("companyHint").textContent = fromLookup
    ? companies.length
      ? `V Raynetu – nalezeno podle ${[...new Set(companies.map((c) => c.matchedBy))].join(", ")}.`
      : suggestions.length
        ? `Podle e-mailu nenalezeno, ale v Raynetu ${suggestions.length === 1 ? "je firma" : suggestions.length < 5 ? `jsou ${suggestions.length} firmy` : `je ${suggestions.length} firem`} s podobným názvem – vyberte, pokud jde o tutéž, jinak založte novou.`
        : S.lookup?.email
          ? "Firma kontaktu v Raynetu není – založte ji (údaje najdete v ARES), nebo ji vyhledejte podle názvu."
          : ""
    : companies.length
      ? `${companies.length} výsledků hledání.`
      : "Nic nenalezeno.";
}

function clearPersonFields() {
  for (const id of ["npTitleBefore", "npFirst", "npLast", "npTitleAfter", "npEmail", "npPhone", "npMobile", "npPosition"]) $(id).value = "";
  $("createPersonWrap").hidden = false;
}

function onPersonPick() {
  const picked = !$("personPickWrap").hidden && $("personPick").value;
  $("createPersonWrap").hidden = !!picked;
  $("personFields").hidden = !!picked || !$("createPerson").checked;
  if (picked) $("personGenericHint").hidden = true;
}

/** ARES: hledání podle názvu → seznam k výběru */
async function onAresName() {
  const q = $("ncName").value.trim();
  const box = $("aresList");
  box.innerHTML = "";
  if (q.length < 3) {
    $("aresHint").textContent = "Napište aspoň 3 znaky názvu (např. „Excalibur Army“).";
    box.hidden = true;
    return;
  }
  $("aresHint").textContent = "Hledám v ARES…";
  try {
    const list = await RN.api("GET", "/ares?name=" + encodeURIComponent(q));
    $("aresHint").textContent = list.length ? "Vyberte firmu – údaje se předvyplní:" : "V ARES nic nenalezeno. Zkuste jiný tvar názvu (např. s mezerou nebo bez „s.r.o.“).";
    box.hidden = !list.length;
    for (const f of list) {
      box.append(
        RN.el(
          "button",
          { type: "button", class: "ares-item", onclick: () => applyAres(f) },
          RN.el("b", {}, f.name),
          `IČO ${f.regNumber}${f.taxNumber ? ` · DIČ ${f.taxNumber}${f.vatGroup ? " (skupina DPH)" : ""}` : ""} · ${f.addressText || f.address?.city || ""}`,
          f.existing ? RN.el("span", { class: "in-rn" }, " · už je v Raynetu") : null,
        ),
      );
    }
  } catch (e) {
    $("aresHint").textContent = e.message;
    box.hidden = true;
  }
}

/** Předvyplnit novou firmu z ARES, nebo vybrat existující z Raynetu. */
function applyAres(d) {
  $("aresList").hidden = true;
  if (d.existing) {
    const sel = $("company");
    if (![...sel.options].some((o) => o.value === String(d.existing.id)))
      sel.add(new Option(`${d.existing.name} (IČ ${d.existing.regNumber})`, d.existing.id), 0);
    sel.value = String(d.existing.id);
    $("companyHint").textContent = `Firma s IČO ${d.regNumber} v Raynetu už existuje – použije se, nová se nezaloží.`;
    $("aresHint").textContent = "";
    return onCompanyChange();
  }
  $("ncName").value = d.name || "";
  $("ncIco").value = d.regNumber || "";
  $("ncDic").value = d.taxNumber || "";
  $("ncStreet").value = d.address?.street || "";
  $("ncCity").value = d.address?.city || "";
  $("ncZip").value = d.address?.zipCode || "";
  $("ncCountry").value = d.address?.country || "CZ";
  $("aresHint").textContent =
    "✓ Předvyplněno z ARES (v Raynetu zatím není). Údaje můžete upravit." +
    (d.vatGroup ? " Pozor: firma je členem skupiny DPH – vyplněno DIČ skupiny." : d.taxNumber ? "" : " DIČ v ARES není (firma není plátce DPH).");
}

async function onCompanyChange() {
  const v = $("company").value;
  $("newCompany").hidden = v !== NEW;
  S.client = null;
  $("ctxCompanyLink").hidden = true;
  $("clientInfo").hidden = true;
  fillBcSelects([]);
  if (!v || v === NEW) return;
  try {
    S.client = await RN.api("GET", `/client?companyId=${v}&now=${encodeURIComponent(RN.toRaynet(new Date()))}`);
    renderClient();
  } catch (e) {
    RN.status(e.message, "error");
  }
}

function renderClient() {
  const c = S.client;
  if (c.companyUrl) {
    $("ctxCompanyLink").href = c.companyUrl;
    $("ctxCompanyLink").hidden = false;
  }
  const li = (main, sub, url) =>
    RN.el("li", {}, url ? RN.el("a", { href: url, target: "_blank", rel: "noopener" }, main) : main, sub ? RN.el("span", { class: "muted" }, " · " + sub) : null);
  const fill = (id, items, map, empty) => {
    const ul = $(id);
    ul.innerHTML = "";
    if (!items.length) ul.append(RN.el("li", { class: "muted" }, empty));
    items.forEach((x) => ul.append(map(x)));
  };
  fill("clientBcs", c.businessCases, (b) => li(b.name, [b.phase, RN.fmtMoney(b.totalAmount)].filter(Boolean).join(", "), b.url), "žádné");
  fill("clientUpcoming", c.upcoming.slice(0, 4), (a) => li(`${a.typeLabel}: ${a.title}`, RN.fmtDate(RN.fromRaynet(a.scheduledFrom))), "žádné");
  fill("clientRecent", c.recent.slice(0, 3), (a) => li(`${a.typeLabel}: ${a.title}`, RN.fmtDate(RN.fromRaynet(a.scheduledFrom))), "žádné");
  $("clientInfo").hidden = false;
  fillBcSelects(c.businessCases);
}

function fillBcSelects(bcs) {
  document.querySelectorAll(".bc-select").forEach((sel) => {
    const prev = sel.value;
    sel.innerHTML = "";
    sel.add(new Option(sel.dataset.required ? (bcs.length ? "— vyberte OP —" : "— firma nemá otevřené OP —") : "— bez OP —", ""));
    for (const b of bcs) {
      if (b.code) S.bcCodes[b.id] = b.code;
      (S.bcById ||= {})[b.id] = b;
      sel.add(new Option(`${b.code ? b.code + " · " : ""}${b.name}${b.phase ? " (" + b.phase + ")" : ""}`, b.id));
    }
    if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
    else if (sel.dataset.required && bcs.length === 1) sel.value = String(bcs[0].id);
  });
  updateCodeButton();
  fillAttachPhases();
}

async function onCompanySearch(ev) {
  const q = ev.target.value.trim();
  if (q.length < 2) return;
  try {
    fillCompanies(await RN.api("GET", "/companies?q=" + encodeURIComponent(q)), false);
    await onCompanyChange();
  } catch (e) {
    RN.status(e.message, "error");
  }
}

function prefillNewCompany(lk) {
  for (const id of ["ncIco", "ncName", "ncDic", "ncWww", "ncStreet", "ncCity", "ncZip", "ncEmail", "ncPhone"]) $(id).value = "";
  const tld = (String(lk.domain || "").match(/\.([a-z]{2})$/) || [])[1];
  $("ncCountry").value = { sk: "SK", at: "AT", de: "DE", pl: "PL", hu: "HU", ro: "RO", it: "IT", fr: "FR", nl: "NL", uk: "GB" }[tld] || "CZ";
  $("aresHint").textContent = "";
  $("aresList").hidden = true;
  if (lk.domain && !lk.freemail) {
    const base = lk.domain.split(".").slice(-2, -1)[0] || lk.domain;
    $("ncName").value = base.charAt(0).toUpperCase() + base.slice(1);
    $("ncWww").value = "www." + lk.domain;
  }
}

async function onAres() {
  const ico = $("ncIco").value.replace(/\s/g, "");
  if (!ico) return ($("aresHint").textContent = "Zadejte IČO, nebo hledejte podle názvu.");
  $("aresHint").textContent = "Načítám z ARES…";
  try {
    applyAres(await RN.api("GET", "/ares?ico=" + encodeURIComponent(ico)));
  } catch (e) {
    $("aresHint").textContent = e.message;
  }
}

/** Firma + osoba pro odeslání na server (server je případně založí, pokud neexistují). */
function ctxPayload({ requireCompany = false } = {}) {
  const v = $("company").value;
  const s = RN.settings;
  const p = { companyDefaults: { rating: s.rating, state: s.state, role: s.role } };
  if (v === NEW) {
    if (!$("ncName").value.trim()) throw new Error("Vyplňte název nové firmy.");
    p.newCompany = {
      name: $("ncName").value.trim(),
      regNumber: $("ncIco").value.replace(/\s/g, "") || null,
      taxNumber: $("ncDic").value.trim() || null,
      www: $("ncWww").value.trim() || null,
      email: $("ncEmail").value.trim() || null,
      phone: $("ncPhone").value.trim() || null,
      address: {
        street: $("ncStreet").value.trim() || null,
        city: $("ncCity").value.trim() || null,
        zipCode: $("ncZip").value.trim() || null,
        country: $("ncCountry").value || "CZ",
      },
    };
  } else if (v) p.companyId = Number(v);
  else if (requireCompany) throw new Error("Vyberte firmu, nebo zvolte „Založit novou firmu“.");

  const lk = S.lookup;
  const picked = !$("personPickWrap").hidden && $("personPick").value;
  if (picked) {
    p.personId = Number(picked);
  } else if (lk?.person && !S.otherPerson) {
    // osobu přiřadíme jen pokud patří k vybrané firmě (nebo firma u osoby není známa)
    if (!lk.person.company || !p.companyId || lk.person.company.id === p.companyId) p.personId = lk.person.id;
  } else if ($("createPerson").checked || S.otherPerson) {
    if (!$("npLast").value.trim()) throw new Error("Vyplňte příjmení osoby, nebo zrušte „Založit osobu v Raynetu“.");
    p.newPerson = {
      titleBefore: $("npTitleBefore").value.trim(),
      firstName: $("npFirst").value.trim(),
      lastName: $("npLast").value.trim(),
      titleAfter: $("npTitleAfter").value.trim(),
      email: $("npEmail").value.trim(),
      phone: $("npPhone").value.trim(),
      mobile: $("npMobile").value.trim(),
      position: $("npPosition").value.trim() || "kontakt",
    };
  }
  return p;
}

// ============================== AKCE ==============================

async function run(form, fn) {
  RN.status("");
  const btn = form.querySelector('button[type="submit"]');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Pracuji…";
  try {
    await fn();
  } catch (e) {
    RN.status(e.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

async function emlIfWanted(checkbox, warnings) {
  if (!$(checkbox).checked || S.info.mode !== "read") return undefined;
  const b64 = await RN.getEmlBase64();
  if (!b64) return void warnings.push("Tato verze Outlooku neumí e-mail exportovat – .eml nebyl přiložen.");
  if (b64.length * 0.75 > RN.MAX_EML_BYTES) return void warnings.push("E-mail je větší než 20 MB – nepřiložen (přílohy uložte do Raynetu ručně).");
  return { fileName: RN.cleanSubject(S.info.subject) || "email", base64: b64 };
}

const mailFields = (info = S.info) => ({
  emailSubject: info.subject,
  emailBody: info.body.slice(0, 40000),
  emailHtml: String(info.html || "").slice(0, 300000), // formátovaný text pro Raynet (vyčistí se v lib/html.js)
  emailDate: RN.toRaynet(info.date),
});

// ---- Přílohy e-mailu ----
function renderAttachmentPicker(id, attachments) {
  const box = $(id);
  box.innerHTML = "";
  const files = (attachments || []).filter((a) => !a.isInline);
  if (!files.length) return;
  if (!RN.canReadAttachments()) {
    box.append(RN.el("div", { class: "hint" }, `E-mail má ${files.length} příloh(y) – v této verzi Outlooku je nelze nahrát do Raynetu automaticky.`));
    return;
  }
  box.append(RN.el("div", { class: "att-title" }, `Přílohy e-mailu do Raynetu (${files.length})`));
  for (const f of files) {
    box.append(
      RN.el(
        "label",
        { class: "check" },
        RN.el("input", { type: "checkbox", "data-att-id": f.id, checked: f.size <= 20 * 1024 * 1024 }),
        RN.el("span", { class: "att-name", title: f.name }, f.name),
        RN.el("span", { class: "att-size" }, RN.fmtSize(f.size)),
      ),
    );
  }
}

/** Vybrané přílohy ve formuláři → obsah pro Raynet. */
async function selectedFiles(id, attachments, warnings) {
  const ids = [...$(id).querySelectorAll("input[data-att-id]:checked")].map((i) => i.dataset.attId);
  if (!ids.length) return [];
  const chosen = (attachments || []).filter((a) => ids.includes(a.id));
  return RN.getAttachmentFiles(chosen, warnings);
}

/** Podobnost názvů OP (0–1): shoda významných slov bez diakritiky. */
function bcSimilarity(a, b) {
  const STOP = new Set(["poptavka", "nabidka", "dotaz", "objednavka", "pro", "the", "and", "for", "request", "inquiry", "offer", "rfq"]);
  const words = (s) =>
    new Set(
      String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !STOP.has(w))
        .map((w) => (w.length > 5 ? w.slice(0, 5) : w)), // hrubý kmen kvůli skloňování (dopravník × dopravníku)
    );
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  const common = [...A].filter((w) => B.has(w)).length;
  return common / Math.min(A.size, B.size);
}

function findSimilarBusinessCases(name) {
  return (S.client?.businessCases || []).filter((b) => bcSimilarity(name, b.name) >= 0.5);
}

function showDuplicateWarning(similar) {
  const ul = $("bcDupList");
  ul.innerHTML = "";
  for (const b of similar) {
    ul.append(
      RN.el(
        "li",
        {},
        RN.el("span", {}, `${b.code ? b.code + " · " : ""}${b.name}${b.phase ? " (" + b.phase + ")" : ""}`),
        RN.el(
          "button",
          {
            type: "button",
            onclick: () => {
              $("bcDup").hidden = true;
              switchTab("vAttach");
              $("atBc").value = String(b.id);
            },
          },
          "Přidat e-mail k tomuto OP",
        ),
      ),
    );
  }
  $("bcDup").hidden = false;
  $("bcDup").scrollIntoView({ block: "nearest" });
}

function submitBusinessCase(ev, force = false) {
  ev.preventDefault?.();
  $("bcDup").hidden = true;
  if (!force && $("company").value !== NEW) {
    const similar = findSimilarBusinessCases($("bcName").value);
    if (similar.length) return showDuplicateWarning(similar);
  }
  run($("vBc"), async () => {
    if (!$("bcName").value.trim()) throw new Error("Vyplňte předmět OP.");
    const warnings = [];
    const body = {
      ...ctxPayload({ requireCompany: true }),
      ...mailFields(),
      name: $("bcName").value.trim(),
      phaseId: $("bcPhase").value || null,
      typeId: $("bcTypeWrap").hidden ? null : $("bcType").value || null,
      estimatedValue: $("bcValue").value || null,
      scheduledEnd: $("bcEnd").value || null,
      description: $("bcDesc").value,
      createEmailActivity: $("bcActivity").checked,
      eml: await emlIfWanted("bcEml", warnings),
      files: await selectedFiles("bcAtt", S.info.attachments, warnings),
    };
    const res = await RN.api("POST", "/businesscase", body);
    // naposledy použitý typ obchodu – příště předvybraný
    const typeId = $("bcTypeWrap").hidden ? null : $("bcType").value;
    if (typeId && String(RN.settings.bcTypeId) !== typeId) {
      RN.settings.bcTypeId = typeId;
      RN.saveSettings(RN.settings).catch(() => {});
    }
    showDone("✓ Obchodní případ vytvořen", res, warnings, `Otevřít ${res.code || "OP"} v Raynetu`);
  });
}

function submitAttach(ev) {
  ev.preventDefault();
  run(ev.target, async () => {
    const bcId = $("atBc").value;
    if (!bcId) throw new Error("Vyberte obchodní případ.");
    const warnings = [];
    const ctx = ctxPayload();
    const res = await RN.api("POST", "/attach", {
      ...mailFields(),
      businessCaseId: Number(bcId),
      companyId: ctx.companyId,
      personId: ctx.personId,
      createEmailActivity: $("atActivity").checked,
      phaseId: $("atPhase").value || null,
      eml: await emlIfWanted("atEml", warnings),
      files: await selectedFiles("atAtt", S.info.attachments, warnings),
    });
    showDone("✓ E-mail přidán k obchodnímu případu", res, warnings, `Otevřít ${res.code || "OP"} v Raynetu`);
  });
}

function submitTask(ev) {
  ev.preventDefault();
  run(ev.target, async () => {
    if (!$("tTitle").value.trim()) throw new Error("Vyplňte název úkolu.");
    const deadline = RN.fromLocalInput($("tDeadline").value);
    if (!deadline) throw new Error("Vyplňte deadline.");
    const warnings = [];
    const includeEmail = S.info.mode === "read" && $("tMail").checked;
    const from = S.info.people.find((p) => p.role === "odesílatel");
    // Naplánováno (nepovinné) – v kalendáři Raynetu jako hodinový blok
    let scheduledFrom = null,
      scheduledTill = null;
    const plan = RN.fromLocalInput($("tFrom").value);
    if (plan) {
      scheduledFrom = RN.toRaynet(plan);
      scheduledTill = RN.toRaynet(new Date(plan.getTime() + 60 * 60 * 1000));
    }
    const res = await RN.api("POST", "/task", {
      ...ctxPayload(),
      title: $("tTitle").value.trim(),
      deadline: RN.toRaynet(deadline),
      priority: $("tPriority").value,
      categoryId: $("tCategory").value || null,
      businessCaseId: $("tBc").value || null,
      ownerId: $("tOwner").value || null,
      resolverId: $("tResolver").value || null,
      scheduledFrom,
      scheduledTill,
      tags: $("tTags").value.split(",").map((x) => x.trim()).filter(Boolean),
      personal: $("tPersonal").checked,
      completed: $("tDone").checked ? RN.toRaynet(new Date()) : null,
      solution: $("tDone").checked ? $("tSolution").value : "",
      description: $("tDesc").value,
      includeEmail,
      ...(includeEmail ? { ...mailFields(), emailFrom: from ? `${from.name ? from.name + " " : ""}<${from.email}>` : null } : {}),
      files: S.info.mode === "read" ? await selectedFiles("tAtt", S.info.attachments, warnings) : [],
    });
    const me = String(S.config.ownerId);
    const who = $("tResolver").value && $("tResolver").value !== me ? $("tResolver").selectedOptions[0].text : null;
    showDone(who ? `✓ Úkol předán: ${who}` : $("tDone").checked ? "✓ Úkol zapsán jako hotový" : "✓ Úkol vytvořen", res, warnings, "Otevřít úkol");
    resetTaskForm();
  });
}

function onKindChange() {
  const phone = document.querySelector('input[name="mKind"]:checked').value === "phonecall";
  $("mPlace").closest("form").querySelector('label[for="mPlace"]').hidden = phone;
  $("mPlace").hidden = phone;
  if (S.info.mode !== "appointment") $("mOutlookWrap").hidden = phone;
}

function submitMeeting(ev) {
  ev.preventDefault();
  run(ev.target, async () => {
    const kind = document.querySelector('input[name="mKind"]:checked').value;
    const from = RN.fromLocalInput($("mFrom").value);
    const till = RN.fromLocalInput($("mTill").value);
    if (!$("mTitle").value.trim()) throw new Error("Vyplňte název.");
    if (!from) throw new Error("Vyplňte začátek.");
    if (till && till < from) throw new Error("Konec je před začátkem.");

    const isAppt = S.info.mode === "appointment";
    const res = await RN.api("POST", "/meeting", {
      ...ctxPayload(),
      kind,
      raynetId: isAppt && kind === "meeting" ? S.apptLinkId : null,
      title: $("mTitle").value.trim(),
      scheduledFrom: RN.toRaynet(from),
      scheduledTill: till ? RN.toRaynet(till) : null,
      place: kind === "meeting" ? $("mPlace").value.trim() : null,
      businessCaseId: $("mBc").value || null,
      description: $("mDesc").value,
      attendees: isAppt ? S.info.people.map((p) => p.name || p.email) : [],
    });

    const warnings = [];
    // Schůzka v Outlooku → zapamatovat vazbu na Raynet, aby se příště aktualizovala, ne duplikovala
    if (isAppt && kind === "meeting") {
      try {
        await RN.setCustomProp("raynetMeetingId", String(res.id));
        S.apptLinkId = String(res.id);
      } catch {
        warnings.push("Vazbu na Raynet se nepodařilo uložit k položce v Outlooku – příští uložení vytvoří novou schůzku.");
      }
      if (S.info.compose) warnings.push("Nezapomeňte schůzku v Outlooku uložit / odeslat.");
    }
    // Schůzka z e-mailu → otevřít i nový záznam v kalendáři Outlooku
    if (!isAppt && kind === "meeting" && $("mOutlook").checked) {
      RN.openOutlookAppointment({
        subject: $("mTitle").value.trim(),
        start: from,
        end: till || new Date(from.getTime() + 3600e3),
        location: $("mPlace").value.trim(),
        body: $("mDesc").value + (res.url ? `\n\nRaynet: ${res.url}` : ""),
        attendees: $("who").value ? [$("who").value] : [],
      });
    }
    const title = res.action === "updated" ? "✓ Schůzka v Raynetu aktualizována" : kind === "meeting" ? "✓ Schůzka uložena do Raynetu" : "✓ Telefonát uložen do Raynetu";
    showDone(title, res, warnings, "Otevřít v Raynetu");
    if (isAppt && kind === "meeting") loadApptLink();
  });
}

// ---- Zalogování při odeslání (custom property „raynetLog“ čte launchevent.js) ----
async function loadOnSendState() {
  let raw = await RN.getCustomProp("raynetLog");
  if (raw && raw.includes('"skip"')) raw = null;
  $("lOnSend").checked = !!raw;
  let saved = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {}
  $("lFollowUp").value = saved?.followUpDays ? String(saved.followUpDays) : "";
  renderOnSendState(raw ? "saved" : null);
  $("lAutoInfo").textContent = RN.settings.autoLogSent
    ? "Automatické logování známým zákazníkům je zapnuté (Nastavení ⚙) – i bez zaškrtnutí se e-mail uloží, pokud Raynet adresáta zná."
    : "";
}

function renderOnSendState(state, err) {
  const box = $("lOnSend").closest(".onsend");
  box.classList.toggle("on", $("lOnSend").checked && state !== "error");
  const company = $("company").selectedOptions[0];
  $("lOnSendState").textContent =
    state === "error"
      ? "Nepodařilo se uložit: " + err
      : $("lOnSend").checked
        ? `✓ Po odeslání se zaloguje${company && company.value ? " k firmě " + company.text.replace(/^➕\s*/, "") : ""}${$("lBc").value ? " a OP " + $("lBc").selectedOptions[0].text : ""}.` +
          ($("lFollowUp").value ? ` Připomínka „Ozvat se“ za ${$("lFollowUp").selectedOptions[0].text.replace(/^za /, "")}.` : "")
        : "E-mail se uloží až ve chvíli odeslání, s konečným textem – k vybrané firmě, osobě a OP.";
}

async function syncOnSend() {
  try {
    if ($("lOnSend").checked) {
      const payload = { ...ctxPayload(), businessCaseId: $("lBc").value || null, followUpDays: Number($("lFollowUp").value) || null };
      if (!payload.companyId && !payload.newCompany && !payload.personId && !payload.newPerson && !payload.businessCaseId)
        throw new Error("vyberte firmu, osobu nebo OP.");
      await RN.setCustomProp("raynetLog", JSON.stringify(payload));
    } else {
      await RN.removeCustomProp("raynetLog");
    }
    renderOnSendState("saved");
  } catch (e) {
    $("lOnSend").checked = false;
    renderOnSendState("error", e.message);
  }
}

function submitLog(ev) {
  ev.preventDefault();
  run(ev.target, async () => {
    const info = await RN.readItem(); // aktuální text a přílohy psaného e-mailu
    const warnings = [];
    const res = await RN.api("POST", "/emaillog", {
      ...ctxPayload(),
      ...mailFields({ ...info, date: new Date() }),
      compose: true,
      businessCaseId: $("lBc").value || null,
      files: await selectedFiles("lAtt", info.attachments, warnings),
    });
    // už zalogováno → při odeslání znovu neukládat (ani automaticky)
    try {
      await RN.setCustomProp("raynetLog", JSON.stringify({ skip: true }));
      $("lOnSend").checked = false;
      renderOnSendState(null);
    } catch {
      warnings.push("Při odeslání se může e-mail zalogovat podruhé (nepodařilo se uložit značku).");
    }
    showDone("✓ E-mail zalogován do Raynetu", res, warnings, "Otevřít v Raynetu");
  });
}

// ============================== KALENDÁŘ ==============================

async function loadAgenda() {
  const days = Number(document.querySelector('input[name="aRange"]:checked').value);
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const till = new Date(from.getTime() + days * 864e5 - 60e3);
  const box = $("agendaList");
  box.innerHTML = "";
  box.append(RN.el("p", { class: "muted" }, "Načítám…"));
  const today = RN.toRaynet(new Date()).slice(0, 10);
  loadOverdue(today);
  try {
    const items = await RN.api("GET", `/agenda?from=${encodeURIComponent(RN.toRaynet(from))}&till=${encodeURIComponent(RN.toRaynet(till))}`);
    S.agendaLoaded = true;
    box.innerHTML = "";
    if (!items.length) return box.append(RN.el("p", { class: "muted" }, "V tomto období nemáte v Raynetu žádné aktivity."));
    let day = null;
    for (const a of items) {
      const start = RN.fromRaynet(a.scheduledFrom);
      const d = start ? start.toDateString() : "bez termínu";
      if (d !== day) {
        day = d;
        box.append(RN.el("div", { class: "day" }, start ? RN.fmtDay(start) : "Bez termínu"));
      }
      const end = RN.fromRaynet(a.scheduledTill);
      box.append(
        RN.el(
          "div",
          { class: "ag-item" },
          RN.el("div", { class: "ag-time" }, start ? start.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" }) : "–"),
          RN.el(
            "div",
            { class: "ag-body" },
            RN.el(
              "div",
              { class: a.status === "COMPLETED" || a.status === "CANCELLED" ? "ag-done" : null },
              RN.el("span", { class: "badge type t-" + String(a.type || "").toLowerCase() }, a.typeLabel),
              " ",
              a.url ? RN.el("a", { href: a.url, target: "_blank", rel: "noopener" }, a.title) : a.title,
              a.status === "COMPLETED" ? RN.el("span", { class: "muted" }, " ✓ hotovo") : a.status === "CANCELLED" ? RN.el("span", { class: "muted" }, " zrušeno") : null,
            ),
            RN.el("div", { class: "muted" }, [a.company?.name, a.businessCase?.name, a.place].filter(Boolean).join(" · ")),
            a.type === "Task" && !["COMPLETED", "CANCELLED"].includes(a.status) ? taskActions(a, false) : null,
            start && !RN.isMobile() && a.type !== "Task"
              ? RN.el(
                  "button",
                  {
                    type: "button",
                    class: "chip",
                    onclick: () =>
                      RN.openOutlookAppointment({
                        subject: `${a.title}${a.company ? " – " + a.company.name : ""}`,
                        start,
                        end: end && end > start ? end : new Date(start.getTime() + 3600e3),
                        location: a.place || "",
                        body: [a.description, a.url ? `Raynet: ${a.url}` : null].filter(Boolean).join("\n\n"),
                      }),
                  },
                  "📅 Do Outlooku",
                )
              : null,
          ),
        ),
      );
    }
  } catch (e) {
    box.innerHTML = "";
    RN.status(e.message, "error");
  }
}

/** Moje úkoly po termínu – nahoře v Kalendáři. */
async function loadOverdue(today) {
  const box = $("overdueList");
  box.innerHTML = "";
  let items;
  try {
    items = await RN.api("GET", `/overdue?today=${today}`);
  } catch {
    return; // přehled po termínu je doplněk – chyba nesmí shodit kalendář
  }
  if (!items.length) return;
  const wrap = RN.el("div", { class: "overdue" }, RN.el("div", { class: "overdue-title" }, `⚠ Po termínu (${items.length})`));
  for (const a of items) {
    const due = RN.fromRaynet(a.scheduledFrom);
    const days = due ? Math.max(1, Math.round((new Date(today + "T00:00") - new Date(due.toDateString())) / 864e5)) : null;
    wrap.append(
      RN.el(
        "div",
        { class: "ag-item" },
        RN.el(
          "div",
          { class: "ag-body" },
          RN.el("div", {}, a.url ? RN.el("a", { href: a.url, target: "_blank", rel: "noopener" }, a.title) : a.title),
          RN.el(
            "div",
            { class: "muted" },
            RN.el("span", { class: "late" }, due ? `${RN.fmtDay(due)}${days ? ` (${days} ${days === 1 ? "den" : days < 5 ? "dny" : "dní"})` : ""}` : "bez termínu"),
            [a.company?.name, a.businessCase?.name].filter(Boolean).map((x) => " · " + x).join(""),
          ),
          taskActions(a, true),
        ),
      ),
    );
  }
  box.append(wrap);
}

/** Tlačítka u úkolu: hotovo / posunout termín. */
function taskActions(a, overdue) {
  const due = RN.fromRaynet(a.scheduledFrom);
  const act = async (btn, body, okText) => {
    btn.disabled = true;
    btn.textContent = "…";
    try {
      await RN.api("POST", "/taskupdate", { id: a.id, ...body });
      btn.textContent = okText;
      RN.status(okText + ": " + a.title, "ok");
      setTimeout(loadAgenda, 600);
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "Chyba";
      RN.status(e.message, "error");
    }
  };
  const postpone = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(due ? due.getHours() : 9, due ? due.getMinutes() : 0, 0, 0);
    return RN.toRaynet(d);
  };
  const b = (label, fn) => RN.el("button", { type: "button", class: "chip", onclick: (e) => fn(e.currentTarget) }, label);
  return RN.el(
    "div",
    { class: "task-actions" },
    b("✓ Hotovo", (btn) => act(btn, { action: "complete", now: RN.toRaynet(new Date()) }, "✓ Hotovo")),
    overdue ? b("Zítra", (btn) => act(btn, { action: "postpone", deadline: postpone(1) }, "Posunuto na zítra")) : null,
    b("+ týden", (btn) => act(btn, { action: "postpone", deadline: overdue ? postpone(7) : RN.toRaynet(new Date((due || new Date()).getTime() + 7 * 864e5)) }, "Posunuto o týden")),
  );
}

// ============================== ČÍSLO OP V E-MAILU ==============================

async function detectBcCode() {
  S.codeBc = null;
  $("opBanner").hidden = true;
  const code = RN.findBcCode(S.info.subject, S.info.body);
  if (!code) return;
  const banner = $("opBanner");
  banner.innerHTML = "";
  banner.classList.remove("missing");
  try {
    S.codeBc = await RN.api("GET", `/bcbycode?code=${encodeURIComponent(code)}`);
  } catch (e) {
    banner.classList.add("missing");
    banner.append(`V e-mailu je číslo ${code}, ale v Raynetu jsem ho nenašel.`);
    banner.hidden = false;
    return;
  }
  await applyCodeBc();
  const bc = S.codeBc;
  const closed = bc.status && bc.status !== "B_ACTIVE";
  const where = { read: "v záložce „K OP“", compose: "pro zalogování", appointment: "" }[S.info.mode] || "";
  banner.append(
    "🔗 E-mail patří k ",
    RN.el("b", {}, bc.code),
    ` – ${bc.name}`,
    RN.el(
      "span",
      { class: "muted" },
      [bc.company?.name, bc.phase, closed ? "OP je uzavřený" : null, `předvybráno ${where}`.trim()].filter(Boolean).join(" · "),
      bc.url ? [" · ", RN.el("a", { href: bc.url, target: "_blank", rel: "noopener" }, "otevřít ↗")] : null,
    ),
  );
  banner.hidden = false;
  if (S.info.mode === "read") switchTab("vAttach");
}

/** Předvybrat firmu a OP podle čísla OP z e-mailu (po každém načtení kontextu). */
async function applyCodeBc() {
  const bc = S.codeBc;
  if (!bc) return;
  const cid = bc.company?.id ? String(bc.company.id) : null;
  if (cid && $("company").value !== cid) {
    if (![...$("company").options].some((o) => o.value === cid)) $("company").add(new Option(bc.company.name || `Firma #${cid}`, cid), 0);
    $("company").value = cid;
    $("companyHint").textContent = `Firma podle ${bc.code}.`;
    await onCompanyChange();
  }
  if (bc.code) S.bcCodes[bc.id] = bc.code;
  (S.bcById ||= {})[bc.id] = bc;
  document.querySelectorAll(".bc-select").forEach((sel) => {
    if (![...sel.options].some((o) => o.value === String(bc.id))) sel.add(new Option(`${bc.code} · ${bc.name}${bc.status && bc.status !== "B_ACTIVE" ? " (uzavřený)" : ""}`, bc.id));
    sel.value = String(bc.id);
  });
  updateCodeButton();
  fillAttachPhases();
  if (S.info.mode === "compose" && $("lOnSend").checked) syncOnSend();
}

/** Psaní: nabídnout vložení čísla OP do předmětu (odpovědi se pak samy spárují). */
function updateCodeButton() {
  const btn = $("lCodeBtn");
  const code = S.bcCodes[$("lBc").value];
  btn.hidden = !(S.info?.compose && S.info.mode === "compose" && code && !String(S.info.subject || "").toUpperCase().includes(code));
  if (!btn.hidden) btn.textContent = `Vložit ${code} do předmětu`;
}

async function insertCodeToSubject() {
  const code = S.bcCodes[$("lBc").value];
  if (!code) return;
  try {
    const subj = String((await RN.readItem()).subject || "").trim();
    if (!subj.toUpperCase().includes(code)) {
      const next = subj ? `${subj} [${code}]` : code;
      await RN.setSubject(next);
      S.info.subject = next;
    }
    $("lCodeBtn").hidden = true;
    RN.status(`Číslo ${code} je v předmětu – odpovědi zákazníka půjdou k tomuto OP.`, "ok");
  } catch (e) {
    RN.status(e.message, "error");
  }
}

// ============================== PŘEDÁNÍ ÚKOLU ==============================

/** Formulář úkolu do výchozího stavu (při načtení e-mailu i po uložení úkolu). */
function resetTaskForm() {
  const i = S.info;
  const subj = RN.cleanSubject(i.subject);
  $("tTitle").value = i.mode === "read" ? `Vyřídit: ${subj}` : subj;
  $("tFrom").value = RN.toLocalInput(daysFromNow(1, 8)); // Naplánováno: zítra 8:00
  $("tDeadline").value = RN.toLocalInput(daysFromNow(1, 16)); // Deadline: zítra 16:00
  $("tPriority").value = "DEFAULT";
  $("tCategory").value = "";
  $("tOwner").value = $("tResolver").value = String(S.config?.ownerId ?? "");
  // čtený e-mail: celý formátovaný e-mail jde do úkolu přes zaškrtávátko, sem jen poznámka
  $("tDesc").value = i.mode === "read" ? "" : i.mode === "appointment" ? RN.trimBody(i.body, 1500) : RN.mailHeader(i) + "\n\n" + RN.trimBody(i.body, 1500);
  $("tMailWrap").hidden = i.mode !== "read";
  $("tMail").checked = i.mode === "read";
  fillTaskPeople();
  fillTaskCategories();
  $("tTags").value = "";
  $("tPersonal").checked = $("tDone").checked = false;
  $("tSolution").value = "";
  $("tSolutionBox").hidden = true;
  onResolverChange();
}

/** Zadavatel / Řešitel: já + kolegové z Raynetu (výchozí obojí já). */
function fillTaskPeople() {
  const me = String(S.config?.ownerId ?? "");
  for (const id of ["tOwner", "tResolver"]) {
    const sel = $(id);
    const prev = sel.value;
    sel.innerHTML = "";
    const meUser = (S.users || []).find((u) => String(u.personId) === me);
    sel.add(new Option(meUser ? `${meUser.name} (já)` : "já", me));
    for (const u of S.users || []) if (String(u.personId) !== me) sel.add(new Option(u.name, u.personId));
    sel.value = [...sel.options].some((o) => o.value === prev) ? prev : me;
  }
}

function fillTaskCategories() {
  const sel = $("tCategory");
  const prev = sel.value;
  sel.innerHTML = "";
  sel.add(new Option("—", ""));
  for (const c of S.config?.categories || []) sel.add(new Option(c.name, c.id));
  sel.value = [...sel.options].some((o) => o.value === prev) ? prev : "";
  sel.closest("div").hidden = !(S.config?.categories || []).length;
}

async function loadUsers() {
  try {
    const r = await RN.api("GET", "/users");
    S.users = r.users;
  } catch {
    S.users = []; // bez práva číst uživatele – zůstane jen „já“
  }
  fillTaskPeople();
  onResolverChange();
}

function onResolverChange() {
  const me = String(S.config?.ownerId ?? "");
  const other = !!$("tResolver").value && $("tResolver").value !== me;
  $("tResolverHint").hidden = !other;
  $("tSubmit").textContent = other ? "Předat řešiteli" : "Vytvořit úkol";
  if (S.info?.mode === "read") {
    const subj = RN.cleanSubject(S.info.subject);
    const t = $("tTitle").value;
    if (other && t === `Vyřídit: ${subj}`) $("tTitle").value = `Prosím vyřídit: ${subj}`;
    if (!other && t === `Prosím vyřídit: ${subj}`) $("tTitle").value = `Vyřídit: ${subj}`;
  }
}

// ============================== VÝSLEDEK ==============================

function showDone(title, res, warnings, linkLabel) {
  const label = {
    existing: () => "použita existující",
    matched: (x) => `už v Raynetu existovala (podle ${x.how}) – použita, nezaložena znovu`,
    created: () => "nově založena",
  };
  $("doneTitle").textContent = title;
  // Číslo obchodního případu – výrazně a s možností zkopírovat
  const codeBox = $("doneCode");
  codeBox.hidden = !(res.code || (res.id && /OP|obchodn/i.test(title)));
  if (!codeBox.hidden) {
    const label = res.code || `ID ${res.id}`;
    $("doneCodeValue").textContent = label;
    $("doneCodeName").textContent = res.name || "";
    $("btnCopyCode").onclick = async () => {
      const ok = await RN.copyText(label);
      if (ok) $("btnCopyCode").textContent = "✓ Zkopírováno";
      else {
        // nouzově: označit text, ať jde zkopírovat Ctrl+C
        const r = document.createRange();
        r.selectNodeContents($("doneCodeValue"));
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        $("btnCopyCode").textContent = "Označeno – stiskněte Ctrl+C";
      }
      setTimeout(() => ($("btnCopyCode").textContent = "Kopírovat"), 3000);
    };
  }
  const report = $("report");
  report.innerHTML = "";
  if (res.company) report.append(RN.el("li", {}, `Firma${res.company.name ? " " + res.company.name : ""}: ${label[res.company.action](res.company)}`));
  if (res.emailLinked) report.append(RN.el("li", {}, "E-mail: připojen ten, který Raynet už má ze synchronizace pošty (s formátováním a přílohami) – žádná kopie"));
  else if (res.emailLinked === false) report.append(RN.el("li", {}, "E-mail: v Raynetu zatím nebyl, uložen jako textová kopie"));
  if (res.filesAttached) report.append(RN.el("li", {}, `Nahráno příloh: ${res.filesAttached}`));
  if (res.person) report.append(RN.el("li", {}, `Osoba${res.person.name ? " " + res.person.name : ""}: ${label[res.person.action](res.person)}`));
  $("doneLink").hidden = !res.url;
  $("doneNoLink").hidden = !!res.url;
  if (res.url) {
    $("doneLink").href = res.url;
    $("doneLink").textContent = linkLabel + " ↗";
  }
  const w = $("warnings");
  w.innerHTML = "";
  for (const t of [...warnings, ...(res.warnings || [])]) w.append(RN.el("li", {}, t));

  $("main").hidden = true;
  $("done").hidden = false;
  RN.status("");
  // obnovit kontext – nově založená firma/osoba je od teď „existující“
  if (res.company?.action === "created" || res.person?.action === "created" || S.tab === "vBc")
    loadContext($("who").value).catch(() => {});
}

// ============================== POMOCNÉ ==============================

function daysFromNow(days, hour) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function fail(e) {
  $("loading").hidden = true;
  RN.status(e.message || String(e), "error");
}

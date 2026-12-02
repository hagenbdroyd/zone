(() => {
  const SEITE = 60;
  const WUNSCH_SCHLUESSEL = "filmdenker.wunschliste";
  const $ = (s) => document.querySelector(s);
  const zustand = {
    filme: [], nachId: {}, denker: {}, links: {}, wunsch: [], stoff: {}, denken: {}, zeit: { epochen: [], denker: {} }, thesen: {}, portraets: {}, gelesen: {}, watchlist: { themen: {}, filme: {} }, wl: { thema: "", stimmung: "", zufall: null }, regie: { bergman: [], tarkowski: [] }, merkliste: [], stand: "", denkerAnsicht: "zeitstrahl", wiederMeldung: null,
    vorrat: [], versatz: 0, notizen: [], entwurf: null, notizSuche: "",
    treffer: [], gezeigt: 0, filter: "alle", suche: "", sortierung: "zuletzt", jahrzehnt: "",
  };

  const text = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const absaetze = (s) => s.split("\n\n").map((a) => `<p>${text(a)}</p>`).join("");
  const sterne = (w) => (w == null ? "" : "★".repeat(Math.floor(w)) + (w % 1 ? "½" : ""));
  const datum = (iso) => {
    const [j, m, t] = iso.split("-");
    return `${t}.${m}.${j}`;
  };
  const normal = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  // Ein Film ist über seine Letterboxd-Kennung und über einen Titel-Jahr-Schlüssel auffindbar.
  // Filme aus dem Live-Feed haben nur den zweiten; so bleiben Notizen und Verknüpfungen nach einem neuen Export gültig.
  const aliasVon = (titel, jahr) => `s:${normal(titel).replace(/[^a-z0-9]+/g, "-")}-${jahr ?? ""}`;
  const linkVon = (f) => zustand.links[f.id] ?? zustand.links[f.alias];
  const gleicherFilm = (a, b) => a === b || (!!zustand.nachId[a] && zustand.nachId[a] === zustand.nachId[b]);
  const aufWunsch = (f) => zustand.wunsch.some((id) => gleicherFilm(id, f.id));
  const denkerVon = (f) => (linkVon(f) ? zustand.denker[linkVon(f).d] : null);

  // Wunschliste: Filme, für die eine Denker-Verknüpfung angefragt ist (nur auf diesem Gerät).
  function wunschLaden() {
    try { zustand.wunsch = JSON.parse(localStorage.getItem(WUNSCH_SCHLUESSEL)) || []; } catch { zustand.wunsch = []; }
  }
  function wunschSpeichern() {
    try { localStorage.setItem(WUNSCH_SCHLUESSEL, JSON.stringify(zustand.wunsch)); } catch { /* ohne Speicher gilt die Liste nur bis zum Schließen */ }
  }
  function wunschUmschalten(id) {
    zustand.wunsch = zustand.wunsch.some((x) => gleicherFilm(x, id)) ? zustand.wunsch.filter((x) => !gleicherFilm(x, id)) : [...zustand.wunsch, id];
    wunschSpeichern();
    denkerZeichnen();
  }

  const filter = {
    alle: () => true,
    denker: (f) => !!linkVon(f),
    liebling: (f) => f.liebling != null,
    hoch: (f) => f.wertung >= 4.5,
    herz: (f) => f.herz,
    wieder: (f) => f.gesehen.length > 1 || f.gesehen.some((g) => g.wieder),
  };
  const ordnung = {
    zuletzt: (a, b) => b.zuletzt.localeCompare(a.zuletzt),
    wertung: (a, b) => (b.wertung ?? -1) - (a.wertung ?? -1) || a.titel.localeCompare(b.titel, "de"),
    "jahr-neu": (a, b) => (b.jahr ?? 0) - (a.jahr ?? 0),
    "jahr-alt": (a, b) => (a.jahr ?? 9999) - (b.jahr ?? 9999),
    titel: (a, b) => a.titel.localeCompare(b.titel, "de"),
  };

  function berechnen() {
    const istWl = zustand.filter === "watchlist";
    $("#watchlist").hidden = !istWl;
    $("#liste").hidden = istWl;
    if (istWl) {
      zustand.treffer = []; zustand.gezeigt = 0;
      $("#liste").innerHTML = ""; $("#leer").hidden = true; $("#zaehler").textContent = "Watchlist";
      return watchlistZeichnen();
    }
    const q = normal(zustand.suche.trim());
    const istLiebling = zustand.filter === "liebling" && zustand.sortierung === "zuletzt";
    zustand.treffer = zustand.filme
      .filter(filter[zustand.filter] ?? filter.alle)
      .filter((f) => !q || f.such.includes(q))
      .filter((f) => !zustand.jahrzehnt || (f.jahr && Math.floor(f.jahr / 10) * 10 === +zustand.jahrzehnt))
      .sort(istLiebling ? (a, b) => a.liebling - b.liebling : ordnung[zustand.sortierung]);
    zustand.gezeigt = 0;
    $("#liste").innerHTML = "";
    $("#leer").hidden = zustand.treffer.length > 0;
    $("#zaehler").textContent =
      zustand.treffer.length === zustand.filme.length
        ? `${zustand.filme.length} Filme`
        : `${zustand.treffer.length} von ${zustand.filme.length} Filmen`;
    mehr();
  }

  const filmZeile = (f) => {
    const d = denkerVon(f);
    return `<li><button class="film" data-id="${f.id}">
      <span class="titel">${f.liebling != null ? `<span class="marke">${f.liebling}. </span>` : ""}${text(f.titel)}<span class="jahr">${f.jahr ?? ""}</span></span>
      <span class="sterne" aria-label="${f.wertung ?? "keine"} Sterne">${sterne(f.wertung)}</span>
      <span class="unten">${f.neu ? '<span class="neu">Neu</span> · ' : ""}${d ? `<span class="marke">${text(d.name)}</span> · ` : ""}Gesehen ${datum(f.zuletzt)}${f.gesehen.length > 1 ? ` · ${f.gesehen.length}× im Tagebuch` : ""}${f.herz ? " · ♥" : ""}</span>
    </button></li>`;
  };

  function mehr() {
    const teil = zustand.treffer.slice(zustand.gezeigt, zustand.gezeigt + SEITE);
    if (!teil.length) return;
    zustand.gezeigt += teil.length;
    $("#liste").insertAdjacentHTML("beforeend", teil.map(filmZeile).join(""));
  }

  // Stellung beziehen und Fragen Schritt für Schritt: gemerkt wird je Thema die Wahl (s) und wie viele Fragen offen liegen (n).
  const DENK_SCHLUESSEL = "filmdenker.denken";
  function denkenSichern() {
    try { localStorage.setItem(DENK_SCHLUESSEL, JSON.stringify(zustand.denken)); } catch { /* gilt dann nur bis zum Schließen */ }
  }
  function denkenLaden() {
    try { zustand.denken = JSON.parse(localStorage.getItem(DENK_SCHLUESSEL)) || {}; } catch { zustand.denken = {}; }
    // Ältere Einträge hatten noch keinen Zeitpunkt: ab heute zählen.
    const jetzt = new Date().toISOString();
    let neu = false;
    for (const v of Object.values(zustand.denken)) if (v.s && !v.t) { v.t = jetzt; v.verlauf = [{ s: v.s, t: jetzt }]; neu = true; }
    if (neu) denkenSichern();
  }
  function denkenSetzen(key, aenderung) {
    const alt = zustand.denken[key] || {};
    const eintrag = { ...alt, ...aenderung };
    if (aenderung.s && aenderung.s !== alt.s) {
      eintrag.t = new Date().toISOString();
      eintrag.verlauf = [...(alt.verlauf || []), { s: aenderung.s, t: eintrag.t }];
    }
    zustand.denken[key] = eintrag;
    denkenSichern();
    document.querySelectorAll("[data-denken]").forEach((el) => { if (el.dataset.denken === key) el.outerHTML = denkenHtml(key); });
    if (aenderung.s) denkerZeichnen();
  }
  function denkenHtml(key) {
    const v = zustand.stoff[key];
    const { s: wahl, n = 1 } = zustand.denken[key] || {};
    const wahlKnopf = (w, t) => `<button class="knopf wahl${wahl === w ? " an" : ""}" data-stellung="${w}" aria-pressed="${wahl === w}">${t}</button>`;
    const stimme = (titel, inhalt) => `<div class="stimme"><span>${titel}</span>${text(inhalt)}</div>`;
    const stellung = v.these
      ? `<h4>Deine Stellung</h4>
        <p class="these">${text(v.these)}</p>
        <div class="wahlen">${wahlKnopf("ja", "Stimme zu")}${wahlKnopf("nein", "Stimme nicht zu")}${wahlKnopf("offen", "Unsicher")}</div>
        ${!wahl ? '<p class="leise hinweis">Leg dich erst fest. Danach kommt die Gegenstimme zu deiner Wahl.</p>' : ""}
        ${wahl === "ja" || wahl === "offen" ? stimme("Was dagegen spricht", v.einwand) : ""}
        ${wahl === "nein" || wahl === "offen" ? stimme("Was dafür spricht", v.dafuer) : ""}`
      : `<h4>Einwand</h4><div class="fliess"><p>${text(v.einwand)}</p></div>`;
    const offen = Math.min(n, v.fragen.length);
    const fragen = v.these && !wahl ? "" : `<h4>Fragen zum Weiterdenken</h4>
        <ol class="punkte fragen">${v.fragen.slice(0, offen).map((x) => `<li>${text(x)}</li>`).join("")}</ol>
        ${offen < v.fragen.length ? `<button class="knopf weiter" data-weiter="${offen + 1}">Nächste Frage (${offen + 1} von ${v.fragen.length})</button>` : ""}`;
    return `<div class="denken" data-denken="${text(key)}">${stellung}${fragen}</div>`;
  }
  function vertiefungHtml(key, v, beispielTitel, beispiel) {
    zustand.stoff[key] = v;
    return `<h4>Die Grundidee</h4><div class="fliess"><p>${text(v.idee)}</p></div>
      ${v.zitat && !v.titel ? `<blockquote>${text(v.zitat)}<footer>${text(v.quelle)}</footer></blockquote>` : ""}
      <h4>${beispielTitel}</h4>${beispiel}
      ${denkenHtml(key)}`;
  }
  const szenenHtml = (v) => `<ul class="punkte">${v.szenen.map((x) => `<li>${text(x)}</li>`).join("")}</ul>`;
  const filmStoff = (f) => `film:${zustand.links[f.id] ? f.id : f.alias}`;

  // Alle Thesen mit Denker und Herkunft, damit Profil und Wiederbegegnung sie finden.
  function thesenBauen(impulse) {
    zustand.thesen = {};
    for (const [id, v] of Object.entries(zustand.links)) {
      const f = zustand.nachId[id];
      if (v.these && f) zustand.thesen[`film:${id}`] = { these: v.these, d: v.d, film: f.id, titel: f.titel };
    }
    for (const e of impulse) if (e.these) zustand.thesen[`impuls:${e.d}|${e.titel}`] = { these: e.these, d: e.d, impuls: `${e.d}|${e.titel}`, titel: e.titel };
  }
  const jahrText = (y) => (y < 0 ? `${-y} v. Chr.` : `${y}`);
  function vorZeit(iso) {
    const tage = Math.floor((Date.now() - new Date(iso)) / 864e5);
    if (tage < 1) return "heute";
    if (tage < 2) return "gestern";
    if (tage < 14) return `vor ${tage} Tagen`;
    if (tage < 60) return `vor ${Math.round(tage / 7)} Wochen`;
    if (tage < 365) return `vor ${Math.round(tage / 30)} Monaten`;
    const j = Math.round(tage / 365);
    return `vor ${j} ${j === 1 ? "Jahr" : "Jahren"}`;
  }
  const WAHL = { ja: "Stimme zu", nein: "Stimme nicht zu", offen: "Unsicher" };
  // Stellungnahmen je Denker: { d: { ja, nein, offen, n } }
  function stellungenJeDenker() {
    const z = {};
    for (const [k, v] of Object.entries(zustand.denken)) {
      const th = zustand.thesen[k];
      if (!v.s || !th) continue;
      const e = (z[th.d] ??= { ja: 0, nein: 0, offen: 0, n: 0 });
      e[v.s]++; e.n++;
    }
    return z;
  }
  const balken = (e) => `<span class="balken" aria-hidden="true">
      <span class="b-ja" style="flex:${e.ja}"></span><span class="b-offen" style="flex:${e.offen}"></span><span class="b-nein" style="flex:${e.nein}"></span></span>`;

  function denkerAbschnitt(f) {
    const v = linkVon(f);
    if (!v) {
      const an = aufWunsch(f);
      return `<h3>Denker</h3>
        <p class="kasten">${an
          ? "Steht auf deiner Wunschliste. Die Liste findest du im Bereich Denker."
          : "Zu diesem Film gibt es noch keine philosophische Verknüpfung."}</p>
        <button class="knopf" data-wunsch="${f.id}">${an ? "Von der Wunschliste nehmen" : "Denker anfragen"}</button>`;
    }
    const d = zustand.denker[v.d];
    return `<h3>Denker</h3>
      <button class="denker-kopf" data-denker="${v.d}">
        <span class="denker-name">${text(d.name)}</span>
        <span class="leise">${text(v.begriff)}</span>
      </button>
      ${v.idee ? vertiefungHtml(filmStoff(f), v, "Im Film", szenenHtml(v))
      : `<div class="fliess">${absaetze(v.text)}</div>
        ${v.zitat ? `<blockquote>${text(v.zitat)}<footer>${text(v.quelle)}</footer></blockquote>` : ""}`}
      ${v.lesen ? `<p class="lesen"><span>Zum Weiterlesen</span>${text(v.lesen)}</p>` : ""}`;
  }

  function filmOeffnen(id) {
    const f = zustand.nachId[id];
    if (!f) return;
    const eintraege = f.gesehen.length
      ? `<h3>Tagebuch</h3><ul>${[...f.gesehen]
          .reverse()
          .map((g) => `<li><span>${datum(g.datum)}${g.wieder ? " · erneut gesehen" : ""}</span><span class="sterne">${sterne(g.wertung)}</span></li>`)
          .join("")}</ul>`
      : "";
    blattZeigen(`
      <h2 id="blatt-titel">${text(f.titel)}</h2>
      <p class="leise">${f.jahr ?? ""}${f.liebling != null ? ` · Platz ${f.liebling} deiner Lieblingsfilme` : ""}${f.herz ? " · ♥" : ""}</p>
      <p class="sterne">${sterne(f.wertung) || '<span class="leise">Ohne Wertung</span>'}</p>
      ${denkerAbschnitt(f)}
      ${notizenAbschnitt("film", f.id)}
      ${f.kritik ? `<h3>Deine Kritik</h3><blockquote>${text(f.kritik)}</blockquote>` : ""}
      ${eintraege}
      <a class="knopf" href="${f.url}" target="_blank" rel="noopener">Auf Letterboxd öffnen</a>`);
    $("#blatt").dataset.film = id;
  }

  const filmeVon = (denkerId) =>
    zustand.filme.filter((f) => linkVon(f)?.d === denkerId).sort(ordnung.wertung);

  function denkerOeffnen(id) {
    const d = zustand.denker[id];
    if (!d) return;
    blattZeigen(`
      <h2 id="blatt-titel">${text(d.name)}</h2>
      <p class="leise">${text(d.daten)}${zustand.zeit.denker[id] ? ` · ${text(zustand.zeit.denker[id].richtung)}` : ""}</p>
      <div class="fliess"><p>${text(d.kurz)}</p></div>
      ${portraetHtml(id) || `<p class="lesen"><span>Zum Einstieg</span>${text(d.werk)}</p>`}
      ${gespraechHtml(id)}
      ${(() => {
        const e = stellungenJeDenker()[id];
        return e ? `<h3>Deine Stellungnahmen</h3>
          <p class="leise">${e.n} ${e.n === 1 ? "These" : "Thesen"}: ${e.ja} zugestimmt, ${e.nein} widersprochen, ${e.offen} unsicher</p>${balken(e)}` : "";
      })()}
      ${filmeVon(id).length ? `<h3>Deine Filme dazu</h3>
      <ul class="liste eng">${filmeVon(id)
        .map((f) => `<li><button class="film" data-id="${f.id}">
          <span class="titel">${text(f.titel)}<span class="jahr">${f.jahr ?? ""}</span></span>
          <span class="sterne">${sterne(f.wertung)}</span>
          <span class="unten">${text(linkVon(f).begriff)}</span></button></li>`)
        .join("")}</ul>` : ""}
      ${notizenAbschnitt("denker", id)}`);
    delete $("#blatt").dataset.film;
  }

  // ---- Porträts: Denker kennenlernen ----
  const GELESEN_SCHLUESSEL = "filmdenker.gelesen";
  function gelesenLaden() {
    try { zustand.gelesen = JSON.parse(localStorage.getItem(GELESEN_SCHLUESSEL)) || {}; } catch { zustand.gelesen = {}; }
  }
  function gelesenSichern() {
    try { localStorage.setItem(GELESEN_SCHLUESSEL, JSON.stringify(zustand.gelesen)); } catch { /* gilt dann nur bis zum Schließen */ }
  }
  function gelesenUmschalten(id) {
    if (zustand.gelesen[id]) delete zustand.gelesen[id];
    else zustand.gelesen[id] = new Date().toISOString();
    gelesenSichern();
    denkerZeichnen();
    const knopf = document.querySelector(`#blatt [data-gelesen="${id}"]`);
    if (knopf) knopf.outerHTML = gelesenKnopf(id);
  }
  const gelesenKnopf = (id) => zustand.gelesen[id]
    ? `<button class="knopf gelesen an" data-gelesen="${id}">✓ Gelesen · ${zeit(zustand.gelesen[id])}</button>`
    : `<button class="knopf gelesen" data-gelesen="${id}">Als gelesen markieren</button>`;
  function portraetHtml(id) {
    const p = zustand.portraets[id];
    if (!p) return "";
    return `<div class="portraet">
      <h4>Leben</h4><div class="fliess"><p>${text(p.leben)}</p></div>
      <h4>Drei Gedanken</h4>
      <ol class="gedanken">${p.gedanken.map((g) => `<li><strong>${text(g.titel)}</strong><p>${text(g.text)}</p></li>`).join("")}</ol>
      <h4>Begriffe</h4>
      <dl class="begriffe">${p.begriffe.map((b) => `<dt>${text(b.wort)}</dt><dd>${text(b.text)}</dd>`).join("")}</dl>
      <h4>Wo anfangen</h4>
      <ul class="punkte">${p.lesen.map((l) => `<li><strong>${text(l.titel)}</strong>: ${text(l.warum)}</li>`).join("")}</ul>
      <div class="frage"><span>Eine Frage an dich</span>${text(p.frage)}</div>
      ${gelesenKnopf(id)}
    </div>`;
  }
  function portraetsHtml() {
    const z = zustand.zeit.denker;
    const ids = Object.keys(zustand.portraets).filter((id) => zustand.denker[id])
      .sort((a, b) => (z[a]?.von ?? 9999) - (z[b]?.von ?? 9999));
    if (!ids.length) return `<p class="leise rand">Die Porträts werden gerade geschrieben.</p>`;
    const n = ids.filter((id) => zustand.gelesen[id]).length;
    const naechster = ids.find((id) => !zustand.gelesen[id]);
    const zeile = (id) => {
      const d = zustand.denker[id];
      return `<li><button class="film" data-denker="${id}">
        <span class="titel">${text(d.name)}</span>
        <span class="leise">${zustand.gelesen[id] ? '<span class="marke">✓</span>' : ""}</span>
        <span class="unten">${text(d.daten)}${z[id] ? ` · ${text(z[id].richtung)}` : ""}</span></button></li>`;
    };
    return `<div class="block">
        <p class="leise">${n} von ${ids.length} Porträts gelesen</p>
        <span class="balken" aria-hidden="true"><span class="b-ja" style="flex:${n}"></span><span style="flex:${ids.length - n}"></span></span>
        ${naechster ? `<button class="als-naechstes" data-denker="${naechster}">
          <span class="art">${n ? "Als Nächstes" : "Fang hier an"}</span>
          <span class="titel">${text(zustand.denker[naechster].name)}</span>
          <span class="leise">${text(zustand.denker[naechster].kurz)}</span></button>` : `<p class="fliess">Du hast alle Porträts gelesen.</p>`}
        <button class="knopf" data-glossar>Alle Begriffe von A bis Z</button>
      </div>
      <p class="leise rand">In der Reihenfolge der Geschichte, von Laotse bis heute</p>
      <ul class="liste">${ids.map(zeile).join("")}</ul>`;
  }
  function glossarOeffnen() {
    const alle = Object.entries(zustand.portraets).filter(([id]) => zustand.denker[id])
      .flatMap(([id, p]) => p.begriffe.map((b) => ({ ...b, id })))
      .sort((a, b) => a.wort.localeCompare(b.wort, "de"));
    blattZeigen(`<h2 id="blatt-titel">Begriffe</h2>
      <p class="leise">${alle.length} Begriffe aus den Porträts. Tippe auf den Namen, um zum Denker zu kommen.</p>
      <dl class="begriffe glossar">${alle.map((b) => `<dt>${text(b.wort)}</dt><dd>${text(b.text)} <button class="verweis" data-denker="${b.id}">${text(zustand.denker[b.id].name)}</button></dd>`).join("")}</dl>`);
    delete $("#blatt").dataset.film;
  }

  // Wer antwortet auf wen: aus dem Zeitstrahl, in beide Richtungen.
  function gespraechHtml(id) {
    const z = zustand.zeit.denker;
    const auf = (z[id]?.bezug || []).filter(([x]) => zustand.denker[x]);
    const von = Object.entries(z).flatMap(([x, e]) => e.bezug.filter(([y]) => y === id).map(([, wie]) => [x, wie])).filter(([x]) => zustand.denker[x]);
    if (!auf.length && !von.length) return "";
    const zeile = ([x, wie]) => `<li><button class="denker-kopf klein" data-denker="${x}"><span class="denker-name">${text(zustand.denker[x].name)}</span><span class="leise">${text(wie)}</span></button></li>`;
    return `<h3>Im Gespräch</h3>
      ${auf.length ? `<p class="leise unter">Antwortet auf</p><ul class="gespraech">${auf.map(zeile).join("")}</ul>` : ""}
      ${von.length ? `<p class="leise unter">Wird aufgegriffen von</p><ul class="gespraech">${von.map(zeile).join("")}</ul>` : ""}`;
  }

  function zeitstrahlHtml() {
    const z = zustand.zeit;
    const gruppen = [...z.epochen.map((name) => ({ name, ids: [] })), { name: "Weitere", ids: [] }];
    for (const id of Object.keys(zustand.denker)) gruppen[z.denker[id] ? z.denker[id].epoche : gruppen.length - 1].ids.push(id);
    const von = (id) => z.denker[id]?.von ?? 9999;
    return `<div class="zeitstrahl">${gruppen.filter((g) => g.ids.length).map((g) => {
      g.ids.sort((x, y) => von(x) - von(y));
      const jahre = g.ids.map((id) => z.denker[id]).filter(Boolean);
      // Ohne Todesjahr: bei Lebenden „heute“, bei legendären Gestalten wie Laotse zählt das Geburtsjahr.
      const ende = (e) => e.bis ?? (e.von > 1900 ? Infinity : e.von);
      const bis = jahre.length ? Math.max(...jahre.map(ende)) : 0;
      const spanne = jahre.length ? `${jahrText(Math.min(...jahre.map((e) => e.von)))} bis ${bis === Infinity ? "heute" : jahrText(bis)}` : "";
      return `<h3 class="epoche">${text(g.name)}<span>${spanne}</span></h3>
        <ol class="strahl">${g.ids.map((id) => {
          const d = zustand.denker[id], e = z.denker[id], n = filmeVon(id).length;
          const auf = (e?.bezug || []).filter(([x]) => zustand.denker[x]);
          return `<li class="${n ? "" : "ohne"}">
            <button class="strahl-name" data-denker="${id}">
              <span class="titel">${text(d.name)}${zustand.gelesen[id] ? ' <span class="marke">✓</span>' : ""}</span>
              <span class="leise">${text(d.daten)}${e ? ` · ${text(e.richtung)}` : ""}${n ? ` · <span class="marke">${n} ${n === 1 ? "Film" : "Filme"}</span>` : ""}</span>
            </button>
            ${auf.length ? `<p class="antwort">antwortet auf ${auf.map(([x]) => `<button data-denker="${x}">${text(zustand.denker[x].name)}</button>`).join(", ")}</p>` : ""}
          </li>`;
        }).join("")}</ol>`;
    }).join("")}</div>`;
  }

  function listeHtml() {
    const liste = Object.entries(zustand.denker)
      .map(([id, d]) => ({ id, d, anzahl: filmeVon(id).length }))
      .filter((e) => e.anzahl)
      .sort((a, b) => b.anzahl - a.anzahl || a.d.name.localeCompare(b.d.name, "de"));
    const wunschFilme = zustand.wunsch.map((id) => zustand.nachId[id]).filter(Boolean);
    return `
      <p class="leise rand">${liste.length} Denker, verknüpft mit ${Object.keys(zustand.links).length} deiner Filme</p>
      <ul class="liste">${liste
        .map((e) => `<li><button class="film" data-denker="${e.id}">
          <span class="titel">${text(e.d.name)}</span>
          <span class="leise">${e.anzahl} ${e.anzahl === 1 ? "Film" : "Filme"}</span>
          <span class="unten">${text(e.d.daten)}</span></button></li>`)
        .join("")}</ul>
      <div class="block">
        <h2>Wunschliste</h2>
        ${wunschFilme.length
          ? `<p class="leise">Für diese Filme hast du eine Verknüpfung angefragt. Kopiere die Liste und schick sie Claude.</p>
             <ul class="liste eng">${wunschFilme
               .map((f) => `<li><button class="film" data-id="${f.id}"><span class="titel">${text(f.titel)}<span class="jahr">${f.jahr ?? ""}</span></span><span class="sterne">${sterne(f.wertung)}</span></button></li>`)
               .join("")}</ul>
             <button class="knopf" id="wunsch-kopieren">Liste kopieren</button>
             <p id="wunsch-meldung" class="leise" role="status"></p>`
          : `<p class="leise">Noch leer. Öffne einen Film ohne Verknüpfung und tippe auf „Denker anfragen“.</p>`}
      </div>`;
  }

  function profilHtml() {
    const eintraege = Object.entries(zustand.denken).filter(([k, v]) => v.s && zustand.thesen[k]);
    const summe = { ja: 0, nein: 0, offen: 0, n: eintraege.length };
    for (const [, v] of eintraege) summe[v.s]++;
    if (summe.n < 3) {
      return `<div class="block"><h2>Dein Denkerprofil</h2>
        <p class="leise">${summe.n ? `Bisher ${summe.n} ${summe.n === 1 ? "Stellungnahme" : "Stellungnahmen"}.` : "Noch keine Stellungnahmen."} Ab drei entsteht hier dein Profil.</p>
        <p class="fliess">Bei jedem Tagesimpuls und auf jeder Filmseite mit Denker steht eine These. Tippe dort auf „Stimme zu“, „Stimme nicht zu“ oder „Unsicher“. Daraus ergibt sich mit der Zeit, welchen Denkern du folgst und wem du widersprichst.</p></div>`;
    }
    const je = stellungenJeDenker();
    const mitWert = Object.entries(je).map(([d, e]) => ({ d, e, wert: (e.ja - e.nein) / e.n }));
    const mindest = mitWert.some((x) => x.e.n >= 2) ? 2 : 1;
    const zaehlbar = mitWert.filter((x) => x.e.n >= mindest);
    const zeile = (x) => `<li><button class="profil-zeile" data-denker="${x.d}">
        <span class="titel">${text(zustand.denker[x.d]?.name ?? x.d)}</span>
        <span class="leise">${x.e.ja} von ${x.e.n} zugestimmt${x.e.nein ? `, ${x.e.nein} widersprochen` : ""}${x.e.offen ? `, ${x.e.offen} unsicher` : ""}</span>
        ${balken(x.e)}</button></li>`;
    const folgen = zaehlbar.filter((x) => x.wert > 0).sort((a, b) => b.wert - a.wert || b.e.n - a.e.n).slice(0, 5);
    const gegen = zaehlbar.filter((x) => x.wert < 0).sort((a, b) => a.wert - b.wert || b.e.n - a.e.n).slice(0, 5);
    const offen = zaehlbar.filter((x) => x.e.offen / x.e.n >= 0.5).sort((a, b) => b.e.offen - a.e.offen).slice(0, 3);
    // Strömungen
    const str = {};
    for (const { d, e } of mitWert) {
      const r = zustand.zeit.denker[d]?.richtung;
      if (!r) continue;
      const s = (str[r] ??= { ja: 0, nein: 0, offen: 0, n: 0 });
      s.ja += e.ja; s.nein += e.nein; s.offen += e.offen; s.n += e.n;
    }
    const stroemungen = Object.entries(str).filter(([, e]) => e.n >= 2).map(([r, e]) => ({ r, e, wert: (e.ja - e.nein) / e.n })).sort((a, b) => b.wert - a.wert || b.e.n - a.e.n);
    // Verlauf nach Monaten
    const monate = {};
    for (const [, v] of eintraege) {
      const m = (v.t || "").slice(0, 7);
      if (!m) continue;
      const e = (monate[m] ??= { ja: 0, nein: 0, offen: 0, n: 0 });
      e[v.s]++; e.n++;
    }
    const monatName = (m) => new Date(`${m}-01T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    const geaendert = eintraege.filter(([, v]) => new Set((v.verlauf || []).map((x) => x.s)).size > 1);
    const thesenZeile = ([k, v]) => {
      const th = zustand.thesen[k];
      const ziel = th.film ? `data-id="${th.film}"` : `data-zum-impuls="${text(th.impuls)}"`;
      return `<li><button class="these-zeile" ${ziel}>
        <span class="wahl-marke w-${v.s}">${WAHL[v.s]}</span>
        <span class="these-text">${text(th.these)}</span>
        <span class="leise">${text(zustand.denker[th.d]?.name ?? th.d)} · ${text(th.titel)}</span></button></li>`;
    };
    const gruppe = (s, titel) => {
      const l = eintraege.filter(([, v]) => v.s === s).sort((a, b) => (b[1].t || "").localeCompare(a[1].t || ""));
      return l.length ? `<details class="thesen"><summary>${titel} (${l.length})</summary><ul>${l.map(thesenZeile).join("")}</ul></details>` : "";
    };
    return `<div class="block profil">
      <h2>Dein Denkerprofil</h2>
      <p class="leise">${summe.n} Stellungnahmen: ${summe.ja} zugestimmt, ${summe.nein} widersprochen, ${summe.offen} unsicher</p>
      ${balken(summe)}
      <p class="leise legende"><span class="b-ja"></span>zugestimmt <span class="b-offen"></span>unsicher <span class="b-nein"></span>widersprochen</p>
      ${folgen.length ? `<h3>Wem du folgst</h3><ul class="profil-liste">${folgen.map(zeile).join("")}</ul>` : ""}
      ${gegen.length ? `<h3>Wem du widersprichst</h3><ul class="profil-liste">${gegen.map(zeile).join("")}</ul>` : ""}
      ${offen.length ? `<h3>Wo du unsicher bist</h3><ul class="profil-liste">${offen.map(zeile).join("")}</ul>` : ""}
      ${stroemungen.length ? `<h3>Strömungen</h3><ul class="profil-liste">${stroemungen.map((x) => `<li><div class="profil-zeile">
          <span class="titel">${text(x.r)}</span><span class="leise">${x.e.ja} von ${x.e.n} zugestimmt</span>${balken(x.e)}</div></li>`).join("")}</ul>` : ""}
      ${Object.keys(monate).length > 1 ? `<h3>Im Lauf der Zeit</h3><ul class="profil-liste">${Object.entries(monate).sort().map(([m, e]) => `<li><div class="profil-zeile">
          <span class="titel">${monatName(m)}</span><span class="leise">${e.n} Stellungnahmen</span>${balken(e)}</div></li>`).join("")}</ul>` : ""}
      ${geaendert.length ? `<h3>Meinung geändert</h3><ul class="profil-liste">${geaendert.map(([k, v]) => {
          const th = zustand.thesen[k];
          const weg = v.verlauf.map((x) => WAHL[x.s]).join(" → ");
          return `<li><div class="profil-zeile"><span class="these-text">${text(th.these)}</span><span class="leise">${weg}</span></div></li>`;
        }).join("")}</ul>` : ""}
      <h3>Alle deine Thesen</h3>
      ${gruppe("ja", "Zugestimmt")}${gruppe("nein", "Widersprochen")}${gruppe("offen", "Unsicher")}
      <p class="leise hinweis">Die Thesen geben meist die Position des Denkers wieder, aber nicht in jedem Fall. Das Profil ist eine grobe Richtung, kein Urteil.</p>
    </div>`;
  }

  function denkerZeichnen() {
    const a = zustand.denkerAnsicht;
    const knopf = (w, t) => `<button data-dansicht="${w}" class="${a === w ? "an" : ""}" aria-pressed="${a === w}">${t}</button>`;
    $("#ansicht-denker").innerHTML = `
      <div class="block"><h2>Denker</h2></div>
      <div class="segmente">${knopf("zeitstrahl", "Zeitstrahl")}${knopf("portraets", "Porträts")}${knopf("liste", "Liste")}${knopf("profil", "Profil")}</div>
      ${a === "zeitstrahl" ? zeitstrahlHtml() : a === "portraets" ? portraetsHtml() : a === "liste" ? listeHtml() : profilHtml()}`;
  }

  async function wunschKopieren() {
    const zeilen = zustand.wunsch.map((id) => zustand.nachId[id]).filter(Boolean).map((f) => `- ${f.titel} (${f.jahr ?? "?"}) [${f.id}]`);
    const inhalt = `Bitte Denker-Verknüpfungen für diese Filme ergänzen:\n${zeilen.join("\n")}`;
    let ok = false;
    try { await navigator.clipboard.writeText(inhalt); ok = true; } catch { ok = false; }
    $("#wunsch-meldung").textContent = ok ? "Kopiert." : "Kopieren nicht möglich. Bitte die Titel von Hand abschreiben.";
  }

  // Tagesimpuls: fester Wechsel aus geschriebenen Impulsen und Film-Verknüpfungen, ein Eintrag pro Kalendertag.
  const START = new Date(2026, 10, 10);
  const tagNummer = (versatz) => {
    const h = new Date();
    return Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - START) / 864e5) + versatz;
  };
  function vorratBauen(impulse) {
    const filme = Object.keys(zustand.links).filter((id) => zustand.nachId[id]).map((id) => ({ film: id }));
    const vorrat = [];
    for (let i = 0; i < Math.max(impulse.length, filme.length); i++) {
      if (impulse[i]) vorrat.push(impulse[i]);
      if (filme[i]) vorrat.push(filme[i]);
    }
    return vorrat;
  }
  function heuteZeichnen() {
    const n = zustand.vorrat.length;
    if (!n) return;
    const nr = tagNummer(zustand.versatz);
    const e = zustand.vorrat[((nr % n) + n) % n];
    const tag = new Date(START.getFullYear(), START.getMonth(), START.getDate() + nr);
    const kopf = `<div class="block tag">
        <button class="pfeil" data-tag="-1" aria-label="Vorheriger Tag">‹</button>
        <p class="leise">${zustand.versatz === 0 ? "Heute · " : ""}${tag.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</p>
        <button class="pfeil" data-tag="1" aria-label="Nächster Tag" ${zustand.versatz >= 0 ? "disabled" : ""}>›</button>
      </div>`;
    let inhalt;
    if (e.film) {
      const f = zustand.nachId[e.film];
      const v = linkVon(f);
      const d = zustand.denker[v.d];
      inhalt = `<p class="art">Aus deinen Filmen</p>
        <h2>${text(v.begriff)}</h2>
        <p class="leise">${text(d.name)} · ${text(f.titel)} (${f.jahr ?? ""})</p>
        ${v.idee ? vertiefungHtml(filmStoff(f), v, "Im Film", szenenHtml(v))
        : `<div class="fliess">${absaetze(v.text.split("\n\n")[0])}</div>
        ${v.zitat ? `<blockquote>${text(v.zitat)}<footer>${text(v.quelle)}</footer></blockquote>` : ""}`}
        <div class="knoepfe">
          <button class="knopf" data-id="${f.id}">Zum Film</button>
          <button class="knopf" data-denker="${v.d}">Über ${text(d.name)}</button>
        </div>`;
    } else {
      const d = zustand.denker[e.d];
      inhalt = `<p class="art">${e.zitat ? "Zitat" : "Gedanke"}</p>
        <h2>${text(e.titel)}</h2>
        <p class="leise">${text(d.name)} · ${text(d.daten)}</p>
        ${e.zitat ? `<blockquote class="gross">${text(e.zitat)}<footer>${text(e.quelle)}</footer></blockquote>` : ""}
        ${e.idee ? vertiefungHtml(`impuls:${e.d}|${e.titel}`, e, "Ein Beispiel", `<div class="fliess"><p>${text(e.beispiel)}</p></div>`)
        : `<div class="fliess">${absaetze(e.text)}</div>
        <div class="frage"><span>Für dein Notizbuch</span>${text(e.frage)}</div>`}
        <div class="knoepfe"><button class="knopf" data-denker="${e.d}">Über ${text(d.name)}</button></div>`;
    }
    const notizen = e.film ? notizenAbschnitt("film", e.film) : notizenAbschnitt("impuls", `${e.d}|${e.titel}`);
    const banner = rueckblickZeit() ? `<button class="rb-banner" data-rueckblick><span class="art">Jahresrückblick</span><span class="titel">Dein Jahr ${rueckblickJahr()} in Filmen und Gedanken</span></button>` : "";
    $("#ansicht-heute").innerHTML = `${banner}${kopf}<article class="impuls">${inhalt}<div class="impuls-notizen">${notizen}</div></article>${wiederHtml(nr)}`;
  }

  // Wiederbegegnung: jeden zweiten Tag eine ältere Notiz oder Stellungnahme zum erneuten Prüfen.
  function wiederHtml(nr) {
    const alt = (iso) => Date.now() - new Date(iso) >= 7 * 864e5;
    const kandidaten = [
      ...zustand.notizen.filter((n) => n.text?.trim() && alt(n.geaendert)).map((n) => ({ art: "notiz", t: n.geaendert, n })),
      ...Object.entries(zustand.denken)
        .filter(([k, v]) => v.s && v.t && zustand.thesen[k] && alt(v.t) && !(v.bestaetigt && !alt(v.bestaetigt)))
        .map(([k, v]) => ({ art: "stellung", t: v.t, k, v })),
    ].sort((a, b) => a.t.localeCompare(b.t));
    const meldung = zustand.wiederMeldung;
    if (meldung && meldung.nr === nr) {
      return `<section class="wieder"><p class="art">Wiederbegegnung</p><p class="fliess">${text(meldung.text)}</p></section>`;
    }
    if (!kandidaten.length || nr % 2) return "";
    const w = kandidaten[Math.floor(nr / 2) % kandidaten.length];
    if (w.art === "notiz") {
      const n = w.n;
      const kurz = n.text.length > 280 ? `${n.text.slice(0, 280)}…` : n.text;
      return `<section class="wieder">
        <p class="art">Wiederbegegnung</p>
        <p class="leise">${vorZeit(n.geaendert)} · ${text(bezugText(n.bezug))}</p>
        <blockquote>${text(kurz)}</blockquote>
        <p class="frage-zeile">Siehst du das heute noch so?</p>
        <div class="knoepfe">
          <button class="knopf" data-notiz="${n.id}">Notiz öffnen</button>
          <button class="knopf" data-neu="${n.bezug.art}" data-neu-id="${text(n.bezug.id ?? "")}">Etwas ergänzen</button>
        </div></section>`;
    }
    const th = zustand.thesen[w.k];
    const verb = { ja: "zugestimmt", nein: "widersprochen", offen: "gegenüber warst du unsicher" }[w.v.s];
    const satz = w.v.s === "offen" ? `Der These „${th.these}“ gegenüber warst du unsicher.` : `Du hast der These „${th.these}“ ${verb}.`;
    const knopf = (s) => `<button class="knopf wahl${w.v.s === s ? " an" : ""}" data-wieder="${text(w.k)}" data-wahl="${s}" data-nr="${nr}">${WAHL[s]}</button>`;
    return `<section class="wieder">
      <p class="art">Wiederbegegnung</p>
      <p class="leise">${vorZeit(w.v.t)} · ${text(zustand.denker[th.d]?.name ?? "")} · ${text(th.titel)}</p>
      <p class="fliess">${text(satz)}</p>
      <p class="frage-zeile">Und heute?</p>
      <div class="wahlen">${knopf("ja")}${knopf("nein")}${knopf("offen")}</div></section>`;
  }
  function wiederAntworten(k, wahl, nr) {
    const alt = zustand.denken[k]?.s;
    if (wahl === alt) {
      zustand.denken[k].bestaetigt = new Date().toISOString();
      denkenSichern();
      zustand.wiederMeldung = { nr, text: "Notiert: Du bleibst bei deiner Meinung." };
    } else {
      denkenSetzen(k, { s: wahl });
      zustand.wiederMeldung = { nr, text: `Notiert: früher „${WAHL[alt]}“, heute „${WAHL[wahl]}“. Im Profil unter „Meinung geändert“.` };
    }
    heuteZeichnen();
  }
  // Springt auf der Heute-Seite zu dem Tag, an dem dieser Impuls zuletzt dran war.
  function zumImpuls(schluessel) {
    const n = zustand.vorrat.length;
    const idx = zustand.vorrat.findIndex((e) => !e.film && `${e.d}|${e.titel}` === schluessel);
    if (idx < 0) return;
    const heute = tagNummer(0);
    zustand.versatz = -((((heute - idx) % n) + n) % n);
    heuteZeichnen();
    ansichtZeigen("heute");
  }

  // ---- Watchlist: Was schaue ich als Nächstes? ----
  function watchlistZeichnen() {
    const W = zustand.watchlist, wl = zustand.wl;
    const q = normal(zustand.suche.trim());
    // Welche Filme auf der Watchlist stehen, kommt aus dem letzten Export; watchlist.json liefert nur die Beschreibungen.
    const alle = zustand.merkliste.map((m) => {
      const k = aliasVon(m.titel, m.jahr);
      return [k, W.filme[k] ?? { titel: m.titel, jahr: m.jahr, url: m.url, themen: [], stimmung: "", warum: "Neu auf deiner Watchlist, noch ohne Beschreibung." }];
    });
    const offen = alle.filter(([k]) => !zustand.nachId[k]);
    const gesehen = alle.length - offen.length;
    const je = stellungenJeDenker();
    // Passung: Denker, denen du folgst, gelesene Porträts und verwandte Filme, die du hoch bewertet hast.
    const passung = (e) => {
      let p = 0;
      const st = e.d && je[e.d];
      if (st) p += (st.ja - st.nein) / st.n * 2;
      if (e.d && zustand.gelesen[e.d]) p += 0.5;
      const f = e.wie && zustand.nachId[e.wie];
      if (f?.wertung) p += (f.wertung - 3.5);
      if (f?.liebling != null) p += 1;
      return p;
    };
    let liste = offen
      .filter(([, e]) => !wl.thema || e.themen.includes(wl.thema))
      .filter(([, e]) => !wl.stimmung || e.stimmung === wl.stimmung)
      .filter(([, e]) => !q || normal(e.titel).includes(q))
      .map(([k, e]) => ({ k, e, p: passung(e) }))
      .sort((a, b) => b.p - a.p || a.e.titel.localeCompare(b.e.titel, "de"));
    if (wl.zufall) {
      const z = liste.find((x) => x.k === wl.zufall);
      if (z) liste = [z, ...liste.filter((x) => x !== z)];
    }
    const chip = (art, wert, text_) => `<button class="chip${wl[art] === wert ? " an" : ""}" data-wl-${art}="${wert}">${text_}</button>`;
    const genutzt = new Set(offen.flatMap(([, e]) => e.themen));
    const karte = ({ k, e }) => {
      const d = e.d && zustand.denker[e.d];
      const wie = e.wie && zustand.nachId[e.wie];
      const st = e.d && je[e.d];
      const grund = st && st.ja > st.nein ? `Du stimmst ${d.name} meist zu` : "";
      return `<article class="wl${wl.zufall === k ? " zufall" : ""}">
        ${wl.zufall === k ? '<p class="art">Heute vielleicht</p>' : ""}
        <h3>${text(e.titel)}<span class="jahr">${e.jahr ?? ""}</span></h3>
        <p class="leise">${{ leicht: "Leicht", mittel: "Mittel", schwer: "Schwer" }[e.stimmung] ?? ""}${e.themen.filter((t) => t !== "leicht").map((t) => ` · ${text(W.themen[t])}`).join("")}${grund ? ` · <span class="marke">${text(grund)}</span>` : ""}</p>
        <p class="fliess">${text(e.warum)}</p>
        <div class="knoepfe">
          ${d ? `<button class="knopf" data-denker="${e.d}">${text(d.name)}</button>` : ""}
          ${wie ? `<button class="knopf" data-id="${wie.id}">Wie ${text(wie.titel)}</button>` : ""}
          <a class="knopf" href="${e.url}" target="_blank" rel="noopener">Letterboxd</a>
        </div>
      </article>`;
    };
    $("#watchlist").innerHTML = `
      <div class="block">
        <h2>Was schaue ich als Nächstes?</h2>
        <p class="leise">${offen.length} Filme auf deiner Watchlist${gesehen ? ` (${gesehen} inzwischen gesehen und ausgeblendet)` : ""}. Stand: Letterboxd-Export${exportDatum() ? ` vom ${exportDatum()}` : ""}.</p>
        <p class="unter leise">Wonach ist dir?</p>
        <div class="chips umbruch">${chip("thema", "", "Egal")}${Object.entries(W.themen).filter(([t]) => genutzt.has(t)).map(([t, n]) => chip("thema", t, text(n))).join("")}</div>
        <p class="unter leise">Wie schwer darf es sein?</p>
        <div class="chips umbruch">${chip("stimmung", "", "Egal")}${chip("stimmung", "leicht", "Leicht")}${chip("stimmung", "mittel", "Mittel")}${chip("stimmung", "schwer", "Schwer")}</div>
        <button class="knopf haupt" data-wl-zufall ${liste.length ? "" : "disabled"}>Überrasch mich</button>
      </div>
      ${liste.length ? `<div class="wl-liste">${liste.map(karte).join("")}</div>` : `<p class="leise mitte">Kein Film passt zu dieser Auswahl.</p>`}
      <p class="leise rand">Oben stehen Filme, die zu deinem Profil, deinen gelesenen Porträts und deinen hoch bewerteten Filmen passen.</p>`;
  }
  // Der Exportordner heißt z. B. letterboxd-peterhentai-2026-12-02-12-15-utc.
  const exportDatum = () => { const m = zustand.stand.match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}.${m[1]}` : ""; };
  function wlWaehlen(art, wert) {
    zustand.wl[art] = zustand.wl[art] === wert ? "" : wert;
    zustand.wl.zufall = null;
    watchlistZeichnen();
  }
  function wlZufall() {
    const karten = [...document.querySelectorAll("#watchlist .wl h3")];
    const offen = zustand.merkliste.map((m) => [aliasVon(m.titel, m.jahr), zustand.watchlist.filme[aliasVon(m.titel, m.jahr)] ?? { themen: [] }]).filter(([k, e]) => !zustand.nachId[k]
      && (!zustand.wl.thema || e.themen.includes(zustand.wl.thema)) && (!zustand.wl.stimmung || e.stimmung === zustand.wl.stimmung));
    if (!offen.length || !karten.length) return;
    let wahl;
    do { wahl = offen[Math.floor(Math.random() * offen.length)][0]; } while (offen.length > 1 && wahl === zustand.wl.zufall);
    zustand.wl.zufall = wahl;
    watchlistZeichnen();
    $("#watchlist .wl-liste")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---- Jahresrückblick ----
  const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  // Im Dezember das laufende Jahr, im Januar das vergangene.
  const rueckblickJahr = () => { const h = new Date(); return h.getMonth() === 0 ? h.getFullYear() - 1 : h.getFullYear(); };
  const rueckblickZeit = () => [0, 11].includes(new Date().getMonth());
  function rueckblickDaten(J) {
    const jahr = String(J);
    // Tage mit mehr als zehn Einträgen sind fast sicher Nachträge älterer Filme und zählen nicht mit.
    const NACHTRAG = 10;
    const echteEintraege = (j) => {
      const alle = zustand.filme.flatMap((f) => f.gesehen.filter((g) => g.datum.startsWith(j)).map((g) => ({ f, g })));
      const proTag = {};
      for (const e of alle) proTag[e.g.datum] = (proTag[e.g.datum] || 0) + 1;
      const nachtraege = Object.entries(proTag).filter(([, n]) => n > NACHTRAG).sort();
      return { E: alle.filter((e) => proTag[e.g.datum] <= NACHTRAG), nachtraege };
    };
    const { E, nachtraege } = echteEintraege(jahr);
    const vorjahr = echteEintraege(String(J - 1)).E.length;
    const filme = [...new Set(E.map((e) => e.f))];
    const erstmals = E.filter((e) => !e.g.wieder && e.f.gesehen[0].datum === e.g.datum).length;
    const monate = Array(12).fill(0);
    for (const e of E) monate[+e.g.datum.slice(5, 7) - 1]++;
    const tage = {};
    for (const e of E) tage[e.g.datum] = (tage[e.g.datum] || 0) + 1;
    const tageSortiert = Object.keys(tage).sort();
    let serie = 0, lauf = 0, vorher = null;
    for (const t of tageSortiert) {
      lauf = vorher && (new Date(t) - new Date(vorher)) === 864e5 ? lauf + 1 : 1;
      serie = Math.max(serie, lauf); vorher = t;
    }
    const vollsterTag = Object.entries(tage).sort((a, b) => b[1] - a[1])[0];
    const wertungen = E.map((e) => e.g.wertung).filter((w) => w != null);
    const verteilung = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((w) => wertungen.filter((x) => x === w).length);
    const besteWertung = (f) => Math.max(...E.filter((e) => e.f === f).map((e) => e.g.wertung ?? f.wertung ?? 0));
    const top = [...filme].sort((a, b) => besteWertung(b) - besteWertung(a) || (a.liebling ?? 99) - (b.liebling ?? 99) || b.zuletzt.localeCompare(a.zuletzt)).slice(0, 5);
    const jahrzehnte = {};
    for (const f of filme) if (f.jahr) jahrzehnte[Math.floor(f.jahr / 10) * 10] = (jahrzehnte[Math.floor(f.jahr / 10) * 10] || 0) + 1;
    const aeltester = filme.filter((f) => f.jahr).sort((a, b) => a.jahr - b.jahr)[0];
    const denkerZahl = {};
    for (const f of filme) { const v = linkVon(f); if (v) denkerZahl[v.d] = (denkerZahl[v.d] || 0) + 1; }
    const regie = (liste) => filme.filter((f) => liste.includes(f.alias) || liste.includes(f.id));
    const imJahr = (iso) => (iso || "").startsWith(jahr);
    const stellungen = Object.entries(zustand.denken).filter(([k, v]) => v.s && imJahr(v.t) && zustand.thesen[k]);
    const notizen = zustand.notizen.filter((n) => imJahr(n.erstellt ?? n.geaendert));
    const laengste = [...notizen].filter((n) => n.text?.trim()).sort((a, b) => b.text.length - a.text.length)[0];
    return {
      J, E, nachtraege, vorjahr, filme, erstmals, monate, serie, vollsterTag, wertungen, verteilung, top, besteWertung, jahrzehnte, aeltester,
      denker: Object.entries(denkerZahl).sort((a, b) => b[1] - a[1]).slice(0, 3),
      bergman: regie(zustand.regie.bergman), tarkowski: regie(zustand.regie.tarkowski),
      stellungen, je: stellungenJeDenker(), gelesen: Object.values(zustand.gelesen).filter(imJahr).length, notizen, laengste,
    };
  }
  function rueckblickOeffnen() {
    const r = rueckblickDaten(rueckblickJahr());
    const seiten = [];
    const seite = (art, inhalt) => seiten.push(`<section class="rb-seite"><p class="rb-art">${art}</p>${inhalt}</section>`);
    const zahl = (n) => n.toLocaleString("de-DE");
    seite(`Dein Jahr ${r.J}`, `<h2 class="rb-gross">${zahl(r.E.length)}</h2><p class="rb-unter">Filme hast du ${r.J} ins Tagebuch geschrieben.</p>
      <p class="fliess">${zahl(r.erstmals)} davon zum ersten Mal, ${zahl(r.E.length - r.erstmals)} wiedergesehen. ${r.vorjahr ? `Im Jahr davor waren es ${zahl(r.vorjahr)}.` : ""}</p>
      ${r.nachtraege.length ? `<p class="leise">Nicht mitgezählt: ${r.nachtraege.map(([d, n]) => `${n} Einträge vom ${datum(d)}`).join(", ")}. Das waren wohl Nachträge älterer Filme. Tage mit mehr als zehn Einträgen lasse ich auch beim Vorjahr weg.</p>` : ""}
      ${rueckblickZeit() && new Date().getMonth() === 11 ? `<p class="leise">Stand heute; bis Silvester zählt jeder neue Eintrag mit.</p>` : ""}
      <p class="leise rb-hinweis">Wische nach links.</p>`);
    const maxM = Math.max(...r.monate, 1), besterM = r.monate.indexOf(Math.max(...r.monate));
    seite("Dein Kalender", `<h2>${MONATE[besterM]}</h2><p class="rb-unter">war dein Kinomonat: ${r.monate[besterM]} Filme.</p>
      <div class="rb-saeulen">${r.monate.map((n, i) => `<div><span style="height:${Math.round(n / maxM * 100)}%"></span><small>${MONATE[i].slice(0, 1)}</small></div>`).join("")}</div>
      <p class="fliess">${r.serie > 1 ? `Deine längste Serie: ${r.serie} Tage hintereinander mit mindestens einem Film.` : ""}${r.vollsterTag && r.vollsterTag[1] > 1 ? ` Am ${datum(r.vollsterTag[0])} waren es sogar ${r.vollsterTag[1]} an einem Tag.` : ""}</p>`);
    if (r.wertungen.length) {
      const schnitt = r.wertungen.reduce((a, b) => a + b, 0) / r.wertungen.length, maxV = Math.max(...r.verteilung, 1);
      seite("Deine Sterne", `<h2 class="rb-gross">${schnitt.toLocaleString("de-DE", { maximumFractionDigits: 1 })}</h2><p class="rb-unter">Sterne im Schnitt, ${r.verteilung[9]} Mal volle fünf.</p>
        <div class="rb-saeulen sterne-saeulen">${r.verteilung.map((n, i) => `<div><span style="height:${Math.round(n / maxV * 100)}%"></span><small>${i % 2 ? (i + 1) / 2 : ""}</small></div>`).join("")}</div>`);
    }
    seite("Das Beste des Jahres", `<h2>Deine fünf</h2><ol class="rb-liste">${r.top.map((f) => {
      const v = linkVon(f);
      return `<li><button data-id="${f.id}" data-rb-zu><span class="titel">${text(f.titel)} <span class="jahr">${f.jahr ?? ""}</span></span>
        <span class="leise">${sterne(r.besteWertung(f))}${v ? ` · ${text(zustand.denker[v.d]?.name ?? "")}` : ""}</span></button></li>`;
    }).join("")}</ol>`);
    const dekaden = Object.entries(r.jahrzehnte).sort((a, b) => b[1] - a[1]);
    if (dekaden.length) seite("Zeitreise", `<h2>Die ${dekaden[0][0]}er</h2><p class="rb-unter">sind dein Jahrzehnt: ${dekaden[0][1]} Filme daraus.</p>
      ${r.aeltester ? `<p class="fliess">Am weitesten zurück ging es mit „${text(r.aeltester.titel)}“ aus dem Jahr ${r.aeltester.jahr}.</p>` : ""}
      <p class="leise">${dekaden.slice(1, 5).map(([d, n]) => `${d}er: ${n}`).join(" · ")}</p>`);
    if (r.bergman.length || r.tarkowski.length) seite("Deine Regisseure", `<h2>${r.bergman.length} × Bergman<br>${r.tarkowski.length} × Tarkowski</h2>
      <p class="fliess">${[...r.bergman, ...r.tarkowski].map((f) => text(f.titel)).join(", ")}.</p>`);
    if (r.denker.length) {
      const [d0, n0] = r.denker[0];
      seite("Dein Denker des Jahres", `<h2>${text(zustand.denker[d0]?.name ?? d0)}</h2><p class="rb-unter">ist dir in ${n0} ${n0 === 1 ? "Film" : "Filmen"} begegnet.</p>
        ${r.denker.length > 1 ? `<p class="fliess">Danach: ${r.denker.slice(1).map(([d, n]) => `${text(zustand.denker[d]?.name ?? d)} (${n})`).join(", ")}.</p>` : ""}
        <button class="knopf" data-denker="${d0}" data-rb-zu>Porträt lesen</button>`);
    }
    const ja = r.stellungen.filter(([, v]) => v.s === "ja").length, nein = r.stellungen.filter(([, v]) => v.s === "nein").length;
    if (r.stellungen.length || r.notizen.length || r.gelesen) {
      const folge = Object.entries(r.je).filter(([, e]) => e.n >= 2).sort((a, b) => (b[1].ja - b[1].nein) / b[1].n - (a[1].ja - a[1].nein) / a[1].n)[0];
      seite("Selbst gedacht", `<h2>${r.stellungen.length} Stellungnahmen</h2><p class="rb-unter">${ja} Mal zugestimmt, ${nein} Mal widersprochen.</p>
        <p class="fliess">${folge && folge[1].ja > folge[1].nein ? `Am ehesten folgst du ${text(zustand.denker[folge[0]]?.name ?? "")}. ` : ""}${r.notizen.length ? `Du hast ${r.notizen.length} ${r.notizen.length === 1 ? "Notiz" : "Notizen"} geschrieben.` : "Notizen hast du noch keine geschrieben."}${r.gelesen ? ` Gelesen hast du ${r.gelesen} ${r.gelesen === 1 ? "Porträt" : "Porträts"}.` : ""}</p>
        ${r.laengste ? `<blockquote>${text(r.laengste.text.length > 260 ? `${r.laengste.text.slice(0, 260)}…` : r.laengste.text)}</blockquote><p class="leise">Deine ausführlichste Notiz · ${text(bezugText(r.laengste.bezug))}</p>` : ""}`);
    }
    seite("Zum Schluss", `<h2>Würdest du dieses Filmjahr noch einmal genau so wollen?</h2>
      <p class="fliess">Nietzsches Probe: jeden Film noch einmal, in derselben Reihenfolge, auch die schlechten.</p>
      <button class="knopf haupt" data-neu="frei" data-neu-id="" data-rb-zu>Gedanken zum Jahr notieren</button>`);
    $("#rb-spur").innerHTML = seiten.join("");
    $("#rb-punkte").innerHTML = seiten.map((_, i) => `<span class="${i ? "" : "an"}"></span>`).join("");
    $("#rueckblick").hidden = false;
    $("#rb-spur").scrollLeft = 0;
    document.body.style.overflow = "hidden";
  }
  function rueckblickSchliessen() {
    $("#rueckblick").hidden = true;
    document.body.style.overflow = "";
  }

  // ---- Live-Abgleich mit Letterboxd ----
  const FEED_SCHLUESSEL = "filmdenker.feed";
  // Der Feed enthält nur die letzten 50 Einträge. Alles, was je ankam, wird hier gesammelt, damit nichts herausfällt.
  const ARCHIV_SCHLUESSEL = "filmdenker.feedarchiv";
  function archivLesen() {
    try { return JSON.parse(localStorage.getItem(ARCHIV_SCHLUESSEL)) || []; } catch { return []; }
  }
  function archivErgaenzen(eintraege) {
    const archiv = archivLesen();
    const schluessel = (e) => `${e.titel}|${e.jahr}|${e.datum}`;
    const da = new Map(archiv.map((e) => [schluessel(e), e]));
    for (const e of eintraege) if (e?.titel && e.datum) da.set(schluessel(e), e);
    const alle = [...da.values()];
    try { localStorage.setItem(ARCHIV_SCHLUESSEL, JSON.stringify(alle)); } catch { /* voll: dann bleibt es beim alten Stand */ }
    return alle;
  }
  let feedZuletzt = 0;
  function verzeichnen(f) {
    f.alias = aliasVon(f.titel, f.jahr);
    f.such = normal(`${f.titel} ${f.jahr ?? ""}`);
    zustand.nachId[f.id] = f;
    zustand.nachId[f.alias] ??= f;
  }
  // Trägt Feed-Einträge in die Filmliste ein. Mehrfaches Einarbeiten derselben Einträge ändert nichts.
  function feedEinarbeiten(eintraege) {
    let neu = 0;
    for (const e of [...eintraege].sort((a, b) => a.datum.localeCompare(b.datum))) {
      if (!e?.titel || !/^\d{4}-\d{2}-\d{2}$/.test(e.datum ?? "")) continue;
      let f = zustand.nachId[aliasVon(e.titel, e.jahr)];
      if (!f) {
        f = { id: aliasVon(e.titel, e.jahr), titel: e.titel, jahr: e.jahr ?? null, url: e.url || "https://letterboxd.com", eingetragen: e.datum,
              wertung: null, gesehen: [], liebling: null, herz: false, zuletzt: e.datum, neu: true };
        zustand.filme.push(f);
        verzeichnen(f);
      }
      if (!f.gesehen.some((g) => g.datum === e.datum)) {
        f.gesehen.push({ datum: e.datum, wertung: e.wertung ?? null, wieder: !!e.wieder });
        f.gesehen.sort((a, b) => a.datum.localeCompare(b.datum));
        neu++;
      }
      if (e.datum >= f.zuletzt) {
        f.zuletzt = e.datum;
        if (e.wertung != null) f.wertung = e.wertung;
        if (e.herz) f.herz = true;
      }
    }
    return neu;
  }
  function allesZeichnen() {
    berechnen();
    denkerZeichnen();
    heuteZeichnen();
    notizenZeichnen();
  }
  async function feedHolen() {
    const adresse = window.ZONE_FEED;
    const status = (t) => { $("#feed-status").textContent = t; };
    if (!adresse) return status("Stand des Exports. Der Live-Abgleich mit Letterboxd ist noch nicht eingerichtet.");
    if (Date.now() - feedZuletzt < 120000) return;
    feedZuletzt = Date.now();
    try {
      const antwort = await fetch(adresse);
      if (!antwort.ok) throw new Error(`Status ${antwort.status}`);
      const daten = await antwort.json();
      if (daten.fehler || !Array.isArray(daten.filme)) throw new Error(daten.fehler || "unerwartete Antwort");
      try { localStorage.setItem(FEED_SCHLUESSEL, JSON.stringify(daten)); } catch { /* dann eben ohne Zwischenspeicher */ }
      archivErgaenzen(daten.filme);
      const neu = feedEinarbeiten(daten.filme);
      if (neu) allesZeichnen();
      status(`Mit Letterboxd abgeglichen um ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`);
    } catch (fehler) {
      console.error(fehler);
      feedZuletzt = 0;
      status("Letterboxd gerade nicht erreichbar. Du siehst den zuletzt geladenen Stand.");
    }
  }

  // ---- Notizen ----
  const zeit = (iso) => new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  function bezugText(b) {
    if (b.art === "film") { const f = zustand.nachId[b.id]; return `Film · ${f ? `${f.titel} (${f.jahr ?? ""})` : b.id}`; }
    if (b.art === "denker") return `Denker · ${zustand.denker[b.id]?.name ?? b.id}`;
    if (b.art === "impuls") return `Tagesimpuls · ${b.id.split("|")[1] ?? b.id}`;
    return "Freie Notiz";
  }
  const notizenFuer = (art, id) =>
    zustand.notizen.filter((n) => n.bezug.art === art && (n.bezug.id === id || (art === "film" && gleicherFilm(n.bezug.id, id)))).sort((a, b) => b.geaendert.localeCompare(a.geaendert));
  const notizKarte = (n, mitBezug) => `<li><button class="notiz" data-notiz="${n.id}">
      <span class="leise">${mitBezug ? `${text(bezugText(n.bezug))} · ` : ""}${zeit(n.geaendert)}${n.fotos.length ? ` · ${n.fotos.length} ${n.fotos.length === 1 ? "Foto" : "Fotos"}` : ""}</span>
      ${n.text ? `<span class="notiz-text">${text(n.text.length > 220 ? `${n.text.slice(0, 220)}…` : n.text)}</span>` : ""}
      ${n.fotos.length ? `<span class="daumen">${n.fotos.slice(0, 4).map((u) => `<img src="${u}" alt="">`).join("")}</span>` : ""}
    </button></li>`;
  function notizenAbschnitt(art, id) {
    const liste = notizenFuer(art, id);
    return `<h3>Deine Notizen</h3>
      ${liste.length ? `<ul class="notizen">${liste.map((n) => notizKarte(n, false)).join("")}</ul>` : ""}
      <button class="knopf" data-neu="${art}" data-neu-id="${text(id)}">Notiz schreiben</button>`;
  }

  function notizBearbeiten(notiz, zurueck) {
    zustand.entwurf = { notiz: { ...notiz, fotos: [...notiz.fotos] }, neu: !zustand.notizen.some((n) => n.id === notiz.id), geaendert: false, zurueck };
    const e = zustand.entwurf;
    blattZeigen(`
      <h2 id="blatt-titel">Notiz</h2>
      <p class="leise">${text(bezugText(e.notiz.bezug))}</p>
      <textarea id="notiz-text" rows="8" placeholder="Deine Gedanken …" aria-label="Notiztext">${text(e.notiz.text)}</textarea>
      <div id="notiz-fotos" class="fotos"></div>
      <label class="knopf">Foto hinzufügen<input id="notiz-datei" type="file" accept="image/*" multiple hidden></label>
      <p id="notiz-meldung" class="leise" role="status"></p>
      <div class="knoepfe">
        <button class="knopf haupt" id="notiz-speichern">Speichern</button>
        <button class="knopf" id="notiz-abbrechen">Abbrechen</button>
        ${e.neu ? "" : '<button class="knopf warn" id="notiz-loeschen">Löschen</button>'}
      </div>`);
    delete $("#blatt").dataset.film;
    fotosZeichnen();
    $("#notiz-text").addEventListener("input", (ev) => { e.notiz.text = ev.target.value; e.geaendert = true; });
    $("#notiz-datei").addEventListener("change", fotosHinzufuegen);
  }
  function fotosZeichnen() {
    $("#notiz-fotos").innerHTML = zustand.entwurf.notiz.fotos
      .map((u, i) => `<span class="foto"><img src="${u}" alt="Foto ${i + 1}" data-bild="${i}"><button data-foto-weg="${i}" aria-label="Foto ${i + 1} entfernen">×</button></span>`)
      .join("");
  }
  async function bildVerkleinern(datei) {
    const url = URL.createObjectURL(datei);
    try {
      const bild = new Image();
      bild.src = url;
      await bild.decode();
      const f = Math.min(1, 1600 / Math.max(bild.width, bild.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bild.width * f);
      c.height = Math.round(bild.height * f);
      c.getContext("2d").drawImage(bild, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function fotosHinzufuegen(ev) {
    const e = zustand.entwurf;
    let fehler = 0;
    for (const datei of ev.target.files) {
      try { e.notiz.fotos.push(await bildVerkleinern(datei)); e.geaendert = true; } catch { fehler++; }
    }
    ev.target.value = "";
    if (zustand.entwurf !== e) return;
    fotosZeichnen();
    $("#notiz-meldung").textContent = fehler ? `${fehler} ${fehler === 1 ? "Bild konnte" : "Bilder konnten"} nicht gelesen werden.` : "";
  }
  function entwurfBeenden() {
    const zurueck = zustand.entwurf?.zurueck;
    zustand.entwurf = null;
    notizenZeichnen();
    heuteZeichnen();
    if (zurueck) zurueck(); else schliessen();
  }
  async function notizSpeichern() {
    const e = zustand.entwurf;
    const n = e.notiz;
    if (!n.text.trim() && !n.fotos.length) { $("#notiz-meldung").textContent = "Die Notiz ist noch leer."; return; }
    const jetzt = new Date().toISOString();
    const fertig = { ...n, text: n.text.trim(), erstellt: n.erstellt ?? jetzt, geaendert: jetzt };
    try {
      await Speicher.sichern(fertig);
    } catch (fehler) {
      console.error(fehler);
      $("#notiz-meldung").textContent = "Speichern fehlgeschlagen. Vermutlich ist der Speicher voll; entferne Fotos und versuche es erneut.";
      return;
    }
    zustand.notizen = [...zustand.notizen.filter((x) => x.id !== fertig.id), fertig];
    entwurfBeenden();
  }
  async function notizLoeschen() {
    const id = zustand.entwurf.notiz.id;
    if (!confirm("Diese Notiz endgültig löschen?")) return;
    try { await Speicher.loeschen(id); } catch (fehler) { console.error(fehler); $("#notiz-meldung").textContent = "Löschen fehlgeschlagen."; return; }
    zustand.notizen = zustand.notizen.filter((x) => x.id !== id);
    entwurfBeenden();
  }
  const neueNotiz = (art, id) => ({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    bezug: { art, id }, text: "", fotos: [],
  });

  function notizenZeichnen() {
    const q = normal(zustand.notizSuche.trim());
    const liste = zustand.notizen
      .filter((n) => !q || normal(`${n.text} ${bezugText(n.bezug)}`).includes(q))
      .sort((a, b) => b.geaendert.localeCompare(a.geaendert));
    $("#notizen-liste").innerHTML = liste.length
      ? `<ul class="notizen">${liste.map((n) => notizKarte(n, true)).join("")}</ul>`
      : `<p class="leise">${zustand.notizen.length ? "Keine Notiz passt zur Suche." : "Noch keine Notizen. Schreib eine freie Notiz oder öffne einen Film, Denker oder Tagesimpuls."}</p>`;
    $("#notizen-zahl").textContent = `${zustand.notizen.length} ${zustand.notizen.length === 1 ? "Notiz" : "Notizen"}, nur auf diesem Gerät gespeichert`;
  }

  async function sicherungSpeichern() {
    const melde = (t) => { $("#sicherung-meldung").textContent = t; };
    const name = `filmdenker-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
    const datei = new File(
      [JSON.stringify({ app: "filmdenker", version: 1, erstellt: new Date().toISOString(), notizen: zustand.notizen, wunsch: zustand.wunsch, denken: zustand.denken, gelesen: zustand.gelesen })],
      name, { type: "application/json" }
    );
    if (navigator.canShare?.({ files: [datei] })) {
      try { await navigator.share({ files: [datei] }); return melde("Sicherung übergeben."); } catch (fehler) { if (fehler.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(datei);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    melde(`Sicherung als ${name} gespeichert.`);
  }
  async function sicherungEinlesen(ev) {
    const melde = (t) => { $("#sicherung-meldung").textContent = t; };
    const datei = ev.target.files[0];
    ev.target.value = "";
    if (!datei) return;
    let daten;
    try { daten = JSON.parse(await datei.text()); } catch { return melde("Die Datei ist keine gültige Sicherung."); }
    if (daten?.app !== "filmdenker" || !Array.isArray(daten.notizen)) return melde("Die Datei ist keine Filmdenker-Sicherung.");
    let neu = 0;
    try {
      for (const n of daten.notizen) {
        if (!n?.id || !n.bezug || !Array.isArray(n.fotos)) continue;
        const da = zustand.notizen.find((x) => x.id === n.id);
        if (da && da.geaendert >= n.geaendert) continue;
        await Speicher.sichern(n);
        zustand.notizen = [...zustand.notizen.filter((x) => x.id !== n.id), n];
        neu++;
      }
    } catch (fehler) {
      console.error(fehler);
      notizenZeichnen();
      return melde(`Einlesen abgebrochen nach ${neu} Notizen. Vermutlich ist der Speicher voll.`);
    }
    if (daten.gelesen && typeof daten.gelesen === "object") {
      zustand.gelesen = { ...daten.gelesen, ...zustand.gelesen };
      gelesenSichern();
    }
    if (daten.denken && typeof daten.denken === "object") {
      for (const [k, v] of Object.entries(daten.denken)) {
        const da = zustand.denken[k];
        if (!da || (v.t && (!da.t || v.t > da.t))) zustand.denken[k] = v;
      }
      denkenSichern();
      denkerZeichnen();
    }
    if (Array.isArray(daten.wunsch)) { zustand.wunsch = [...new Set([...zustand.wunsch, ...daten.wunsch])]; wunschSpeichern(); denkerZeichnen(); }
    notizenZeichnen();
    heuteZeichnen();
    melde(`${neu} ${neu === 1 ? "Notiz" : "Notizen"} übernommen, vorhandene neuere blieben unverändert.`);
  }

  function blattZeigen(html) {
    $("#blatt-koerper").innerHTML = html;
    $("#blatt").hidden = false;
    $(".blatt-inhalt").scrollTop = 0;
    document.body.style.overflow = "hidden";
  }
  function schliessen() {
    if (zustand.entwurf?.geaendert && !confirm("Änderungen an der Notiz verwerfen?")) return;
    zustand.entwurf = null;
    $("#blatt").hidden = true;
    document.body.style.overflow = "";
  }

  function verdrahten() {
    $("#suche").addEventListener("input", (e) => { zustand.suche = e.target.value; berechnen(); });
    $("#sortierung").addEventListener("change", (e) => { zustand.sortierung = e.target.value; berechnen(); });
    $("#jahrzehnt").addEventListener("change", (e) => { zustand.jahrzehnt = e.target.value; berechnen(); });
    $("#notiz-suche").addEventListener("input", (e) => { zustand.notizSuche = e.target.value; notizenZeichnen(); });
    $("#sicherung-datei").addEventListener("change", sicherungEinlesen);
    $("#chips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      zustand.filter = b.dataset.filter;
      document.querySelectorAll("#chips .chip").forEach((c) => c.classList.toggle("an", c === b));
      berechnen();
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest("#wunsch-kopieren")) return wunschKopieren();
      if (e.target.closest("[data-rueckblick]")) return rueckblickOeffnen();
      // Schließt den Rückblick und lässt den Klick danach normal weiterlaufen (Film, Denker, Notiz).
      if (e.target.closest("[data-rb-zu]")) rueckblickSchliessen();
      if (e.target.closest("#bild")) { $("#bild").hidden = true; return; }
      if (e.target.closest("#notiz-speichern")) return notizSpeichern();
      if (e.target.closest("#notiz-loeschen")) return notizLoeschen();
      if (e.target.closest("#notiz-abbrechen")) {
        if (zustand.entwurf.geaendert && !confirm("Änderungen an der Notiz verwerfen?")) return;
        return entwurfBeenden();
      }
      if (e.target.closest("#sicherung-speichern")) return sicherungSpeichern();
      const fotoWeg = e.target.closest("[data-foto-weg]");
      if (fotoWeg) { zustand.entwurf.notiz.fotos.splice(+fotoWeg.dataset.fotoWeg, 1); zustand.entwurf.geaendert = true; return fotosZeichnen(); }
      const bild = e.target.closest("[data-bild]");
      if (bild) { $("#bild img").src = bild.src; $("#bild").hidden = false; return; }
      const neu = e.target.closest("[data-neu]");
      const notiz = e.target.closest("[data-notiz]");
      if (neu || notiz) {
        // Aus einem Film- oder Denker-Blatt heraus geöffnet: nach dem Speichern dorthin zurück.
        const imBlatt = !!e.target.closest("#blatt");
        const n = notiz ? zustand.notizen.find((x) => x.id === notiz.dataset.notiz) : neueNotiz(neu.dataset.neu, neu.dataset.neuId);
        if (!n) return;
        const zurueck = !imBlatt ? null : n.bezug.art === "film" ? () => filmOeffnen(n.bezug.id) : n.bezug.art === "denker" ? () => denkerOeffnen(n.bezug.id) : null;
        return notizBearbeiten(n, zurueck);
      }
      const wlT = e.target.closest("[data-wl-thema]");
      if (wlT) return wlWaehlen("thema", wlT.dataset.wlThema);
      const wlS = e.target.closest("[data-wl-stimmung]");
      if (wlS) return wlWaehlen("stimmung", wlS.dataset.wlStimmung);
      if (e.target.closest("[data-wl-zufall]")) return wlZufall();
      const gel = e.target.closest("[data-gelesen]");
      if (gel) return gelesenUmschalten(gel.dataset.gelesen);
      if (e.target.closest("[data-glossar]")) return glossarOeffnen();
      const dansicht = e.target.closest("[data-dansicht]");
      if (dansicht) { zustand.denkerAnsicht = dansicht.dataset.dansicht; return denkerZeichnen(); }
      const wieder = e.target.closest("[data-wieder]");
      if (wieder) return wiederAntworten(wieder.dataset.wieder, wieder.dataset.wahl, +wieder.dataset.nr);
      const zumI = e.target.closest("[data-zum-impuls]");
      if (zumI) return zumImpuls(zumI.dataset.zumImpuls);
      const stellung = e.target.closest("[data-stellung]");
      if (stellung) return denkenSetzen(stellung.closest("[data-denken]").dataset.denken, { s: stellung.dataset.stellung });
      const weiter = e.target.closest("[data-weiter]");
      if (weiter) return denkenSetzen(weiter.closest("[data-denken]").dataset.denken, { n: +weiter.dataset.weiter });
      const tag = e.target.closest("[data-tag]");
      if (tag) { zustand.versatz = Math.min(0, zustand.versatz + +tag.dataset.tag); return heuteZeichnen(); }
      const wunsch = e.target.closest("[data-wunsch]");
      if (wunsch) { wunschUmschalten(wunsch.dataset.wunsch); return filmOeffnen(wunsch.dataset.wunsch); }
      const denker = e.target.closest("[data-denker]");
      if (denker) return denkerOeffnen(denker.dataset.denker);
      const film = e.target.closest("[data-id]");
      if (film) return filmOeffnen(film.dataset.id);
      if (e.target.closest("[data-zu]")) schliessen();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { rueckblickSchliessen(); schliessen(); } });
    document.querySelector(".leiste").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ziel]");
      if (b) ansichtZeigen(b.dataset.ziel);
    });
    new IntersectionObserver((e) => { if (e[0].isIntersecting) mehr(); }, { rootMargin: "600px" }).observe($("#nachladen"));
    $("#rb-spur").addEventListener("scroll", (e) => {
      const i = Math.round(e.target.scrollLeft / e.target.clientWidth);
      document.querySelectorAll("#rb-punkte span").forEach((p, j) => p.classList.toggle("an", i === j));
    }, { passive: true });
  }

  function ansichtZeigen(ziel) {
    document.querySelectorAll(".leiste button").forEach((x) => x.classList.toggle("an", x.dataset.ziel === ziel));
    document.querySelectorAll(".ansicht").forEach((a) => a.classList.toggle("aktiv", a.id === `ansicht-${ziel}`));
    $("#zaehler").hidden = ziel !== "filme";
    window.scrollTo(0, 0);
  }

  async function start() {
    verdrahten();
    wunschLaden();
    denkenLaden();
    gelesenLaden();
    try {
      const [daten, denker, impulse, vertiefung, zeit, portraets, watchlist, regie] = await Promise.all([
        ...["data/filme.json", "data/denker.json", "data/impulse.json", "data/vertiefung.json"].map(async (u) => (await fetch(u)).json()),
        fetch("data/zeitstrahl.json").then((r) => r.json()).catch(() => ({ epochen: [], denker: {} })),
        fetch("data/portraets.json").then((r) => r.json()).catch(() => ({})),
        fetch("data/watchlist.json").then((r) => r.json()).catch(() => ({ themen: {}, filme: {} })),
        fetch("data/regie.json").then((r) => r.json()).catch(() => ({ bergman: [], tarkowski: [] })),
      ]);
      zustand.regie = regie;
      zustand.watchlist = watchlist;
      zustand.zeit = zeit;
      zustand.portraets = portraets;
      zustand.filme = daten.filme;
      zustand.merkliste = daten.merkliste ?? [];
      zustand.stand = daten.stand ?? "";
      zustand.filme.forEach(verzeichnen);
      // Alter Zwischenspeicher (nur letzter Feed) wandert einmalig ins Archiv.
      try { archivErgaenzen(JSON.parse(localStorage.getItem(FEED_SCHLUESSEL))?.filme ?? []); } catch { /* kein gemerkter Feed */ }
      feedEinarbeiten(archivLesen());
      zustand.denker = { ...denker.denker, ...impulse.denker };
      zustand.links = denker.verknuepfungen;
      for (const [id, v] of Object.entries(vertiefung)) if (zustand.links[id]) Object.assign(zustand.links[id], v);
      zustand.vorrat = vorratBauen(impulse.impulse);
      thesenBauen(impulse.impulse);
      try {
        zustand.notizen = await Speicher.alle();
        navigator.storage?.persist?.().catch(() => {});
      } catch (fehler) {
        console.error(fehler);
        $("#sicherung-meldung").textContent = "Der Notizspeicher ist in diesem Browser nicht verfügbar (z. B. im privaten Modus).";
      }
      heuteZeichnen();
      notizenZeichnen();
      const jahrzehnte = [...new Set(zustand.filme.filter((f) => f.jahr).map((f) => Math.floor(f.jahr / 10) * 10))].sort((a, b) => b - a);
      $("#jahrzehnt").insertAdjacentHTML("beforeend", jahrzehnte.map((j) => `<option value="${j}">${j}er</option>`).join(""));
      berechnen();
      denkerZeichnen();
      feedHolen();
      document.addEventListener("visibilitychange", () => { if (!document.hidden) feedHolen(); });
    } catch (fehler) {
      $("#leer").hidden = false;
      $("#leer").textContent = "Die Daten konnten nicht geladen werden.";
      console.error(fehler);
    }
  }

  start();
})();

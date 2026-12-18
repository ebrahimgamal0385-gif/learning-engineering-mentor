/* Phase 0.4.1 — Expanded Browser verification of generated non-chess & empty sites over file://
   Covers 320 / 768 / 1280, all 9 pages, scope=all reload & back, empty project, empty library,
   no-results search, and LESSelect open/escape interaction. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, openPage, fileUrl, sleep } from "./tools/cdp.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(__dirname, "_generated_site");
const EMPTY_SITE = path.join(__dirname, "_generated_empty_site");
const results = [];

function record(name, ok, detail = "") {
  const s = typeof detail === "string" ? detail : JSON.stringify(detail);
  results.push({ name, ok: !!ok, detail: s.slice(0, 400) });
  console.log((ok ? "PASS" : "FAIL") + " | " + name + (s && !ok ? " | " + s.slice(0, 300) : ""));
}

const enc = encodeURIComponent;
const url = (base, file, q = "") => fileUrl(path.join(base, file), q);

const browser = await launch({ port: 9335 });
try {
  const page = await openPage(browser, { width: 1280, height: 900 });
  const pages = [
    ["index.html", ""],
    ["project.html", "?project=inventory-api"],
    ["project.html", "?project=empty-starter"],
    ["graph.html", "?project=inventory-api&view=project"],
    ["lesson.html", "?id=" + enc("lesson:inventory-api:optimistic-lock") + "&project=inventory-api"],
    ["concept.html", "?id=" + enc("concept:idempotency") + "&project=inventory-api"],
    ["decision.html", "?id=" + enc("adr:inventory-api:001") + "&project=inventory-api"],
    ["library.html", ""],
    ["search.html", "?q=Optimistic"],
    ["learning-log.html", "?project=inventory-api"]
  ];

  /* 1. Multi-viewport check: 320, 768, 1280 */
  for (const vw of [320, 768, 1280]) {
    await page.viewport(vw, vw === 320 ? 720 : vw === 768 ? 1024 : 900);
    for (const [f, q] of pages) {
      await page.goto(url(SITE, f, q));
      await sleep(80);
      const check = await page.eval(`(function(){
        var txt = document.body.innerText;
        var banner = document.getElementById('synthetic-banner');
        return {
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          hasH1: !!document.querySelector('#main-content h1'),
          bannerHidden: !banner || banner.hidden === true,
          noChess: txt.indexOf('Chess Mentor') === -1 && txt.indexOf('Stockfish') === -1 && txt.indexOf('cli-validator') === -1
        };
      })()`);
      record(`file:// ${f}${q} @${vw}: layout + zero errors + zero synthetic/chess`,
        check.overflowX <= 1 && check.hasH1 && check.bannerHidden && check.noChess &&
        page.state.errors.length === 0 && page.state.external.length === 0,
        { check, errors: page.state.errors, external: page.state.external });
    }
  }

  await page.viewport(1280, 900);

  /* 2. scope=all preserved across reload & history.back() */
  await page.goto(url(SITE, "search.html", "?project=inventory-api"));
  await page.eval(`(function(){
    var trig = document.querySelector('#search-scope-mount .les-select-trigger');
    if (trig) trig.click();
    var opt = document.querySelector('#search-scope-mount [data-oid="0"]');
    if (opt) opt.click();
  })()`);
  await sleep(120);
  const urlAll = await page.eval(`location.search`);
  await page.goto(url(SITE, "search.html", urlAll));
  const reloadLbl = await page.eval(`document.querySelector('#search-scope-mount .les-select-trigger').innerText`);
  await page.eval(`(function(){
    var trig = document.querySelector('#search-scope-mount .les-select-trigger');
    if (trig) trig.click();
    var opts = Array.prototype.slice.call(document.querySelectorAll('#search-scope-mount .les-select-option'));
    var inv = opts.filter(function(o){ return o.innerText.indexOf('Inventory Ledger API') !== -1; })[0];
    if (inv) inv.click();
  })()`);
  await sleep(120);
  await page.eval(`history.back()`);
  await sleep(120);
  const backLbl = await page.eval(`document.querySelector('#search-scope-mount .les-select-trigger').innerText`);
  record("04.1-D: search scope=all preserved on reload and history.back()",
    urlAll.indexOf("scope=all") !== -1 && reloadLbl.indexOf("كل المشاريع") !== -1 && backLbl.indexOf("كل المشاريع") !== -1,
    { urlAll, reloadLbl, backLbl });

  /* 3. Search no-results state */
  await page.goto(url(SITE, "search.html", "?q=zzzznotfound999"));
  const noRes = await page.eval(`!!document.querySelector('.no-results')`);
  record("04.1-D: search no-results state rendered", noRes);

  /* 4. LESSelect open + Escape close */
  await page.goto(url(SITE, "index.html", ""));
  const selState = await page.eval(`(function(){
    var trig = document.querySelector('#home-search-scope-mount .les-select-trigger');
    var pop = document.querySelector('#home-search-scope-mount .les-select-popover');
    if (!trig || !pop) return { ok: false };
    trig.click();
    var openOk = !pop.hidden;
    (document.activeElement || trig).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    var closeOk = !!pop.hidden;
    return { openOk: openOk, closeOk: closeOk };
  })()`);
  record("04.1-D: LESSelect opens and closes on Escape", selState.openOk && selState.closeOk, selState);

  /* 5. Empty library generated site */
  for (const [ef, eq] of [["index.html", ""], ["decision.html", "?id=missing"], ["search.html", ""]]) {
    await page.goto(url(EMPTY_SITE, ef, eq));
    await sleep(80);
    const empOk = await page.eval(`document.documentElement.scrollWidth - window.innerWidth <= 1 && document.getElementById('main-content').innerText.trim().length > 20`);
    record(`04.1-D: empty-library site ${ef}${eq} renders safely`, empOk && page.state.errors.length === 0, page.state.errors);
  }

  /* 6. Project summary counts (notes + total) and paused explanation, with Arabic text intact */
  await page.goto(url(SITE, "project.html", "?project=edge-cache-worker"));
  await sleep(80);
  const pausedInfo = await page.eval(`(function(){
    var txt = document.getElementById('main-content').innerText;
    var facts = document.querySelector('.project-facts') ? document.querySelector('.project-facts').innerText : '';
    var stats = (window.LES_UI && window.LES_UI.projectStats) ? window.LES_UI.projectStats('edge-cache-worker') : null;
    return {
      stats: stats,
      factsHasNotes: facts.indexOf('ملاحظات') !== -1,
      factsHasTotal: facts.indexOf('إجمالي المعرفة') !== -1,
      pausedNote: txt.indexOf('متوقف مؤقتًا') !== -1 && txt.indexOf('paused') !== -1,
      hasMojibake: /\\?{4,}/.test(txt) || txt.indexOf('\\uFFFD') !== -1,
      hasArabic: /[\\u0600-\\u06FF]/.test(txt)
    };
  })()`);
  record("project summary: notes + total counts shown for paused project with explanation",
    pausedInfo.stats && pausedInfo.stats.notes > 0 && pausedInfo.stats.total === (pausedInfo.stats.lessons + pausedInfo.stats.concepts + pausedInfo.stats.decisions + pausedInfo.stats.notes) &&
    pausedInfo.factsHasNotes && pausedInfo.factsHasTotal && pausedInfo.pausedNote && !pausedInfo.hasMojibake && pausedInfo.hasArabic,
    pausedInfo);
} finally {
  await browser.close();
}

const passed = results.filter((r) => r.ok).length;
const failed = results.filter((r) => !r.ok).length;
fs.writeFileSync(path.join(__dirname, "browser-results.json"), JSON.stringify({ passed, failed, total: results.length, results }, null, 2));
console.log(`\nBROWSER SUMMARY: ${passed} / ${results.length} passed, ${failed} failed.`);
if (failed > 0) process.exitCode = 1;

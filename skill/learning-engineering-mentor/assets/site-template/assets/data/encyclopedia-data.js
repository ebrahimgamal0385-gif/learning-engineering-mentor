/* Empty runtime template shell — overwritten by `les.py build-site` with derived JSON data. */
window.__LES_DATA__ = {
  meta: {
    dataContractNote: "بيانات مشتقة من سجلات JSON الأصلية عبر les.py build-site.",
    generatedAt: "",
    schemaVersion: "0.4.0"
  },
  domains: [
    { id: "architecture", label: "المعمارية" },
    { id: "frontend", label: "الواجهات" },
    { id: "data", label: "البيانات" },
    { id: "security", label: "الأمان" },
    { id: "testing", label: "الاختبار" },
    { id: "tooling", label: "الأدوات" },
    { id: "agents", label: "الوكلاء" }
  ],
  projects: [],
  lessons: [],
  concepts: [],
  decisions: [],
  learningProgress: [],
  projectNotes: [],
  centralLibrary: [],
  graphs: {
    projectMaps: {},
    conceptMap: null
  }
};

window.__LES_DECISION_CONFIDENCE__ = function (d) {
  if (!d) return "missing";
  var valid = ["verified", "observed", "inferred", "proposed", "needs-review", "missing"];
  var c = d.confidence;
  if (c === "verified") {
    var hasEv = (Array.isArray(d.evidence) && d.evidence.length > 0) ||
      (d.observedOutcome && !/لم يُختبر|قيد التوثيق/i.test(d.observedOutcome));
    return hasEv ? "verified" : "observed";
  }
  if (valid.indexOf(c) !== -1) return c;
  if (d.status === "proposed") return "proposed";
  return "missing";
};

window.__LES_RESOLVE_LEARNING__ = function (entityId, projectSlug) {
  var d = window.__LES_DATA__;
  var list = (d && Array.isArray(d.learningProgress)) ? d.learningProgress : [];
  if (!entityId) return { status: "na", record: null, multiProject: [] };
  var matches = list.filter(function (lp) { return lp && lp.conceptId === entityId; });
  if (!matches.length) return { status: "na", record: null, multiProject: [] };
  function latestAt(lp) {
    var h = Array.isArray(lp.history) ? lp.history : [];
    var max = "";
    h.forEach(function (ev) { if (ev && ev.at && String(ev.at) > max) max = String(ev.at); });
    return max;
  }
  function pickDeterministic(arr) {
    return arr.slice().sort(function (a, b) {
      var da = latestAt(a), db = latestAt(b);
      if (da !== db) return da < db ? 1 : -1;
      return String(a.id).localeCompare(String(b.id));
    })[0];
  }
  if (projectSlug && projectSlug !== "central") {
    var scoped = matches.filter(function (lp) { return lp.projectSlug === projectSlug; });
    if (!scoped.length) return { status: "na", record: null, multiProject: matches.length > 1 ? matches : [] };
    var rec = pickDeterministic(scoped);
    return { status: rec.status || "na", record: rec, multiProject: matches.length > 1 ? matches : [] };
  }
  var primary = pickDeterministic(matches);
  return { status: primary.status || "na", record: primary, multiProject: matches.length > 1 ? matches : [] };
};

window.__LES_REBUILD_INDEX__ = function deriveSearchIndex() {
  var d = window.__LES_DATA__;
  var projectName = {};
  (d.projects || []).forEach(function (p) { projectName[p.slug] = p.name; });
  function withProject(url, slug) {
    if (!url || /^(javascript|data|vbscript):/i.test(String(url).trim())) return "#";
    if (!slug) return url;
    if (/[?&]project=/.test(url)) return url;
    return url + (url.indexOf("?") === -1 ? "?" : "&") + "project=" + encodeURIComponent(slug);
  }
  var index = [];
  function joinExtra(parts) {
    return parts.filter(function (x) { return typeof x === "string" && x.trim(); }).join(" ");
  }
  (d.lessons || []).forEach(function (l) {
    var lr = window.__LES_RESOLVE_LEARNING__(l.id, l.projectSlug);
    index.push({
      id: l.id, title: l.title, en: l.englishTerm || "",
      scope: l.projectSlug, scopeLabel: projectName[l.projectSlug] || l.projectSlug,
      type: "lesson", typeLabel: "درس تعليمي",
      confidence: l.confidence || "missing", learningStatus: lr.status,
      summary: l.summary, domainIds: l.domainIds || [],
      extra: joinExtra([l.whyItMatters, l.quickView && l.quickView.simpleDefinition, (l.prerequisites || []).map(function (p) { return p.title; }).join(" ")]),
      url: withProject("lesson.html?id=" + encodeURIComponent(l.id), l.projectSlug)
    });
  });
  (d.concepts || []).forEach(function (c) {
    var lr = window.__LES_RESOLVE_LEARNING__(c.id, c.projectSlug);
    index.push({
      id: c.id, title: c.title, en: c.englishTerm || "",
      scope: c.projectSlug, scopeLabel: projectName[c.projectSlug] || c.projectSlug,
      type: "concept", typeLabel: "مفهوم / تقنية",
      confidence: c.confidence || "missing", learningStatus: lr.status,
      summary: c.definition || c.roleInProject || "", domainIds: c.domainIds || [],
      extra: joinExtra([c.roleInProject, c.problemSolved, c.mentalModel]),
      url: withProject("concept.html?id=" + encodeURIComponent(c.id), c.projectSlug)
    });
  });
  (d.decisions || []).forEach(function (x) {
    var lr = window.__LES_RESOLVE_LEARNING__(x.id, x.projectSlug);
    index.push({
      id: x.id, title: x.title, en: "ADR " + (x.chosenOption || ""),
      scope: x.projectSlug, scopeLabel: projectName[x.projectSlug] || x.projectSlug,
      type: "decision", typeLabel: "قرار هندسي",
      confidence: window.__LES_DECISION_CONFIDENCE__(x), learningStatus: lr.status,
      summary: x.rationale || x.context || "", domainIds: x.domainIds || [],
      extra: joinExtra([x.context, x.chosenOption, (x.constraints || []).join(" "), (x.alternatives || []).map(function (a) { return a.option; }).join(" "), x.tradeOffs, x.risks]),
      url: withProject("decision.html?id=" + encodeURIComponent(x.id), x.projectSlug)
    });
  });
  (d.centralLibrary || []).forEach(function (item) {
    var lr = window.__LES_RESOLVE_LEARNING__(item.id, null);
    index.push({
      id: item.id, title: item.title, en: item.category === "technical" ? "Technical Pattern" : "Engineering Lesson",
      scope: "central", scopeLabel: "المكتبة المركزية",
      type: "library", typeLabel: "معرفة مركزية",
      confidence: item.confidence || "missing", learningStatus: lr.status,
      summary: item.summary, domainIds: item.domainIds || [],
      extra: joinExtra([item.reuseRationale, item.reuseRestrictions, item.sourceProjectName]),
      url: withProject(item.link, item.sourceProject)
    });
  });
  (d.projectNotes || []).forEach(function (n) {
    var lr = window.__LES_RESOLVE_LEARNING__(n.id, n.projectSlug);
    index.push({
      id: n.id, title: n.title, en: n.kindLabel || n.kind,
      scope: n.projectSlug, scopeLabel: projectName[n.projectSlug] || n.projectSlug,
      type: n.kind, typeLabel: n.kindLabel || n.kind,
      confidence: n.confidence || "missing", learningStatus: lr.status,
      summary: n.summary, domainIds: n.domainIds || [],
      extra: joinExtra([n.symptom, n.rootCause, n.solution, n.hypothesis, n.whatFailed, n.lessonLearned, n.question, n.contextNote, n.goal, n.executed, n.workflowStage, n.patternOrFailure, n.guardrailOrPrompt, n.observableImpact]),
      url: withProject(n.link, n.projectSlug)
    });
  });
  window.__LES_SEARCH_INDEX__ = index;
};
window.__LES_REBUILD_INDEX__();

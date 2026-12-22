import Resolver from "@forge/resolver";
import api, { route, fetch } from "@forge/api";

const resolver = new Resolver();

// ---------- Helper 1: turn Confluence's HTML into plain text ----------
function htmlToText(html) {
  return html
    .replace(/<\/(p|h[1-6]|li|tr|div)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .trim();
}

// ---------- Helper 2: split text into small chunks ----------
function chunkText(text, maxLength = 500) {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const chunks = [];
  let current = "";

  for (const line of lines) {
    if (current && (current + " " + line).length > maxLength) {
      chunks.push(current);
      current = line;
    } else {
      current = current ? current + " " + line : line;
    }
  }
  if (current) {
    chunks.push(current);
  }
  return chunks;
}

// ---------- Read the space the app is opened in, return chunks ----------
async function loadSpaceChunks(req) {
  const spaceKey =
    req.context &&
    req.context.extension &&
    req.context.extension.space &&
    req.context.extension.space.key;

  let spacesUrl;
  if (spaceKey) {
    spacesUrl = route`/wiki/api/v2/spaces?keys=${spaceKey}`;
  } else {
    spacesUrl = route`/wiki/api/v2/spaces?limit=250`;
  }

  const spacesResponse = await api
    .asUser()
    .requestConfluence(spacesUrl, { headers: { Accept: "application/json" } });

  if (!spacesResponse.ok) {
    console.log(
      "Spaces error:",
      spacesResponse.status,
      await spacesResponse.text(),
    );
    return {
      error: `Could not read the space (status ${spacesResponse.status})`,
    };
  }

  const spacesData = await spacesResponse.json();
  const space = spaceKey
    ? spacesData.results[0]
    : spacesData.results.find((s) =>
        s.name.toLowerCase().replace(/\s/g, "").includes("contextguard"),
      );

  if (!space) {
    return { error: "Could not find the space to read." };
  }

  const response = await api
    .asUser()
    .requestConfluence(
      route`/wiki/api/v2/spaces/${space.id}/pages?limit=25&body-format=storage`,
      { headers: { Accept: "application/json" } },
    );

  if (!response.ok) {
    console.log("Pages error:", response.status, await response.text());
    return { error: `Confluence returned status ${response.status}` };
  }

  const data = await response.json();
  const baseUrl = data._links && data._links.base ? data._links.base : "";

  const realPages = data.results.filter(
    (p) =>
      !p.title.startsWith("Template -") &&
      p.title.toLowerCase() !== space.name.toLowerCase(),
  );

  const chunks = [];
  for (const page of realPages) {
    const html = page.body && page.body.storage ? page.body.storage.value : "";
    const text = htmlToText(html);
    const pageUrl = baseUrl + (page._links ? page._links.webui : "");

    chunkText(text).forEach((chunk, index) => {
      chunks.push({
        pageId: page.id,
        title: page.title,
        url: pageUrl,
        lastEdited: page.version ? page.version.createdAt : null,
        chunkNumber: index + 1,
        text: chunk,
      });
    });
  }

  return { spaceName: space.name, pageCount: realPages.length, chunks };
}

// =====================================================================
//  ANALYSIS: outdated detection + conflict candidates (no paid AI needed)
// =====================================================================

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const TOOLS = ["jenkins", "github actions", "gitlab ci", "circleci", "travis"];
const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const STOPWORDS = new Set([
  "that",
  "this",
  "with",
  "from",
  "have",
  "your",
  "will",
  "must",
  "every",
  "done",
  "through",
  "small",
  "enough",
  "which",
  "should",
  "their",
  "there",
  "about",
  "guide",
  "used",
  "also",
  "into",
  "more",
  "than",
  "they",
  "been",
  "were",
  "when",
  "what",
  "does",
  "only",
  "each",
  "make",
  "many",
  "much",
  "some",
  "such",
  "then",
  "them",
  "just",
  "like",
  "very",
  "here",
  "most",
  "over",
  "after",
  "before",
]);

function shorten(text, max = 250) {
  return text.length > max ? text.slice(0, max) + "..." : text;
}

// Turn a chunk into a set of "topic words" (cut to 6 letters so deploy/deployment match)
function keywords(text) {
  const words = text.toLowerCase().match(/[a-z]{4,}/g) || [];
  const set = new Set();
  for (const w of words) {
    if (!STOPWORDS.has(w)) {
      set.add(w.slice(0, 6));
    }
  }
  return set;
}

// Pull out the "facts" we can compare: days, tools, versions, numbers
function extractFacts(text) {
  const lower = text.toLowerCase();
  const withDigits = lower.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,
    (m) => String(NUMBER_WORDS[m]),
  );

  const facts = {
    days: new Set(),
    tools: new Set(),
    node: new Set(),
    version: new Set(),
    counts: {},
  };

  WEEKDAYS.forEach((d) => {
    if (lower.includes(d)) facts.days.add(d);
  });
  TOOLS.forEach((t) => {
    if (lower.includes(t)) facts.tools.add(t);
  });
  for (const m of lower.matchAll(/node\.?js\s*v?(\d+)/g)) {
    facts.node.add(m[1]);
  }
  for (const m of lower.matchAll(/version\s*(?:is\s*)?v?(\d+(?:\.\d+)?)/g)) {
    facts.version.add(m[1]);
  }
  for (const m of withDigits.matchAll(
    /(\d+)\s+(requests?|reviewers?|minutes?|hours?|days?)/g,
  )) {
    const unit = m[2].replace(/s$/, "");
    if (!facts.counts[unit]) facts.counts[unit] = new Set();
    facts.counts[unit].add(m[1]);
  }
  return facts;
}

// True when both sets have values and share nothing (they disagree)
function disagree(setA, setB) {
  if (!setA || !setB || setA.size === 0 || setB.size === 0) return false;
  for (const v of setA) {
    if (setB.has(v)) return false;
  }
  return true;
}

function listOf(set) {
  return Array.from(set).join(", ");
}

// Compare two chunks and explain what disagrees
function compareFacts(a, b) {
  const reasons = [];
  if (disagree(a.days, b.days)) {
    reasons.push(`Different day: ${listOf(a.days)} vs ${listOf(b.days)}`);
  }
  if (disagree(a.tools, b.tools)) {
    reasons.push(`Different tool: ${listOf(a.tools)} vs ${listOf(b.tools)}`);
  }
  if (disagree(a.node, b.node)) {
    reasons.push(
      `Different Node.js version: ${listOf(a.node)} vs ${listOf(b.node)}`,
    );
  }
  if (disagree(a.version, b.version)) {
    reasons.push(
      `Different version number: ${listOf(a.version)} vs ${listOf(b.version)}`,
    );
  }
  for (const unit of Object.keys(a.counts)) {
    if (b.counts[unit] && disagree(a.counts[unit], b.counts[unit])) {
      reasons.push(
        `Different number of ${unit}s: ${listOf(a.counts[unit])} vs ${listOf(b.counts[unit])}`,
      );
    }
  }
  return reasons;
}

// Look for signs that a page is out of date
function findOutdatedReasons(text, lastEdited) {
  const reasons = new Set();
  const currentYear = new Date().getFullYear();

  for (const m of text.matchAll(/\b(?:19|20)\d{2}\b/g)) {
    const year = Number(m[0]);
    if (year <= currentYear - 2) {
      reasons.add(`Mentions the year ${year}`);
    }
  }
  for (const m of text.toLowerCase().matchAll(/node\.?js\s*v?(\d+)/g)) {
    if (Number(m[1]) < 20) {
      reasons.add(`Recommends an old Node.js version (${m[1]})`);
    }
  }
  if (/deprecated|obsolete|legacy/i.test(text)) {
    reasons.add("Uses words like deprecated / obsolete / legacy");
  }
  if (lastEdited) {
    const days =
      (Date.now() - new Date(lastEdited).getTime()) / (1000 * 60 * 60 * 24);
    if (days > 365) {
      reasons.add(`Not edited for ${Math.floor(days)} days`);
    }
  }
  return Array.from(reasons);
}

// ---------- Old Hello World function (kept) ----------
resolver.define("getText", (req) => {
  console.log(req);
  return "Hello, world!";
});

// ---------- Reads ALL pages of the space (with paging), returns chunks ----------
const MAX_PAGES = 150;
const MAX_CHUNKS = 800;

async function loadAllChunks(req) {
  const spaceKey =
    req.context &&
    req.context.extension &&
    req.context.extension.space &&
    req.context.extension.space.key;

  let spacesUrl;
  if (spaceKey) {
    spacesUrl = route`/wiki/api/v2/spaces?keys=${spaceKey}`;
  } else {
    spacesUrl = route`/wiki/api/v2/spaces?limit=250`;
  }

  const spacesResponse = await api
    .asUser()
    .requestConfluence(spacesUrl, { headers: { Accept: "application/json" } });
  if (!spacesResponse.ok) {
    console.log(
      "Spaces error:",
      spacesResponse.status,
      await spacesResponse.text(),
    );
    return {
      error: `Could not read the space (status ${spacesResponse.status})`,
    };
  }

  const spacesData = await spacesResponse.json();
  const space = spaceKey
    ? spacesData.results[0]
    : spacesData.results.find((s) =>
        s.name.toLowerCase().replace(/\s/g, "").includes("contextguard"),
      );
  if (!space) {
    return { error: "Could not find the space to read." };
  }

  // Read pages 100 at a time until there are no more (or we hit the safety limit)
  const allPages = [];
  let cursor = "";
  let baseUrl = "";
  let truncated = false;

  while (true) {
    const pagesUrl = cursor
      ? route`/wiki/api/v2/spaces/${space.id}/pages?limit=100&body-format=storage&cursor=${cursor}`
      : route`/wiki/api/v2/spaces/${space.id}/pages?limit=100&body-format=storage`;

    const response = await api
      .asUser()
      .requestConfluence(pagesUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      console.log("Pages error:", response.status, await response.text());
      return { error: `Confluence returned status ${response.status}` };
    }

    const data = await response.json();
    if (data._links && data._links.base) {
      baseUrl = data._links.base;
    }
    allPages.push(...data.results);

    const next = data._links && data._links.next;
    if (!next) break;
    if (allPages.length >= MAX_PAGES) {
      truncated = true;
      break;
    }
    try {
      cursor =
        new URL("https://example.invalid" + next).searchParams.get("cursor") ||
        "";
    } catch (e) {
      cursor = "";
    }
    if (!cursor) break;
  }

  const realPages = allPages.filter(
    (p) =>
      !p.title.startsWith("Template -") &&
      p.title.toLowerCase() !== space.name.toLowerCase(),
  );

  const chunks = [];
  for (const page of realPages) {
    if (chunks.length >= MAX_CHUNKS) {
      truncated = true;
      break;
    }
    const html = page.body && page.body.storage ? page.body.storage.value : "";
    const text = htmlToText(html);
    const pageUrl = baseUrl + (page._links ? page._links.webui : "");

    chunkText(text).forEach((chunk, index) => {
      chunks.push({
        pageId: page.id,
        title: page.title,
        url: pageUrl,
        lastEdited: page.version ? page.version.createdAt : null,
        chunkNumber: index + 1,
        text: chunk,
      });
    });
  }

  return {
    spaceName: space.name,
    pageCount: realPages.length,
    truncated,
    chunks,
  };
}
// ---------- Returns just the chunks ----------
resolver.define("getPages", async (req) => {
  return loadSpaceChunks(req);
});

// ---------- Returns the list of pages (for the dashboard table) ----------
resolver.define("getPageList", async (req) => {
  const loaded = await loadAllChunks(req);
  if (loaded.error) {
    return { error: loaded.error, pages: [] };
  }
  const seen = {};
  const list = [];
  for (const c of loaded.chunks) {
    if (!seen[c.pageId]) {
      seen[c.pageId] = true;
      list.push({ title: c.title, url: c.url, lastEdited: c.lastEdited });
    }
  }
  return { pages: list };
});

// ---------- Returns outdated pages + possible conflicts ----------
resolver.define("getFindings", async (req) => {
  const loaded = await loadAllChunks(req);
  if (loaded.error) {
    return loaded;
  }
  const chunks = loaded.chunks;

  // 1) Outdated: look at the full text of each page
  const pages = {};
  for (const c of chunks) {
    if (!pages[c.pageId]) {
      pages[c.pageId] = {
        title: c.title,
        url: c.url,
        lastEdited: c.lastEdited,
        text: "",
      };
    }
    pages[c.pageId].text += " " + c.text;
  }

  const outdated = [];
  for (const id of Object.keys(pages)) {
    const reasons = findOutdatedReasons(pages[id].text, pages[id].lastEdited);
    if (reasons.length > 0) {
      outdated.push({
        title: pages[id].title,
        url: pages[id].url,
        reasons,
        quote: shorten(pages[id].text.trim()),
      });
    }
  }

  // 2) Conflicts: compare chunks from different pages that talk about the same topic
  const prepared = chunks.map((c) => ({
    chunk: c,
    words: keywords(c.text),
    facts: extractFacts(c.text),
  }));

  const conflictMap = {};
  for (let i = 0; i < prepared.length; i++) {
    for (let j = i + 1; j < prepared.length; j++) {
      const a = prepared[i];
      const b = prepared[j];
      if (a.chunk.pageId === b.chunk.pageId) continue;

      let shared = 0;
      for (const w of a.words) {
        if (b.words.has(w)) shared++;
      }
      if (shared < 3) continue;

      const reasons = compareFacts(a.facts, b.facts);
      if (reasons.length === 0) continue;

      const key = a.chunk.pageId + "|" + b.chunk.pageId;
      if (!conflictMap[key]) {
        conflictMap[key] = {
          titleA: a.chunk.title,
          urlA: a.chunk.url,
          quoteA: shorten(a.chunk.text),
          titleB: b.chunk.title,
          urlB: b.chunk.url,
          quoteB: shorten(b.chunk.text),
          reasons: [],
        };
      }
      reasons.forEach((r) => {
        if (!conflictMap[key].reasons.includes(r)) {
          conflictMap[key].reasons.push(r);
        }
      });
    }
  }

  return {
    spaceName: loaded.spaceName,
    pageCount: loaded.pageCount,
    chunkCount: chunks.length,
    outdated,
    conflicts: Object.values(conflictMap),
  };
});
// ---------- Create a Jira ticket from a finding ----------
resolver.define("createTicket", async (req) => {
  const { summary, description } = req.payload || {};
  const jsonHeaders = { Accept: "application/json" };
  const siteUrl = await getJiraSiteUrl(req);

  // Step A: find a Jira project (prefer one named ContextGuard)
  let projRes = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/project/search?query=ContextGuard&maxResults=10`,
      {
        headers: jsonHeaders,
      },
    );
  if (!projRes.ok) {
    console.log("Project search error:", projRes.status, await projRes.text());
    return {
      error: `Could not read Jira projects (status ${projRes.status}). The app may not be installed on Jira yet.`,
    };
  }
  let projData = await projRes.json();

  if (!projData.values || projData.values.length === 0) {
    projRes = await api
      .asUser()
      .requestJira(route`/rest/api/3/project/search?maxResults=50`, {
        headers: jsonHeaders,
      });
    projData = await projRes.json();
  }
  if (!projData.values || projData.values.length === 0) {
    return { error: "No Jira project found. Create a project in Jira first." };
  }
  const project = projData.values[0];

  // Step B: pick an issue type (Task if it exists)
  const detailRes = await api
    .asUser()
    .requestJira(route`/rest/api/3/project/${project.key}`, {
      headers: jsonHeaders,
    });
  const detail = await detailRes.json();
  const types = (detail.issueTypes || []).filter((t) => !t.subtask);
  const issueType = types.find((t) => t.name === "Task") || types[0];
  if (!issueType) {
    return { error: "Could not find an issue type in the Jira project." };
  }

  // ---- NEW: look for an existing open ticket with the same title ----
  const wantedSummary = String(summary || "ContextGuard finding").slice(0, 250);
  const existingRes = await api
    .asUser()
    .requestJira(route`/rest/api/3/search/jql`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jql: `project = "${project.key}" AND statusCategory != Done ORDER BY created DESC`,
        fields: ["summary"],
        maxResults: 100,
      }),
    });
  if (existingRes.ok) {
    const existingData = await existingRes.json();
    const match = (existingData.issues || []).find(
      (i) => i.fields && i.fields.summary === wantedSummary,
    );
    if (match) {
      let existingUrl = "";
      try {
        existingUrl = siteUrl + "/browse/" + match.key;
      } catch (e) {
        existingUrl = "";
      }
      return { key: match.key, url: existingUrl, existing: true };
    }
  } else {
    console.log(
      "Duplicate check failed:",
      existingRes.status,
      await existingRes.text(),
    );
  }
  // Step C: create the ticket
  const body = {
    fields: {
      project: { key: project.key },
      issuetype: { id: issueType.id },
      summary: String(summary || "ContextGuard finding").slice(0, 250),
      description: {
        type: "doc",
        version: 1,
        content: String(description || "")
          .split("\n")
          .filter((line) => line.trim().length > 0)
          .map((line) => ({
            type: "paragraph",
            content: [{ type: "text", text: line }],
          })),
      },
    },
  };

  const createRes = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!createRes.ok) {
    const text = await createRes.text();
    console.log("Create issue error:", createRes.status, text);
    return { error: `Jira refused the ticket (status ${createRes.status}).` };
  }

  const created = await createRes.json();
  let url = "";
  try {
    url = siteUrl + "/browse/" + created.key;
  } catch (e) {
    url = "";
  }
  return { key: created.key, url };
});
// =====================================================================
//  RAG: ask a question, answer from the docs, with warnings
// =====================================================================

const QUESTION_WORDS = new Set([
  "what",
  "which",
  "who",
  "whom",
  "whose",
  "when",
  "where",
  "why",
  "how",
  "does",
  "did",
  "are",
  "was",
  "the",
  "and",
  "for",
  "can",
  "our",
  "you",
  "your",
  "any",
  "get",
  "use",
  "should",
  "would",
  "could",
  "many",
  "much",
  "need",
  "needs",
  "tell",
  "about",
  "there",
  "have",
  "has",
  "with",
  "this",
  "that",
  "from",
  "per",
  "its",
  "not",
  "but",
  "all",
]);

// Break text into topic words (cut to 6 letters so "request" matches "requests")
function tokenize(text) {
  const words = text.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  return words
    .filter((w) => !QUESTION_WORDS.has(w) && !STOPWORDS.has(w))
    .map((w) => (w.length > 6 ? w.slice(0, 6) : w));
}

// Pick the sentence that best matches the question
function bestSentence(text, qTokens) {
  const all = text.split(/(?<=[.?!])\s+/).filter((s) => s.trim().length > 0);
  const statements = all.filter((s) => !s.trim().endsWith("?"));
  const sentences = statements.length > 0 ? statements : all;

  let best = sentences[0] || text;
  let bestScore = -1;
  for (const s of sentences) {
    const toks = new Set(tokenize(s));
    let score = 0;
    qTokens.forEach((t) => {
      if (toks.has(t)) score++;
    });
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best.trim().replace(/^A:\s*/, "");
}
// ---------- AI layer: ask Gemini to write a grounded explanation ----------
async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return { error: "No GEMINI_API_KEY is set." };
  }
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 500 },
    }),
  });

  if (!response.ok) {
    console.log("Gemini error:", response.status, await response.text());
    return { error: `Gemini returned status ${response.status}` };
  }

  const data = await response.json();
  const parts =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts;
  const text = parts ? parts.map((p) => p.text || "").join("") : "";
  return text
    ? { text: text.trim() }
    : { error: "Gemini returned an empty answer." };
}
``;

// ---------- AI layer v2: finds a working Gemini model automatically ----------
let cachedGeminiModel = null;

async function listGeminiModels(key) {
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    { headers: { "x-goog-api-key": key } },
  );
  if (!res.ok) {
    console.log("List models error:", res.status, await res.text());
    return [];
  }
  const data = await res.json();
  const names = (data.models || [])
    .filter((m) =>
      (m.supportedGenerationMethods || []).includes("generateContent"),
    )
    .map((m) => m.name.replace("models/", ""))
    .filter(
      (n) =>
        /flash/.test(n) &&
        !/(image|tts|audio|live|transcribe|robotics|computer|embed|thinking|exp)/.test(
          n,
        ),
    );
  const stable = names
    .filter((n) => !/preview/.test(n))
    .sort()
    .reverse();
  const preview = names
    .filter((n) => /preview/.test(n))
    .sort()
    .reverse();
  return [...stable, ...preview];
}

async function callGeminiAuto(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return { error: "No GEMINI_API_KEY is set." };
  }

  let candidates;
  if (process.env.GEMINI_MODEL) {
    candidates = [process.env.GEMINI_MODEL];
  } else if (cachedGeminiModel) {
    candidates = [cachedGeminiModel];
  } else {
    candidates = (await listGeminiModels(key)).slice(0, 4);
  }
  if (candidates.length === 0) {
    return { error: "No usable Gemini model found for this key." };
  }

  let lastError = "";
  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1500 },
      }),
    });

    if (!response.ok) {
      console.log(
        "Gemini error:",
        model,
        response.status,
        await response.text(),
      );
      lastError = `${model} returned status ${response.status}`;
      continue;
    }

    const data = await response.json();
    const parts =
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts;
    const text = parts ? parts.map((p) => p.text || "").join("") : "";
    if (text) {
      cachedGeminiModel = model;
      return { text: text.trim() };
    }
    lastError = `${model} gave an empty answer`;
  }
  return { error: `Gemini failed (${lastError})` };
}
resolver.define("askQuestion", async (req) => {
  const question = String((req.payload && req.payload.question) || "").trim();
  if (!question) {
    return { error: "Please type a question first." };
  }

  const loaded = await loadAllChunks(req);
  if (loaded.error) {
    return loaded;
  }
  const chunks = loaded.chunks;

  const qTokens = Array.from(new Set(tokenize(question)));
  if (qTokens.length === 0) {
    return { error: "Please ask a more specific question." };
  }

  // ---- RETRIEVE: rank every chunk against the question ----
  const chunkTokens = chunks.map((c) => tokenize(c.text + " " + c.title));
  const df = {};
  chunkTokens.forEach((tokens) => {
    new Set(tokens).forEach((t) => {
      df[t] = (df[t] || 0) + 1;
    });
  });
  const N = chunks.length;

  const scored = chunks
    .map((c, i) => {
      const tokens = chunkTokens[i];
      let score = 0;
      for (const t of qTokens) {
        const tf = tokens.filter((x) => x === t).length;
        if (tf > 0) {
          const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
          score += (idf * (tf * 2.2)) / (tf + 1.2);
        }
      }
      return { chunk: c, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0 || scored[0].score < 0.8) {
    return { question, notFound: true };
  }

  // keep the best chunk from up to 3 different pages
  const seen = new Set();
  const picked = [];
  for (const s of scored) {
    if (seen.has(s.chunk.pageId)) continue;
    if (s.score < scored[0].score * 0.4) break;
    seen.add(s.chunk.pageId);
    picked.push(s);
    if (picked.length === 3) break;
  }

  // full page text, used for the outdated check
  const pages = {};
  for (const c of chunks) {
    if (!pages[c.pageId])
      pages[c.pageId] = { text: "", lastEdited: c.lastEdited };
    pages[c.pageId].text += " " + c.text;
  }

  // ---- GROUND: build sources with the exact sentence ----
  const facts = picked.map((p) => extractFacts(p.chunk.text));
  const sources = picked.map((p) => {
    const page = pages[p.chunk.pageId];
    return {
      title: p.chunk.title,
      url: p.chunk.url,
      sentence: bestSentence(p.chunk.text, qTokens),
      quote: shorten(p.chunk.text, 220),
      outdatedReasons: findOutdatedReasons(page.text, page.lastEdited),
    };
  });

  // ---- VERIFY: do the sources disagree? are any outdated? ----
  const warnings = [];
  let conflictCount = 0;
  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      const reasons = compareFacts(facts[i], facts[j]);
      if (reasons.length > 0) {
        conflictCount++;
        warnings.push(
          `${sources[i].title} and ${sources[j].title} disagree: ${reasons.join("; ")}`,
        );
      }
    }
  }
  sources.forEach((s) => {
    if (s.outdatedReasons.length > 0) {
      warnings.push(
        `${s.title} may be outdated: ${s.outdatedReasons.join("; ")}`,
      );
    }
  });

  // ---- ANSWER ----
  const trusted = sources.filter((s) => s.outdatedReasons.length === 0);
  let answer;
  let note = "";
  if (conflictCount > 0 && trusted.length >= 2) {
    answer =
      "Your documents give different answers, so there is no single trustworthy answer. Check the sources below.";
  } else if (trusted.length > 0) {
    answer = trusted[0].sentence;
    if (trusted.length < sources.length) {
      note = `Answer taken from ${trusted[0].title}. Other sources look outdated, so they were not trusted.`;
    }
  } else {
    answer = sources[0].sentence;
    note = "Every matching source looks outdated, so please double-check this.";
  }

  const confidence =
    conflictCount > 0 ? "low" : warnings.length > 0 ? "medium" : "high";
  // ---- AI LAYER: Gemini writes a short explanation, using ONLY the sources ----
  let aiAnswer = "";
  let aiError = "";
  try {
    const sourceText = sources
      .map(
        (s, i) =>
          `[${i + 1}] ${s.title}: ${s.quote}` +
          (s.outdatedReasons.length > 0
            ? ` (WARNING: this page may be outdated: ${s.outdatedReasons.join("; ")})`
            : ""),
      )
      .join("\n");

    const prompt =
      "You are ContextGuard, an assistant that answers questions strictly from company documentation.\n" +
      "Rules: use ONLY the sources below. Do not use outside knowledge. " +
      "If the sources disagree, say clearly that they disagree and name the pages. " +
      "If a source is marked as possibly outdated, prefer the other source and say why. " +
      "If the sources do not contain the answer, say so. " +
      `Question: ${question}\n\nSources:\n${sourceText}`;

    const ai = await callGeminiRetry(prompt);
    if (ai.text) {
      aiAnswer = ai.text;
    } else {
      aiError = ai.error || "AI layer returned nothing.";
    }
  } catch (e) {
    console.log("AI layer failed:", String(e));
    aiError = "AI layer unavailable (the rule-based answer is shown instead).";
  }

  return {
    question,
    answer,
    note,
    confidence,
    warnings,
    sources,
    aiAnswer,
    aiError,
  };
});
// ---------- Suggest a fix for a finding (uses Gemini) ----------
resolver.define("suggestFix", async (req) => {
  const p = req.payload || {};
  const cut = (t) => String(t || "").slice(0, 700);
  let prompt;

  if (p.kind === "outdated") {
    prompt =
      "You are ContextGuard, an assistant that helps keep company documentation accurate.\n" +
      "A Confluence page may be outdated. Use ONLY the text below. Do not invent facts, numbers, versions or names. " +
      "Where you do not know the current value, write a placeholder like [CURRENT VERSION] for the owner to fill in.\n\n" +
      `Page: ${p.title}\nText: ${cut(p.quote)}\nWhy it was flagged: ${(p.reasons || []).join("; ")}\n\n` +
      "Answer in exactly this format, short and in plain language:\n" +
      "WHAT IS OUTDATED: one sentence.\n" +
      "PROPOSED FIX: the rewritten sentence or paragraph.\n" +
      "CHECK BEFORE PUBLISHING: one sentence on what a human must verify.";
  } else {
    prompt =
      "You are ContextGuard, an assistant that helps keep company documentation accurate.\n" +
      "Two Confluence pages contradict each other. Use ONLY the text below. Do not invent facts, numbers, versions or names. " +
      "If you cannot tell which page is right, say a human must decide.\n\n" +
      `Page A: ${p.titleA}${p.outdatedA ? " (flagged as possibly outdated)" : ""}\nText: ${cut(p.quoteA)}\n\n` +
      `Page B: ${p.titleB}${p.outdatedB ? " (flagged as possibly outdated)" : ""}\nText: ${cut(p.quoteB)}\n\n` +
      `Detected differences: ${(p.reasons || []).join("; ")}\n\n` +
      "Answer in exactly this format, short and in plain language:\n" +
      "LIKELY CORRECT: which page is more likely correct and why (or that a human must decide).\n" +
      "PROPOSED FIX: the corrected sentence or paragraph for the page that should change, and the exact title of that page (use the real page title, never a placeholder like [Page Name]; if a human must decide, write the proposed wording for BOTH pages).\n" +
      "CHECK BEFORE PUBLISHING: one sentence on what a human must verify.";
  }

  try {
    const ai = await callGeminiRetry(prompt);
    if (ai.text) {
      return { text: ai.text };
    }
    return { error: ai.error || "The AI did not return a suggestion." };
  } catch (e) {
    console.log("suggestFix failed:", String(e));
    return { error: "AI layer unavailable right now. Please try again." };
  }
});
// ---------- AI deep scan: find contradictions the rules cannot see ----------
resolver.define("aiConflictScan", async (req) => {
  const loaded = await loadAllChunks(req);
  if (loaded.error) {
    return loaded;
  }

  const pages = {};
  for (const c of loaded.chunks) {
    if (!pages[c.pageId]) {
      pages[c.pageId] = { title: c.title, url: c.url, text: "" };
    }
    pages[c.pageId].text += " " + c.text;
  }
  const list = Object.values(pages).slice(0, 15);
  if (list.length < 2) {
    return { findings: [], scanned: list.length, dropped: 0 };
  }

  const docs = list
    .map(
      (p, i) => `### PAGE ${i + 1}: ${p.title}\n${p.text.trim().slice(0, 900)}`,
    )
    .join("\n\n");

  const prompt =
    "You are ContextGuard. Below are pages from a company wiki. Find pairs of pages that CONTRADICT each other " +
    "(rules, numbers, dates, processes, policies, responsibilities). Ignore pages that merely cover different topics. " +
    "Use ONLY the text given. Return ONLY valid JSON, with no other words, in exactly this shape:\n" +
    '{"findings":[{"pageA":"<exact title>","pageB":"<exact title>","issue":"<one sentence>",' +
    '"quoteA":"<words copied exactly from page A, max 25 words>","quoteB":"<words copied exactly from page B, max 25 words>"}]}\n' +
    'Quotes must be copied word for word. At most 5 findings. If there are none, return {"findings":[]}.\n\n' +
    docs;

  let ai;
  try {
    ai = await callGeminiRetry(prompt);
  } catch (e) {
    console.log("aiConflictScan failed:", String(e));
    return { error: "AI layer unavailable right now. Please try again." };
  }
  if (!ai.text) {
    return { error: ai.error || "The AI did not return a result." };
  }

  let parsed;
  try {
    const clean = ai.text.replace(/```json|```/g, "").trim();
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    parsed = JSON.parse(clean.slice(start, end + 1));
  } catch (e) {
    console.log("Could not parse AI JSON:", ai.text);
    return {
      error: "The AI answer could not be read. Please click the button again.",
    };
  }

  // Keep a finding only if both quotes really exist in the pages
  const norm = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[“”"'`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const byTitle = {};
  list.forEach((p) => {
    byTitle[norm(p.title)] = p;
  });

  const findings = [];
  let dropped = 0;
  for (const f of parsed.findings || []) {
    const a = byTitle[norm(f.pageA)];
    const b = byTitle[norm(f.pageB)];
    const qa = norm(f.quoteA);
    const qb = norm(f.quoteB);
    if (
      a &&
      b &&
      a !== b &&
      qa.length > 5 &&
      qb.length > 5 &&
      norm(a.text).includes(qa) &&
      norm(b.text).includes(qb)
    ) {
      findings.push({
        titleA: a.title,
        urlA: a.url,
        quoteA: String(f.quoteA).trim(),
        titleB: b.title,
        urlB: b.url,
        quoteB: String(f.quoteB).trim(),
        issue: String(f.issue || "").trim(),
      });
    } else {
      dropped++;
    }
  }

  return { findings, scanned: list.length, dropped };
});
// ---------- AI layer v3: tries several models and retries when Google is busy ----------
async function callGeminiRetry(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return { error: "No GEMINI_API_KEY is set." };
  }

  let candidates;
  if (process.env.GEMINI_MODEL) {
    candidates = [process.env.GEMINI_MODEL];
  } else {
    const listed = await listGeminiModels(key);
    candidates = cachedGeminiModel
      ? [cachedGeminiModel, ...listed.filter((m) => m !== cachedGeminiModel)]
      : listed;
    candidates = candidates.slice(0, 4);
  }
  if (candidates.length === 0) {
    return { error: "No usable Gemini model found for this key." };
  }

  let lastError = "";
  for (const model of candidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1500 },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const parts =
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts;
        const text = parts ? parts.map((p) => p.text || "").join("") : "";
        if (text) {
          cachedGeminiModel = model;
          return { text: text.trim() };
        }
        lastError = `${model} gave an empty answer`;
        break;
      }

      const status = response.status;
      console.log("Gemini error:", model, status, await response.text());
      lastError = `${model} returned status ${status}`;
      if (status === 503 || status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      break;
    }
  }
  return { error: `Gemini failed (${lastError})` };
}
// ---------- Finds your real Jira site address for ticket links ----------
async function getJiraSiteUrl(req) {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/serverInfo`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const info = await res.json();
      if (info.baseUrl) {
        return String(info.baseUrl).replace(/\/$/, "");
      }
    }
  } catch (e) {
    console.log("serverInfo failed:", String(e));
  }
  if (req.context && req.context.siteUrl) {
    return String(req.context.siteUrl).replace(/\/$/, "");
  }
  // last-resort fallback: the demo site
  return "https://one-atlas-m4s5o.atlassian.net";
}
export const handler = resolver.getDefinitions();

import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";

const resolver = new Resolver();

// ---------- Helper 1: turn Confluence's HTML into plain text ----------
function htmlToText(html) {
  return (
    html
      // put a line break after paragraphs, headings, list items, line breaks
      .replace(/<\/(p|h[1-6]|li|tr|div)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      // remove every other tag
      .replace(/<[^>]+>/g, " ")
      // fix a few common special characters
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // tidy up extra spaces
      .replace(/[ \t]+/g, " ")
      .trim()
  );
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

// ---------- Old Hello World function (kept so the screen still works) ----------
resolver.define("getText", (req) => {
  console.log(req);
  return "Hello, world!";
});

// ---------- New function: read pages and return chunks ----------
resolver.define("getPages", async () => {
  const response = await api
    .asUser()
    .requestConfluence(route`/wiki/api/v2/pages?limit=10&body-format=storage`, {
      headers: { Accept: "application/json" },
    });

  if (!response.ok) {
    const errorText = await response.text();
    console.log("Confluence error:", response.status, errorText);
    return { error: `Confluence returned status ${response.status}` };
  }

  const data = await response.json();
  const baseUrl = data._links && data._links.base ? data._links.base : "";

  const chunks = [];
  for (const page of data.results) {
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

  return { pageCount: data.results.length, chunks };
});

export const handler = resolver.getDefinitions();

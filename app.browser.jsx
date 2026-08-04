const { useState, useRef, useEffect } = React;

// ---- Design tokens ----
// Color: Fog #E4E7E2 (bg) / Deep Ink #1C2321 (text) / Ink Navy #1B2A4A (panel)
//        Ochre #B8863B (accent, "stamp" color) / Moss #4A5D45 (secondary accent)
//        Slate #5B6670 (muted)
// Type: display = "Fraunces" (editorial serif for manuscript), body = "Inter",
//        utility/log = "IBM Plex Mono" (agent status rail reads like a lab log)
// Signature: vertical "agent rail" where each agent gets an ink-stamp mark,
//        rotated slightly, as it completes — like a librarian's date stamp
//        on a research folder.

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,500&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');`;

const STYLES = [
  { id: "blog", label: "Blog / article", hint: "Conversational, engaging, scannable" },
  { id: "academic", label: "Academic / report", hint: "Formal, structured, evidence-led" },
  { id: "brief", label: "Short summary brief", hint: "Tight, high-signal, ~200 words" },
];

const FONT_OPTIONS = [
  { id: "Times New Roman", label: "Times New Roman" },
  { id: "Georgia", label: "Georgia" },
  { id: "Calibri", label: "Calibri" },
  { id: "Arial", label: "Arial" },
  { id: "Cambria", label: "Cambria" },
];

const LANGUAGE_OPTIONS = ["English", "Urdu", "Arabic", "French", "Spanish", "Other"];

const AGENTS = [
  { id: "researcher", name: "Researcher", verb: "Researching" },
  { id: "writer", name: "Writer", verb: "Drafting" },
  { id: "editor", name: "Editor", verb: "Editing" },
  { id: "factcheck", name: "Fact-Checker", verb: "Verifying" },
  { id: "formatter", name: "Formatter", verb: "Structuring" },
  { id: "deck", name: "Deck Architect", verb: "Designing" },
];

const API_BASE_URL = "http://127.0.0.1:5000";

async function callAI({ system, messages, maxTokens = 2000, tools }) {
  const body = {
    model: "default",
    max_tokens: maxTokens,
    system,
    messages,
  };
  if (tools) body.tools = tools;

  const res = await fetch(`${API_BASE_URL}/api/ai/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`API error ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const payload = data?.data || data;
  const text = (payload?.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n\n")
    .trim();
  return text || payload?.text || "";
}

// ---------------------------------------------------------------------------
// User Management — accounts, profile, saved searches/papers, and history,
// backed by the artifact's window.storage key-value API. Accounts live in
// SHARED storage (so a username is a real identity anyone can log into from
// any session), while each account's library is namespaced by username
// within shared storage too. This is a client-only demo auth layer — the
// password hash is salted SHA-256 done in the browser, not a real backend,
// so treat it as good enough for a portfolio demo, not for real secrets.

const EMPTY_USER_DATA = { interests: [], savedSearches: [], savedPapers: [], history: [] };
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;

// Permanent super admin — checked in-code before touching storage, so it can
// never be registered over, edited, or deleted by anyone (there is no stored
// account record for it at all). NOTE for whoever ships this: hardcoding a
// real credential in client-side source means anyone who opens the file (or
// this artifact) can read it — fine for a personal/portfolio build, but this
// is not how you'd handle an admin credential in a real production app.
const SUPER_ADMIN_USERNAME = "usman farid";
const SUPER_ADMIN_PASSWORD = "usmaan&014";
const SUPER_ADMIN_KEY = normalizeUsername(SUPER_ADMIN_USERNAME);

function normalizeUsername(u) {
  return (u || "").trim().toLowerCase();
}

function genSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function storageGetSafe(key, shared) {
  try {
    const r = await window.storage.get(key, shared);
    return r ? r.value : null;
  } catch {
    return null;
  }
}

async function fetchAccount(usernameKey) {
  const raw = await storageGetSafe(`account:${usernameKey}`, true);
  return raw ? JSON.parse(raw) : null;
}

async function fetchUserData(usernameKey) {
  const raw = await storageGetSafe(`userdata:${usernameKey}`, true);
  return raw ? { ...EMPTY_USER_DATA, ...JSON.parse(raw) } : { ...EMPTY_USER_DATA };
}

async function persistUserDataToStorage(usernameKey, data) {
  await window.storage.set(`userdata:${usernameKey}`, JSON.stringify(data), true);
}

async function fetchAllAccounts() {
  const listing = await window.storage.list("account:", true);
  const keys = (listing && listing.keys) || [];
  const accounts = [];
  for (const key of keys) {
    const raw = await storageGetSafe(key, true);
    if (!raw) continue;
    const acct = JSON.parse(raw);
    accounts.push({ username: acct.username, fullName: acct.fullName, createdAt: acct.createdAt });
  }
  accounts.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return accounts;
}

async function adminDeleteUser(usernameKey) {
  await window.storage.delete(`account:${usernameKey}`, true).catch(() => {});
  await window.storage.delete(`userdata:${usernameKey}`, true).catch(() => {});
}


function mdToHtml(md) {
  if (!md) return "";
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let inList = false;

  const inline = (s) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");

  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      html += `<h3>${inline(line.slice(4))}</h3>`;
    } else if (line.startsWith("## ")) {
      closeList();
      html += `<h2>${inline(line.slice(3))}</h2>`;
    } else if (line.startsWith("# ")) {
      closeList();
      html += `<h1>${inline(line.slice(2))}</h1>`;
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`;
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

function buildAssignmentHtmlDoc({ titleText, meta, bodyHtml, font }) {
  const metaRows = [
    meta.studentName ? `<div><strong>Name:</strong> ${meta.studentName}</div>` : "",
    meta.courseName ? `<div><strong>Course / Subject:</strong> ${meta.courseName}</div>` : "",
    `<div><strong>Date:</strong> ${meta.date}</div>`,
  ]
    .filter(Boolean)
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${titleText}</title>
<style>
  body { font-family: '${font}', serif; font-size: 12pt; line-height: 1.6; color: #111; margin: 1in; }
  .title-page { text-align: center; margin-bottom: 48px; }
  .title-page h1 { font-size: 22pt; margin-bottom: 18px; }
  .title-page .meta { font-size: 12pt; line-height: 1.9; margin-top: 24px; }
  h1 { font-size: 18pt; margin-top: 28px; }
  h2 { font-size: 15pt; margin-top: 22px; }
  h3 { font-size: 13pt; margin-top: 16px; }
  p { margin: 10px 0; text-align: justify; }
  ul { margin: 10px 0; padding-left: 24px; }
</style>
</head>
<body>
  <div class="title-page">
    <h1>${titleText}</h1>
    <div class="meta">${metaRows}</div>
  </div>
  ${bodyHtml}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Presentation Creator — turns the Formatter's structured document + research
// into an in-app slide deck. Runs entirely client-side: a hand-rolled SVG
// chart renderer stands in for a charting library so the exact same markup
// can be reused for both the on-screen preview and the printable PDF export.
// (True native, chart-editable .pptx requires a real document library like
// python-pptx running outside the browser — see the note in the UI.)

const DECK_THEMES = {
  light: {
    bg: "#FFFFFF",
    bgAlt: "#EEF0EC",
    bandBg: "#1B2A4A",
    text: "#1C2321",
    muted: "#5B6670",
    onBand: "#F4F5F2",
    onBandMuted: "#B9C2CE",
    accent: "#B8863B",
    chartPalette: ["#B8863B", "#1B2A4A", "#4A5D45", "#8C6A9E", "#5B6670"],
    tableHeaderBg: "#1B2A4A",
    tableHeaderText: "#F4F5F2",
    gridLine: "#DDDDDD",
  },
  dark: {
    bg: "#1C2321",
    bgAlt: "#26302D",
    bandBg: "#12181A",
    text: "#F1F3EF",
    muted: "#AAB3AC",
    onBand: "#F4F5F2",
    onBandMuted: "#9AA3A0",
    accent: "#D9A75C",
    chartPalette: ["#D9A75C", "#7FA377", "#8FB2E0", "#C79FDB", "#AAB3AC"],
    tableHeaderBg: "#12181A",
    tableHeaderText: "#F4F5F2",
    gridLine: "#3A4340",
  },
};

function chunkArr(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// Pure-function SVG chart builder — no external chart library needed, and the
// same string works in the live preview (dangerouslySetInnerHTML) and in the
// printable export (raw HTML string).
function chartToSvg(section, theme, W = 760, H = 320) {
  const pad = { left: 46, right: 16, top: 14, bottom: 34 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const categories = section.categories || [];
  const series = section.series || [];
  const allVals = series.flatMap((s) => s.values || []);
  const maxVal = Math.max(...allVals, 1);
  const yMax = Math.ceil(maxVal * 1.15);
  const gridSteps = 4;

  let grid = "";
  for (let i = 0; i <= gridSteps; i++) {
    const v = Math.round((yMax / gridSteps) * i);
    const y = pad.top + innerH - (v / yMax) * innerH;
    grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${theme.gridLine}" stroke-width="1"/>`;
    grid += `<text x="${pad.left - 8}" y="${y + 4}" font-size="10" fill="${theme.muted}" text-anchor="end" font-family="Consolas, monospace">${v}</text>`;
  }

  let marks = "";
  let xLabels = "";
  const catCount = Math.max(categories.length, 1);

  if (section.chartType === "line") {
    const stepX = innerW / Math.max(catCount - 1, 1);
    series.forEach((ser, si) => {
      const color = theme.chartPalette[si % theme.chartPalette.length];
      const pts = (ser.values || []).map((v, i) => {
        const x = pad.left + i * stepX;
        const y = pad.top + innerH - (v / yMax) * innerH;
        return [x, y];
      });
      const path = pts.map((p) => p.join(",")).join(" ");
      marks += `<polyline points="${path}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
      pts.forEach(([x, y]) => (marks += `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`));
    });
    categories.forEach((c, i) => {
      const x = pad.left + i * stepX;
      xLabels += `<text x="${x}" y="${H - 10}" font-size="10.5" fill="${theme.muted}" text-anchor="middle" font-family="Inter, sans-serif">${c}</text>`;
    });
  } else {
    const groupW = innerW / catCount;
    const barCount = Math.max(series.length, 1);
    const barW = Math.min(38, (groupW * 0.62) / barCount);
    categories.forEach((c, i) => {
      series.forEach((ser, si) => {
        const v = (ser.values || [])[i] || 0;
        const bh = (v / yMax) * innerH;
        const x = pad.left + i * groupW + groupW / 2 - (barCount * barW) / 2 + si * barW;
        const y = pad.top + innerH - bh;
        const color = theme.chartPalette[si % theme.chartPalette.length];
        marks += `<rect x="${x}" y="${y}" width="${barW - 4}" height="${bh}" fill="${color}" rx="2"/>`;
        if (series.length === 1) {
          marks += `<text x="${x + (barW - 4) / 2}" y="${y - 6}" font-size="10.5" fill="${theme.muted}" text-anchor="middle" font-family="Consolas, monospace">${v}</text>`;
        }
      });
      xLabels += `<text x="${pad.left + i * groupW + groupW / 2}" y="${H - 10}" font-size="10.5" fill="${theme.muted}" text-anchor="middle" font-family="Inter, sans-serif">${c}</text>`;
    });
  }

  let legend = "";
  if (series.length > 1) {
    let lx = pad.left;
    const ly = H - 22;
    series.forEach((ser, si) => {
      const color = theme.chartPalette[si % theme.chartPalette.length];
      legend += `<rect x="${lx}" y="${ly}" width="9" height="9" fill="${color}" rx="1.5"/>`;
      legend += `<text x="${lx + 14}" y="${ly + 8.5}" font-size="10.5" fill="${theme.muted}" font-family="Inter, sans-serif">${ser.name}</text>`;
      lx += 14 + ser.name.length * 6.2 + 18;
    });
  }

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${grid}${marks}${xLabels}${legend}</svg>`;
}

// Flattens a slide spec into an ordered, numbered list of renderable slide
// descriptors — mirrors the structure of the standalone python-pptx notebook
// so a spec exported here can also be rendered natively there.
function buildSlidePlan(spec) {
  if (!spec) return [];
  const slides = [];
  slides.push({ kind: "title", data: spec.meta || {} });
  slides.push({ kind: "agenda", data: spec.agenda || [] });
  if (spec.introduction) slides.push({ kind: "intro", data: spec.introduction });
  (spec.sections || []).forEach((section) => {
    if (section.type === "bullets") {
      chunkArr(section.bullets || [], 6).forEach((group, gi) => {
        slides.push({
          kind: "bullets",
          data: { ...section, bullets: group, title: gi === 0 ? section.title : `${section.title} (cont.)` },
        });
      });
    } else {
      slides.push({ kind: section.type, data: section });
    }
  });
  if (spec.conclusion) slides.push({ kind: "conclusion", data: spec.conclusion });
  if (spec.references && spec.references.length) slides.push({ kind: "references", data: spec.references });
  slides.push({ kind: "closing", data: spec.closing || {} });
  return slides;
}

// ---------------------------------------------------------------------------
// Presentation Creator — real, downloadable .pptx export. pptxgenjs isn't in
// the default artifact import list, so it's fetched from cdnjs at call time
// and cached on window. Everything else (slide plan, theme, chart data) is
// reused from the on-screen deck preview above so the file matches what the
// user already reviewed.

const PPTX_FONTS = { heading: "Georgia", body: "Calibri", mono: "Consolas" };
let pptxLibPromise = null;

function loadPptxGenJS() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  if (pptxLibPromise) return pptxLibPromise;
  pptxLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pptxgenjs/3.12.0/pptxgen.bundle.js";
    script.onload = () => (window.PptxGenJS ? resolve(window.PptxGenJS) : reject(new Error("PptxGenJS failed to initialize")));
    script.onerror = () => reject(new Error("Could not load the presentation library from cdnjs."));
    document.head.appendChild(script);
  });
  return pptxLibPromise;
}

// Builds the system prompt for the Deck Architect agent — asks the AI provider for a
// strict JSON slide spec (same shape buildSlidePlan already understands).
function deckArchitectPrompt({ slideCountMode, slideCountManual, includeNotes }) {
  const countInstruction =
    slideCountMode === "manual"
      ? `Target approximately ${slideCountManual} total slides — combine or split sections so the final deck lands close to that count.`
      : "Choose a sensible total slide count based on how much content there is (typically 10-16 slides) — don't pad or over-compress.";
  const notesInstruction = includeNotes
    ? "For every section object, include a 'notes' field: 2-4 sentences of speaker notes expanding on what's on the slide."
    : "Omit the 'notes' field entirely.";

  return `You are the Deck Architect agent. Convert the supplied research/content into a JSON slide specification for a professional presentation. Return ONLY valid JSON, no markdown fences, no commentary.

Schema:
{
 "meta": {"title": "", "subtitle": "", "author": "", "organization": "", "date": ""},
 "agenda": ["short agenda item", ...],
 "introduction": {"title": "Introduction", "body": "1-2 tight paragraphs framing the problem/context"},
 "sections": [
   {"type": "bullets", "title": "", "bullets": ["max 6 short bullets, one idea each"]},
   {"type": "chart", "title": "", "chartType": "bar" or "line", "categories": ["..."], "series": [{"name": "", "values": [numbers]}], "insight": "one-line takeaway from the data"},
   {"type": "table", "title": "", "columns": ["..."], "rows": [["...", "..."]], "insight": "one-line takeaway"},
   {"type": "comparison", "title": "", "columns": ["..."], "rows": [["...", "..."]], "insight": "one-line takeaway"}
 ],
 "conclusion": {"title": "Key Takeaways", "bullets": ["max 5 bullets"]},
 "references": ["Author, Title, Year", ...],
 "closing": {"message": "short closing line", "contact": {"name": "", "email": "", "organization": ""}}
}

Rules: only use "chart" or "table"/"comparison" sections where the source material actually contains data worth visualizing — otherwise stick to "bullets". Max 5-6 bullets per bullets slide; split into multiple sections if there's more. Keep every field concise and presentation-ready, not essay prose. ${countInstruction} ${notesInstruction}`;
}

function stripJsonFences(text) {
  return (text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function addPptxHeaderFooter(slide, theme, pageNum, pageTotal) {
  slide.addText("LOGO", {
    x: 0.35, y: 6.95, w: 1.2, h: 0.35, fontFace: PPTX_FONTS.mono, fontSize: 9,
    color: theme.muted.replace("#", ""), align: "left",
  });
  slide.addText(`${pageNum} / ${pageTotal}`, {
    x: 11.8, y: 6.95, w: 1.1, h: 0.35, fontFace: PPTX_FONTS.mono, fontSize: 9,
    color: theme.muted.replace("#", ""), align: "right",
  });
  slide.addShape("line", {
    x: 0.35, y: 6.85, w: 12.6, h: 0, line: { color: theme.gridLine.replace("#", ""), width: 0.75 },
  });
}

function addPptxTable(slide, columns, rows, theme, y) {
  const header = columns.map((c) => ({
    text: c,
    options: { bold: true, color: theme.tableHeaderText.replace("#", ""), fill: { color: theme.tableHeaderBg.replace("#", "") } },
  }));
  const body = rows.map((r) => r.map((cell) => ({ text: String(cell) })));
  slide.addTable([header, ...body], {
    x: 0.6, y, w: 12.1, fontFace: PPTX_FONTS.body, fontSize: 12,
    color: theme.text.replace("#", ""), border: { type: "solid", color: theme.gridLine.replace("#", ""), pt: 0.75 },
    autoPage: false,
  });
}

function addPptxSlide(pptx, slide, idx, total, theme, includeNotes, meta) {
  const s = pptx.addSlide();
  s.background = { color: theme.bg.replace("#", "") };
  const notesText = includeNotes && slide.data && slide.data.notes;

  if (slide.kind === "title") {
    s.background = { color: theme.bandBg.replace("#", "") };
    s.addText(meta.title || "Untitled Presentation", {
      x: 0.8, y: 2.6, w: 11.7, h: 1.3, fontFace: PPTX_FONTS.heading, fontSize: 40, bold: true,
      color: theme.onBand.replace("#", ""), align: "center",
    });
    if (meta.subtitle) {
      s.addText(meta.subtitle, {
        x: 0.8, y: 3.9, w: 11.7, h: 0.7, fontFace: PPTX_FONTS.body, fontSize: 18,
        color: theme.onBandMuted.replace("#", ""), align: "center",
      });
    }
    s.addShape("line", { x: 5.66, y: 4.75, w: 2, h: 0, line: { color: theme.accent.replace("#", ""), width: 2.5 } });
    const metaLine = [meta.author, meta.organization, meta.date].filter(Boolean).join("  ·  ");
    if (metaLine) {
      s.addText(metaLine, {
        x: 0.8, y: 5.0, w: 11.7, h: 0.5, fontFace: PPTX_FONTS.mono, fontSize: 12,
        color: theme.onBandMuted.replace("#", ""), align: "center",
      });
    }
    return;
  }

  if (slide.kind === "closing") {
    s.background = { color: theme.bandBg.replace("#", "") };
    s.addText(slide.data.message || "Thank You", {
      x: 0.8, y: 2.6, w: 11.7, h: 1.1, fontFace: PPTX_FONTS.heading, fontSize: 34, bold: true,
      color: theme.onBand.replace("#", ""), align: "center",
    });
    const c = slide.data.contact || {};
    const lines = [c.name, c.organization, c.email].filter(Boolean).join("   ·   ");
    if (lines) {
      s.addText(lines, {
        x: 0.8, y: 3.9, w: 11.7, h: 0.6, fontFace: PPTX_FONTS.mono, fontSize: 13,
        color: theme.onBandMuted.replace("#", ""), align: "center",
      });
    }
    return;
  }

  // Non-band slides: shared title bar + header/footer chrome.
  const title =
    slide.data.title || (slide.kind === "agenda" ? "Agenda" : slide.kind === "references" ? "References" : slide.kind === "conclusion" ? "Key Takeaways" : "");
  s.addText(title, {
    x: 0.6, y: 0.4, w: 12.1, h: 0.7, fontFace: PPTX_FONTS.heading, fontSize: 26, bold: true,
    color: theme.text.replace("#", ""),
  });
  s.addShape("line", { x: 0.6, y: 1.15, w: 1.1, h: 0, line: { color: theme.accent.replace("#", ""), width: 3 } });
  addPptxHeaderFooter(s, theme, idx + 1, total);

  const bodyTop = 1.5;
  if (slide.kind === "agenda") {
    (slide.data || []).forEach((item, i) => {
      s.addText(`${i + 1}`, { x: 0.7, y: bodyTop + i * 0.62, w: 0.5, h: 0.5, fontFace: PPTX_FONTS.mono, fontSize: 15, color: theme.accent.replace("#", ""), bold: true });
      s.addText(item, { x: 1.3, y: bodyTop + i * 0.62, w: 11.0, h: 0.5, fontFace: PPTX_FONTS.body, fontSize: 16, color: theme.text.replace("#", "") });
    });
  } else if (slide.kind === "intro") {
    s.addText(slide.data.body || "", { x: 0.6, y: bodyTop, w: 12.1, h: 3.0, fontFace: PPTX_FONTS.body, fontSize: 16, color: theme.text.replace("#", ""), lineSpacing: 24 });
  } else if (slide.kind === "bullets") {
    const bulletText = (slide.data.bullets || []).map((b) => ({ text: b, options: { bullet: { code: "2022" }, breakLine: true, color: theme.text.replace("#", "") } }));
    s.addText(bulletText, { x: 0.8, y: bodyTop, w: 11.5, h: 4.6, fontFace: PPTX_FONTS.body, fontSize: 18, lineSpacing: 30 });
  } else if (slide.kind === "conclusion") {
    const bulletText = (slide.data.bullets || []).map((b) => ({ text: b, options: { bullet: { code: "2713" }, breakLine: true, color: theme.text.replace("#", ""), bold: true } }));
    s.addText(bulletText, { x: 0.8, y: bodyTop, w: 11.5, h: 4.6, fontFace: PPTX_FONTS.body, fontSize: 18, lineSpacing: 32 });
  } else if (slide.kind === "references") {
    const refText = (slide.data || []).map((r) => ({ text: r, options: { bullet: { code: "2022" }, breakLine: true, color: theme.text.replace("#", "") } }));
    s.addText(refText, { x: 0.8, y: bodyTop, w: 11.5, h: 4.6, fontFace: PPTX_FONTS.body, fontSize: 13, lineSpacing: 22 });
  } else if (slide.kind === "chart") {
    const chartType = slide.data.chartType === "line" ? pptx.ChartType.line : pptx.ChartType.bar;
    const chartData = (slide.data.series || []).map((ser) => ({ name: ser.name, labels: slide.data.categories || [], values: ser.values || [] }));
    s.addChart(chartType, chartData, {
      x: 0.7, y: bodyTop, w: 11.9, h: 4.1,
      chartColors: theme.chartPalette.map((c) => c.replace("#", "")),
      showLegend: chartData.length > 1, legendPos: "b",
      catAxisLabelColor: theme.muted.replace("#", ""), valAxisLabelColor: theme.muted.replace("#", ""),
      dataLabelColor: theme.muted.replace("#", ""), showValue: chartData.length === 1,
    });
    if (slide.data.insight) {
      s.addText(slide.data.insight, { x: 0.7, y: 5.75, w: 11.9, h: 0.5, fontFace: PPTX_FONTS.body, italic: true, fontSize: 13, color: theme.accent.replace("#", "") });
    }
  } else if (slide.kind === "table" || slide.kind === "comparison") {
    addPptxTable(s, slide.data.columns || [], slide.data.rows || [], theme, bodyTop);
    if (slide.data.insight) {
      s.addText(slide.data.insight, { x: 0.6, y: 6.3, w: 12.1, h: 0.5, fontFace: PPTX_FONTS.body, italic: true, fontSize: 13, color: theme.accent.replace("#", "") });
    }
  }

  if (notesText) s.addNotes(notesText);
}

function StampMark({ state }) {
  // state: "idle" | "active" | "done" | "error"
  const rotation = state === "done" ? "-4deg" : "0deg";
  return (
    <div
      style={{
        width: 34,
        height: 34,
        borderRadius: "50%",
        border: `2px solid ${
          state === "done" ? "#B8863B" : state === "error" ? "#9B4A3F" : state === "active" ? "#4A5D45" : "#B8BEB9"
        }`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        background: state === "done" ? "rgba(184,134,59,0.08)" : "transparent",
        transform: `rotate(${rotation})`,
        transition: "all 0.35s ease",
      }}
    >
      {state === "active" && (
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: "#4A5D45",
            animation: "pulse 1.1s ease-in-out infinite",
          }}
        />
      )}
      {state === "done" && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
          <path d="M4 12L10 18L20 6" stroke="#B8863B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {state === "error" && <span style={{ color: "#9B4A3F", fontFamily: "IBM Plex Mono, monospace", fontSize: 16 }}>!</span>}
    </div>
  );
}

function SlidePreview({ slide, theme, idx, total }) {
  const wrap = (children, bg = theme.bg, color = theme.text) => (
    <div style={{ width: "100%", height: "100%", background: bg, color, position: "relative", overflow: "hidden", fontFamily: "Inter, sans-serif" }}>
      {children}
    </div>
  );
  const chrome = (title) => (
    <>
      <div style={{ position: "absolute", top: 22, left: 30, right: 30, fontFamily: "Fraunces, serif", fontSize: 22, fontWeight: 600 }}>{title}</div>
      <div style={{ position: "absolute", top: 54, left: 30, width: 46, height: 3, background: theme.accent }} />
      <div style={{ position: "absolute", bottom: 12, left: 30, fontFamily: "IBM Plex Mono, monospace", fontSize: 10, color: theme.muted }}>LOGO</div>
      <div style={{ position: "absolute", bottom: 12, right: 30, fontFamily: "IBM Plex Mono, monospace", fontSize: 10, color: theme.muted }}>{idx + 1} / {total}</div>
      <div style={{ position: "absolute", bottom: 30, left: 30, right: 30, height: 1, background: theme.gridLine }} />
    </>
  );

  if (slide.kind === "title") {
    return wrap(
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 40px" }}>
        <div style={{ fontFamily: "Fraunces, serif", fontSize: 30, fontWeight: 600 }}>{slide.data.title || "Untitled Presentation"}</div>
        {slide.data.subtitle && <div style={{ marginTop: 12, fontSize: 15, color: theme.onBandMuted }}>{slide.data.subtitle}</div>}
        <div style={{ width: 50, height: 2.5, background: theme.accent, margin: "18px 0" }} />
        <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, color: theme.onBandMuted }}>
          {[slide.data.author, slide.data.organization, slide.data.date].filter(Boolean).join("  ·  ")}
        </div>
      </div>,
      theme.bandBg,
      theme.onBand
    );
  }
  if (slide.kind === "closing") {
    const c = slide.data.contact || {};
    return wrap(
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 40px" }}>
        <div style={{ fontFamily: "Fraunces, serif", fontSize: 26, fontWeight: 600 }}>{slide.data.message || "Thank You"}</div>
        <div style={{ marginTop: 12, fontFamily: "IBM Plex Mono, monospace", fontSize: 12, color: theme.onBandMuted }}>
          {[c.name, c.organization, c.email].filter(Boolean).join("   ·   ")}
        </div>
      </div>,
      theme.bandBg,
      theme.onBand
    );
  }
  if (slide.kind === "agenda") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome("Agenda")}
        {(slide.data || []).map((item, i) => (
          <div key={i} style={{ display: "flex", gap: 12, marginTop: 12, fontSize: 14 }}>
            <span style={{ fontFamily: "IBM Plex Mono, monospace", color: theme.accent, fontWeight: 600 }}>{i + 1}</span>
            <span>{item}</span>
          </div>
        ))}
      </div>
    );
  }
  if (slide.kind === "intro") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome(slide.data.title || "Introduction")}
        <div style={{ marginTop: 10, fontSize: 13.5, lineHeight: 1.7 }}>{slide.data.body}</div>
      </div>
    );
  }
  if (slide.kind === "bullets") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome(slide.data.title)}
        <ul style={{ marginTop: 12, paddingLeft: 18, fontSize: 14, lineHeight: 1.9 }}>
          {(slide.data.bullets || []).map((b, i) => <li key={i}>{b}</li>)}
        </ul>
      </div>
    );
  }
  if (slide.kind === "conclusion") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome(slide.data.title || "Key Takeaways")}
        <ul style={{ marginTop: 12, paddingLeft: 18, fontSize: 14, lineHeight: 1.9, listStyle: "none" }}>
          {(slide.data.bullets || []).map((b, i) => <li key={i} style={{ color: theme.accent, fontWeight: 600 }}>✓ <span style={{ color: theme.text, fontWeight: 400 }}>{b}</span></li>)}
        </ul>
      </div>
    );
  }
  if (slide.kind === "references") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome("References")}
        <ol style={{ marginTop: 12, paddingLeft: 18, fontSize: 11.5, lineHeight: 1.8, color: theme.muted }}>
          {(slide.data || []).map((r, i) => <li key={i}>{r}</li>)}
        </ol>
      </div>
    );
  }
  if (slide.kind === "chart") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome(slide.data.title)}
        <div style={{ marginTop: 10, height: 190 }} dangerouslySetInnerHTML={{ __html: chartToSvg(slide.data, theme, 700, 190) }} />
        {slide.data.insight && <div style={{ marginTop: 6, fontSize: 12, fontStyle: "italic", color: theme.accent }}>{slide.data.insight}</div>}
      </div>
    );
  }
  if (slide.kind === "table" || slide.kind === "comparison") {
    return wrap(
      <div style={{ position: "absolute", top: 76, left: 30, right: 30, bottom: 40 }}>
        {chrome(slide.data.title)}
        <table style={{ marginTop: 10, width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              {(slide.data.columns || []).map((c, i) => (
                <th key={i} style={{ background: theme.tableHeaderBg, color: theme.tableHeaderText, padding: "6px 8px", textAlign: "left" }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(slide.data.rows || []).map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td key={ci} style={{ padding: "6px 8px", borderBottom: `1px solid ${theme.gridLine}` }}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {slide.data.insight && <div style={{ marginTop: 8, fontSize: 12, fontStyle: "italic", color: theme.accent }}>{slide.data.insight}</div>}
      </div>
    );
  }
  return wrap(<div style={{ padding: 30 }}>—</div>);
}

function AuthGate({
  authMode, setAuthMode, authUsername, setAuthUsername, authPassword, setAuthPassword,
  authPassword2, setAuthPassword2, authFullName, setAuthFullName, authError, authLoading, onSubmit, onAdminSubmit,
}) {
  return (
    <div style={{ minHeight: "100vh", background: "#1B2A4A", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, sans-serif" }}>
      <style>{`${FONT_IMPORT}`}</style>
      <div style={{ width: 380, background: "#E4E7E2", borderRadius: 8, padding: "36px 32px", boxShadow: "0 20px 60px rgba(0,0,0,0.35)" }}>
        <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B", marginBottom: 6 }}>
          RESEARCH DESK
        </div>
        <h1 style={{ fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 24, margin: "0 0 22px 0", color: "#1C2321" }}>
          {authMode === "login" ? "Welcome back" : authMode === "admin" ? "Super admin access" : "Create your account"}
        </h1>

        {authMode === "admin" && (
          <div style={{ fontSize: 12.5, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", background: "#FFFFFF", border: "1px solid #D2D6D0", borderRadius: 4, padding: "9px 10px", marginBottom: 16 }}>
            Reserved for the super admin account only.
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
          {authMode === "register" && (
            <>
              <label style={{ fontSize: 12, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", display: "block", marginBottom: 6 }}>FULL NAME (OPTIONAL)</label>
              <input value={authFullName} onChange={(e) => setAuthFullName(e.target.value)} placeholder="Jane Doe"
                style={{ width: "100%", border: "1px solid #C7CBC5", borderRadius: 4, padding: "9px 10px", fontSize: 14, marginBottom: 14, fontFamily: "Inter, sans-serif" }} />
            </>
          )}
          <label style={{ fontSize: 12, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", display: "block", marginBottom: 6 }}>USERNAME</label>
          <input value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} placeholder={authMode === "admin" ? "Admin username" : "3-24 chars: letters, numbers, . _ -"} autoFocus
            style={{ width: "100%", border: "1px solid #C7CBC5", borderRadius: 4, padding: "9px 10px", fontSize: 14, marginBottom: 14, fontFamily: "Inter, sans-serif" }} />

          <label style={{ fontSize: 12, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", display: "block", marginBottom: 6 }}>PASSWORD</label>
          <input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder={authMode === "admin" ? "Admin password" : "At least 6 characters"}
            style={{ width: "100%", border: "1px solid #C7CBC5", borderRadius: 4, padding: "9px 10px", fontSize: 14, marginBottom: 14, fontFamily: "Inter, sans-serif" }} />

          {authMode === "register" && (
            <>
              <label style={{ fontSize: 12, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", display: "block", marginBottom: 6 }}>CONFIRM PASSWORD</label>
              <input type="password" value={authPassword2} onChange={(e) => setAuthPassword2(e.target.value)}
                style={{ width: "100%", border: "1px solid #C7CBC5", borderRadius: 4, padding: "9px 10px", fontSize: 14, marginBottom: 14, fontFamily: "Inter, sans-serif" }} />
            </>
          )}

          {authError && <div style={{ fontSize: 12.5, color: "#9B4A3F", fontFamily: "IBM Plex Mono, monospace", marginBottom: 12 }}>{authError}</div>}

          <button type="submit" disabled={authLoading}
            style={{
              width: "100%",
              background: authLoading ? "rgba(184,134,59,0.5)" : authMode === "admin" ? "#1B2A4A" : "#B8863B",
              color: authMode === "admin" ? "#E4E7E2" : "#1C2321",
              border: "none", borderRadius: 4, padding: "11px", fontFamily: "IBM Plex Mono, monospace", fontSize: 13, fontWeight: 500, letterSpacing: "0.05em", cursor: authLoading ? "default" : "pointer", marginTop: 4,
            }}>
            {authLoading ? "PLEASE WAIT…" : authMode === "login" ? "LOG IN" : authMode === "admin" ? "ADMIN LOG IN" : "REGISTER"}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: "center", fontSize: 13, color: "#5B6670" }}>
          {authMode === "admin" ? (
            <button
              onClick={() => setAuthMode("login")}
              style={{ background: "none", border: "none", color: "#4A5D45", textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: 0 }}
            >
              Back to user login
            </button>
          ) : (
            <>
              {authMode === "login" ? "New here?" : "Already have an account?"}{" "}
              <button
                onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); }}
                style={{ background: "none", border: "none", color: "#4A5D45", textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: 0 }}
              >
                {authMode === "login" ? "Create an account" : "Log in instead"}
              </button>
            </>
          )}
        </div>

        {authMode === "login" && (
          <div style={{ marginTop: 10, textAlign: "center" }}>
            <button
              onClick={() => { setAuthMode("admin"); onAdminSubmit(); }}
              style={{ background: "none", border: "none", color: "#5B6670", textDecoration: "underline", cursor: "pointer", fontSize: 11.5, fontFamily: "IBM Plex Mono, monospace", padding: 0 }}
            >
              Admin login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function UserPanel({ currentUser, userData, tab, setTab, onClose, onAddInterest, onRemoveInterest, newInterest, setNewInterest,
  onRemoveSearch, onLoadSearch, onRemovePaper, onLoadPaper, onClearHistory }) {
  const TABS = [
    { id: "profile", label: "Profile" },
    { id: "searches", label: `Saved Searches (${userData.savedSearches.length})` },
    { id: "papers", label: `Saved Papers (${userData.savedPapers.length})` },
    { id: "history", label: `History (${userData.history.length})` },
    ...(currentUser.role === "admin" ? [{ id: "admin", label: "Admin" }] : []),
  ];
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(28,35,33,0.45)", zIndex: 50, display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 420, maxWidth: "92vw", height: "100%", background: "#E4E7E2", boxShadow: "-12px 0 40px rgba(0,0,0,0.25)", overflowY: "auto", fontFamily: "Inter, sans-serif" }}>
        <div style={{ background: "#1B2A4A", color: "#E4E7E2", padding: "22px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.1em", color: "#B8863B" }}>MY RESEARCH</div>
              <div style={{ fontFamily: "Fraunces, serif", fontSize: 20, fontWeight: 600, marginTop: 4 }}>{currentUser.fullName || currentUser.username}</div>
            </div>
            <button onClick={onClose} style={{ background: "none", border: "none", color: "#E4E7E2", fontSize: 22, cursor: "pointer", lineHeight: 1 }}>×</button>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 18, flexWrap: "wrap" }}>
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)}
                style={{ fontSize: 11.5, padding: "6px 10px", borderRadius: 4, fontFamily: "IBM Plex Mono, monospace", cursor: "pointer",
                  background: tab === t.id ? "rgba(184,134,59,0.2)" : "transparent", border: `1px solid ${tab === t.id ? "#B8863B" : "rgba(228,231,226,0.25)"}`, color: "#E4E7E2" }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: "24px 24px 40px" }}>
          {tab === "profile" && (
            <div>
              <div style={{ fontSize: 13, color: "#5B6670", marginBottom: 16 }}>Username: <strong style={{ color: "#1C2321" }}>{currentUser.username}</strong></div>
              <label style={{ fontSize: 12, fontFamily: "IBM Plex Mono, monospace", color: "#5B6670", display: "block", marginBottom: 8 }}>RESEARCH INTERESTS</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                {userData.interests.length === 0 && <div style={{ fontSize: 13, color: "#9AA39E" }}>No interests added yet.</div>}
                {userData.interests.map((tag) => (
                  <span key={tag} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(74,93,69,0.12)", border: "1px solid #4A5D45", color: "#4A5D45", borderRadius: 14, padding: "4px 10px", fontSize: 12.5 }}>
                    {tag}
                    <button onClick={() => onRemoveInterest(tag)} style={{ background: "none", border: "none", color: "#4A5D45", cursor: "pointer", fontSize: 13, padding: 0 }}>×</button>
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input value={newInterest} onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onAddInterest(); } }}
                  placeholder="e.g. Air quality forecasting" style={{ flex: 1, border: "1px solid #C7CBC5", borderRadius: 4, padding: "8px 10px", fontSize: 13.5 }} />
                <button onClick={onAddInterest} style={{ background: "#1B2A4A", color: "#E4E7E2", border: "none", borderRadius: 4, padding: "8px 14px", fontSize: 12.5, fontFamily: "IBM Plex Mono, monospace", cursor: "pointer" }}>ADD</button>
              </div>
            </div>
          )}

          {tab === "searches" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {userData.savedSearches.length === 0 && <div style={{ fontSize: 13, color: "#9AA39E" }}>No saved searches yet — use "Save this search" on the left panel.</div>}
              {userData.savedSearches.map((s) => (
                <div key={s.id} style={{ background: "#fff", border: "1px solid #D2D6D0", borderRadius: 6, padding: "12px 14px" }}>
                  <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>{s.topic}</div>
                  <div style={{ fontSize: 11.5, color: "#5B6670", fontFamily: "IBM Plex Mono, monospace", marginBottom: 8 }}>{s.style} · {s.language} · {new Date(s.savedAt).toLocaleDateString()}</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => onLoadSearch(s)} style={{ fontSize: 11.5, background: "transparent", border: "1px solid #1B2A4A", color: "#1B2A4A", borderRadius: 4, padding: "5px 10px", cursor: "pointer", fontFamily: "IBM Plex Mono, monospace" }}>USE</button>
                    <button onClick={() => onRemoveSearch(s.id)} style={{ fontSize: 11.5, background: "transparent", border: "1px solid #9B4A3F", color: "#9B4A3F", borderRadius: 4, padding: "5px 10px", cursor: "pointer", fontFamily: "IBM Plex Mono, monospace" }}>REMOVE</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "papers" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {userData.savedPapers.length === 0 && <div style={{ fontSize: 13, color: "#9AA39E" }}>No saved papers yet — use "Save to My Papers" under a finished document.</div>}
              {userData.savedPapers.map((p) => (
                <div key={p.id} style={{ background: "#fff", border: "1px solid #D2D6D0", borderRadius: 6, padding: "12px 14px" }}>
                  <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>{p.title}</div>
                  <div style={{ fontSize: 11.5, color: "#5B6670", fontFamily: "IBM Plex Mono, monospace", marginBottom: 8 }}>{new Date(p.savedAt).toLocaleDateString()}</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => onLoadPaper(p)} style={{ fontSize: 11.5, background: "transparent", border: "1px solid #1B2A4A", color: "#1B2A4A", borderRadius: 4, padding: "5px 10px", cursor: "pointer", fontFamily: "IBM Plex Mono, monospace" }}>OPEN</button>
                    <button onClick={() => onRemovePaper(p.id)} style={{ fontSize: 11.5, background: "transparent", border: "1px solid #9B4A3F", color: "#9B4A3F", borderRadius: 4, padding: "5px 10px", cursor: "pointer", fontFamily: "IBM Plex Mono, monospace" }}>REMOVE</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "admin" && <AdminUserList />}
        </div>
      </div>
    </div>
  );
}

function AdminUserList() {
  const [accounts, setAccounts] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function refresh() {
    setLoading(true);
    setErr("");
    try {
      setAccounts(await fetchAllAccounts());
    } catch (e) {
      setErr(e.message || "Could not load the user list.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleDelete(username) {
    setLoading(true);
    try {
      await adminDeleteUser(username);
      await refresh();
    } catch (e) {
      setErr(e.message || "Could not delete that account.");
      setLoading(false);
    }
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 13, color: "#5B6670" }}>All registered accounts (excludes the permanent super admin, which is not stored).</div>
        <button onClick={refresh} disabled={loading} style={{ fontSize: 11.5, background: "transparent", border: "1px solid #1B2A4A", color: "#1B2A4A", borderRadius: 4, padding: "5px 10px", cursor: loading ? "default" : "pointer", fontFamily: "IBM Plex Mono, monospace", flexShrink: 0, marginLeft: 10 }}>
          {loading ? "…" : "REFRESH"}
        </button>
      </div>
      {err && <div style={{ fontSize: 12.5, color: "#9B4A3F", fontFamily: "IBM Plex Mono, monospace", marginBottom: 12 }}>{err}</div>}
      {accounts && accounts.length === 0 && <div style={{ fontSize: 13, color: "#9AA39E" }}>No regular users have registered yet.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {(accounts || []).map((a) => (
          <div key={a.username} style={{ background: "#fff", border: "1px solid #D2D6D0", borderRadius: 6, padding: "12px 14px" }}>
            <div style={{ fontSize: 14, fontWeight: 500 }}>{a.fullName || a.username}</div>
            <div style={{ fontSize: 11.5, color: "#5B6670", fontFamily: "IBM Plex Mono, monospace", marginBottom: 8 }}>
              @{a.username} · joined {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : "—"}
            </div>
            <button onClick={() => handleDelete(a.username)} disabled={loading}
              style={{ fontSize: 11.5, background: "transparent", border: "1px solid #9B4A3F", color: "#9B4A3F", borderRadius: 4, padding: "5px 10px", cursor: loading ? "default" : "pointer", fontFamily: "IBM Plex Mono, monospace" }}>
              DELETE ACCOUNT
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

window.ResearchWritingAssistant = function ResearchWritingAssistant() {
  // --- User Management ---
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState(null); // { username, fullName }
  const [authMode, setAuthMode] = useState("login");
  const [authUsername, setAuthUsername] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authPassword2, setAuthPassword2] = useState("");
  const [authFullName, setAuthFullName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [userData, setUserData] = useState(EMPTY_USER_DATA);
  const [showUserPanel, setShowUserPanel] = useState(false);
  const [userPanelTab, setUserPanelTab] = useState("profile");
  const [newInterest, setNewInterest] = useState("");

  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState("blog");
  const [language, setLanguage] = useState("English");
  const [customLanguage, setCustomLanguage] = useState("");
  const [docFont, setDocFont] = useState("Times New Roman");
  const [studentName, setStudentName] = useState("");
  const [courseName, setCourseName] = useState("");
  const [running, setRunning] = useState(false);
  const [statuses, setStatuses] = useState({
    researcher: "idle",
    writer: "idle",
    editor: "idle",
    factcheck: "idle",
    formatter: "idle",
    deck: "idle",
  });
  const [research, setResearch] = useState("");
  const [draft, setDraft] = useState("");
  const [final, setFinal] = useState("");
  const [verification, setVerification] = useState("");
  const [formatted, setFormatted] = useState("");
  const [wikiResults, setWikiResults] = useState([]);
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiError, setWikiError] = useState("");
  const [slideSpec, setSlideSpec] = useState(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [deckTheme, setDeckTheme] = useState("light");
  const [deckMode, setDeckMode] = useState("fromResearch"); // "fromResearch" | "custom"
  const [deckCustomInput, setDeckCustomInput] = useState("");
  const [deckTitle, setDeckTitle] = useState("");
  const [deckSubtitle, setDeckSubtitle] = useState("");
  const [deckAuthor, setDeckAuthor] = useState("");
  const [deckOrg, setDeckOrg] = useState("");
  const [deckContactEmail, setDeckContactEmail] = useState("");
  const [deckSlideCountMode, setDeckSlideCountMode] = useState("auto"); // "auto" | "manual"
  const [deckSlideCountManual, setDeckSlideCountManual] = useState(12);
  const [deckIncludeNotes, setDeckIncludeNotes] = useState(true);
  const [deckGenerating, setDeckGenerating] = useState(false);
  const [deckDownloading, setDeckDownloading] = useState(false);
  const [deckError, setDeckError] = useState("");
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState({
    researcher: false,
    writer: false,
    editor: false,
    factcheck: false,
    formatter: false,
    deck: false,
  });
  const [copied, setCopied] = useState(false);
  const outputRef = useRef(null);

  useEffect(() => {
    (async () => {
      const last = await storageGetSafe("lastUsername", false);
      if (last) setAuthUsername(last);
      setAuthChecked(true);
    })();
  }, []);

  async function persistAndSetUserData(next) {
    setUserData(next);
    if (currentUser) {
      try {
        await persistUserDataToStorage(currentUser.username, next);
      } catch {
        setAuthError("Could not save — your library changes may not persist.");
      }
    }
  }

  // Standalone admin-only auth check, independent of authMode. Reads
  // whatever is currently in the username/password fields at call time,
  // so it works both from the dedicated admin-screen submit AND from a
  // single click on the "Admin login" quick link on the regular screen
  // (no need to switch screens first, then submit a second time).
  async function attemptAdminLogin() {
    setAuthError("");
    const uname = normalizeUsername(authUsername);
    if (uname !== SUPER_ADMIN_KEY) {
      setAuthError("This login is reserved for the super admin.");
      return;
    }
    setAuthLoading(true);
    try {
      if (authPassword !== SUPER_ADMIN_PASSWORD) {
        setAuthError("Incorrect password.");
        return;
      }
      if (!window.storage) {
        setAuthError("Storage isn't available in this preview — this only works when run as an AI artifact.");
        return;
      }
      await window.storage.set("lastUsername", SUPER_ADMIN_KEY, false).catch(() => {});
      setCurrentUser({ username: SUPER_ADMIN_KEY, fullName: "Usman Farid", role: "admin" });
      setUserData(await fetchUserData(SUPER_ADMIN_KEY));
      setAuthPassword("");
      setAuthPassword2("");
    } catch (e) {
      setAuthError((e && e.message) || "Something went wrong logging in as admin.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAuthSubmit() {
    setAuthError("");
    const uname = normalizeUsername(authUsername);

    // Dedicated admin-only login screen — only the reserved super admin
    // username may authenticate here; everything else is rejected before
    // it ever touches storage or falls through to normal login/register.
    if (authMode === "admin") {
      await attemptAdminLogin();
      return;
    }

    // Reserved, permanent super admin — also honored from the regular
    // login form (so existing behavior keeps working), never touches storage.
    if (uname === SUPER_ADMIN_KEY) {
      if (authMode === "register") {
        setAuthError("This username is reserved.");
        return;
      }
      setAuthLoading(true);
      try {
        if (authPassword !== SUPER_ADMIN_PASSWORD) {
          setAuthError("Incorrect password.");
          return;
        }
        if (!window.storage) {
          setAuthError("Storage isn't available in this preview — this only works when run as an AI artifact.");
          return;
        }
        await window.storage.set("lastUsername", SUPER_ADMIN_KEY, false).catch(() => {});
        setCurrentUser({ username: SUPER_ADMIN_KEY, fullName: "Usman Farid", role: "admin" });
        setUserData(await fetchUserData(SUPER_ADMIN_KEY));
        setAuthPassword("");
        setAuthPassword2("");
      } catch (e) {
        setAuthError((e && e.message) || "Something went wrong logging in as admin.");
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (!USERNAME_RE.test(uname)) {
      setAuthError("Username must be 3-24 characters: letters, numbers, . _ -");
      return;
    }
    if (authPassword.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === "register") {
        if (authPassword !== authPassword2) {
          setAuthError("Passwords don't match.");
          return;
        }
        const existing = await fetchAccount(uname);
        if (existing) {
          setAuthError("That username is already taken.");
          return;
        }
        const salt = genSalt();
        const passwordHash = await hashPassword(authPassword, salt);
        const account = { username: uname, fullName: authFullName.trim(), salt, passwordHash, createdAt: Date.now() };
        await window.storage.set(`account:${uname}`, JSON.stringify(account), true);
        await persistUserDataToStorage(uname, EMPTY_USER_DATA);
        await window.storage.set("lastUsername", uname, false);
        setCurrentUser({ username: uname, fullName: account.fullName, role: "user" });
        setUserData(EMPTY_USER_DATA);
      } else {
        const account = await fetchAccount(uname);
        if (!account) {
          setAuthError("No account with that username. Try registering instead.");
          return;
        }
        const hash = await hashPassword(authPassword, account.salt);
        if (hash !== account.passwordHash) {
          setAuthError("Incorrect password.");
          return;
        }
        await window.storage.set("lastUsername", uname, false);
        setCurrentUser({ username: uname, fullName: account.fullName, role: "user" });
        setUserData(await fetchUserData(uname));
      }
      setAuthPassword("");
      setAuthPassword2("");
    } catch (e) {
      setAuthError(e.message || "Something went wrong — please try again.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    setCurrentUser(null);
    setUserData(EMPTY_USER_DATA);
    setAuthPassword("");
    setShowUserPanel(false);
  }

  function addInterest() {
    const val = newInterest.trim();
    if (!val || userData.interests.includes(val)) return;
    persistAndSetUserData({ ...userData, interests: [...userData.interests, val] });
    setNewInterest("");
  }
  function removeInterest(tag) {
    persistAndSetUserData({ ...userData, interests: userData.interests.filter((t) => t !== tag) });
  }

  function saveCurrentSearch() {
    if (!topic.trim()) return;
    const entry = { id: `${Date.now()}`, topic, style, language: language === "Other" ? customLanguage || "English" : language, savedAt: Date.now() };
    persistAndSetUserData({ ...userData, savedSearches: [entry, ...userData.savedSearches].slice(0, 50) });
  }
  function removeSavedSearch(id) {
    persistAndSetUserData({ ...userData, savedSearches: userData.savedSearches.filter((s) => s.id !== id) });
  }
  function loadSearch(s) {
    setTopic(s.topic);
    setStyle(s.style);
    if (LANGUAGE_OPTIONS.includes(s.language)) {
      setLanguage(s.language);
    } else {
      setLanguage("Other");
      setCustomLanguage(s.language);
    }
    setShowUserPanel(false);
  }

  function saveCurrentPaper() {
    if (!formatted) return;
    const entry = { id: `${Date.now()}`, title: extractTitle(formatted), content: formatted, topic, savedAt: Date.now() };
    persistAndSetUserData({ ...userData, savedPapers: [entry, ...userData.savedPapers].slice(0, 50) });
  }
  function removeSavedPaper(id) {
    persistAndSetUserData({ ...userData, savedPapers: userData.savedPapers.filter((p) => p.id !== id) });
  }
  function loadPaper(p) {
    setFormatted(p.content);
    setShowUserPanel(false);
  }
  function clearHistory() {
    persistAndSetUserData({ ...userData, history: [] });
  }

  useEffect(() => {
    if (formatted && outputRef.current) {
      outputRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [formatted]);

  const setStatus = (id, s) => setStatuses((prev) => ({ ...prev, [id]: s }));

  async function searchWikipedia() {
    if (!topic.trim()) {
      setWikiError("Enter a topic to search on Wikipedia.");
      return;
    }
    setWikiError("");
    setWikiResults([]);
    setWikiLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/wikipedia/search?q=${encodeURIComponent(topic)}&limit=5`);
      if (!res.ok) {
        throw new Error(`Wikipedia search failed (${res.status})`);
      }
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Wikipedia search failed");
      }
      setWikiResults(json.data || []);
    } catch (e) {
      setWikiError((e && e.message) || "Wikipedia search failed.");
    } finally {
      setWikiLoading(false);
    }
  }

  async function runPipeline() {
    if (!topic.trim() || running) return;
    setRunning(true);
    setError("");
    setResearch("");
    setDraft("");
    setFinal("");
    setVerification("");
    setFormatted("");
    setWikiError("");
    setSlideSpec(null);
    setSlideIndex(0);
    setStatuses({ researcher: "idle", writer: "idle", editor: "idle", factcheck: "idle", formatter: "idle", deck: "idle" });
    setExpanded({ researcher: false, writer: false, editor: false, factcheck: false, formatter: false, deck: false });

    try {
      // --- Researcher ---
      setStatus("researcher", "active");
      const researchNotes = await callAI({
        system:
          "You are a diligent research agent. Use web search to gather current, accurate, well-sourced information on the user's topic. Return concise findings as a bulleted list of facts, each with its source noted in parentheses. Prioritize recent, credible sources. Do not write prose paragraphs, just tight bullet points. Aim for 8-14 bullets.",
        messages: [{ role: "user", content: `Research this topic thoroughly: ${topic}` }],
        maxTokens: 1800,
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      });
      setResearch(researchNotes);
      setStatus("researcher", "done");

      // --- Writer ---
      setStatus("writer", "active");
      const styleObj = STYLES.find((s) => s.id === style);
      const effectiveLanguage = language === "Other" ? customLanguage.trim() || "English" : language;
      const draftText = await callAI({
        system: `You are a skilled writer. Using the supplied research notes, write a complete piece on the given topic in the "${styleObj.label}" style: ${styleObj.hint}. Write the entire piece in ${effectiveLanguage}. Write only the piece itself (with a title), no meta-commentary. Ground claims in the research notes provided; do not invent facts.`,
        messages: [
          {
            role: "user",
            content: `Topic: ${topic}\n\nResearch notes:\n${researchNotes}\n\nWrite the piece now, in ${effectiveLanguage}.`,
          },
        ],
        maxTokens: 2200,
      });
      setDraft(draftText);
      setStatus("writer", "done");

      // --- Editor ---
      setStatus("editor", "active");
      const editedText = await callAI({
        system:
          "You are a meticulous editor. Improve the draft's clarity, flow, and tightness without changing its factual content or overall structure. Fix any awkward phrasing, redundancy, or weak transitions. Return only the final, polished piece — no notes about what you changed.",
        messages: [{ role: "user", content: `Draft to edit:\n\n${draftText}` }],
        maxTokens: 2200,
      });
      setFinal(editedText);
      setStatus("editor", "done");

      // --- Fact-Checker ---
      setStatus("factcheck", "active");
      const verificationReport = await callAI({
        system:
          "You are a rigorous fact-checking agent. You will be given a finished piece of writing. Identify the specific factual claims in it (statistics, dates, names, events, causal claims, attributions). For each notable claim, search the web to verify it — prioritize authoritative and scholarly sources: Google Scholar results, peer-reviewed journal articles, .edu and .gov sites, and established news/reference sources, in addition to general Google search results. Then report back in this format:\n\n" +
          "For each claim: the claim (short), a status of VERIFIED / UNVERIFIED / DISPUTED, and a one-line note naming the corroborating or conflicting source. " +
          "After the claim list, give a short 'Overall assessment' paragraph summarizing how reliable the piece is and flagging anything that should be corrected before publishing. Be concise — this is a verification log, not prose commentary.",
        messages: [
          {
            role: "user",
            content: `Verify the factual claims in this piece, searching Google and Google Scholar-type sources for corroboration:\n\n${editedText}`,
          },
        ],
        maxTokens: 1800,
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      });
      setVerification(verificationReport);
      setStatus("factcheck", "done");

      // --- Formatter ---
      setStatus("formatter", "active");
      const structuredDoc = await callAI({
        system:
          `You are a document formatting agent. Convert the supplied piece into a clean, well-structured, assignment-ready document, written in ${effectiveLanguage}. ` +
          "Use Markdown heading syntax only: a single '# ' title line, '## ' for each major section (choose sensible sections for the content, e.g. Introduction, relevant body sections, Conclusion), and '### ' for any sub-points. " +
          "Use '- ' for bullet lists where useful. End with a '## References' section listing the sources drawn from the research notes and verification report, one per line, formatted consistently (Author/Publication, Title, Year where available). " +
          "Keep wording precise, well-organized, and free of grammar or terminology errors. Do not add any commentary outside the document itself, and do not wrap the output in code fences.",
        messages: [
          {
            role: "user",
            content: `Topic: ${topic}\n\nFinal piece:\n${editedText}\n\nResearch notes (for sourcing the References section):\n${researchNotes}\n\nVerification notes (for sourcing check):\n${verificationReport}`,
          },
        ],
        maxTokens: 2400,
      });
      setFormatted(structuredDoc);
      setStatus("formatter", "done");

      if (currentUser) {
        const historyEntry = { id: `${Date.now()}`, topic, style: styleObj.label, language: effectiveLanguage, completedAt: Date.now() };
        persistAndSetUserData({ ...userData, history: [historyEntry, ...userData.history].slice(0, 100) });
      }
    } catch (e) {
      setError(e.message || "Something went wrong.");
      setStatuses((prev) => {
        const updated = { ...prev };
        for (const k of Object.keys(updated)) {
          if (updated[k] === "active") updated[k] = "error";
        }
        return updated;
      });
    } finally {
      setRunning(false);
    }
  }

  function handleCopy() {
    if (!formatted) return;
    navigator.clipboard?.writeText(formatted).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  function extractTitle(md) {
    const match = (md || "").match(/^#\s+(.+)$/m);
    return match ? match[1].trim() : topic || "Assignment";
  }

  function slugify(s) {
    return (s || "assignment")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60) || "assignment";
  }

  function buildFullDoc() {
    const titleText = extractTitle(formatted);
    // Strip the leading "# Title" line from the body since it's shown on the title page.
    const bodyMd = (formatted || "").replace(/^#\s+.+\n?/, "");
    const bodyHtml = mdToHtml(bodyMd);
    const meta = {
      studentName: studentName.trim(),
      courseName: courseName.trim(),
      date: new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }),
    };
    return { titleText, html: buildAssignmentHtmlDoc({ titleText, meta, bodyHtml, font: docFont }) };
  }

  function handleDownloadWord() {
    if (!formatted) return;
    const { titleText, html } = buildFullDoc();
    const blob = new Blob([html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(titleText)}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handlePrintPdf() {
    if (!formatted) return;
    const { html } = buildFullDoc();
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.onload = () => {
      win.focus();
      win.print();
    };
  }

  async function generateDeck() {
    const sourceText = deckMode === "custom" ? deckCustomInput : formatted || final || draft || research;
    if (!sourceText || !sourceText.trim()) {
      setDeckError("Add some research content first, or paste content/JSON in custom mode.");
      return;
    }
    setDeckGenerating(true);
    setDeckError("");
    setSlideSpec(null);
    setSlideIndex(0);
    setStatus("deck", "active");
    setExpanded((p) => ({ ...p, deck: false }));

    try {
      const raw = await callAI({
        system: deckArchitectPrompt({
          slideCountMode: deckSlideCountMode,
          slideCountManual: deckSlideCountManual,
          includeNotes: deckIncludeNotes,
        }),
        messages: [
          {
            role: "user",
            content: `Source content:\n${sourceText}\n\nPreferred title (use if sensible): ${deckTitle || extractTitle(formatted) || topic}\nSubtitle: ${deckSubtitle}\nAuthor: ${deckAuthor}\nOrganization: ${deckOrg}\nClosing contact email: ${deckContactEmail}\n\nReturn the JSON slide spec now.`,
          },
        ],
        maxTokens: 3000,
      });
      const parsed = JSON.parse(stripJsonFences(raw));
      parsed.meta = {
        title: deckTitle || parsed.meta?.title || extractTitle(formatted) || topic,
        subtitle: deckSubtitle || parsed.meta?.subtitle || "",
        author: deckAuthor || parsed.meta?.author || "",
        organization: deckOrg || parsed.meta?.organization || "",
        date: new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }),
      };
      if (deckContactEmail) {
        parsed.closing = parsed.closing || {};
        parsed.closing.contact = { ...(parsed.closing.contact || {}), email: deckContactEmail };
      }
      setSlideSpec(parsed);
      setStatus("deck", "done");
    } catch (e) {
      setDeckError(e.message || "Could not generate the presentation spec — try again.");
      setStatus("deck", "error");
    } finally {
      setDeckGenerating(false);
    }
  }

  async function handleDownloadPptx() {
    if (!slideSpec) return;
    setDeckDownloading(true);
    setDeckError("");
    try {
      const PptxGenJSLib = await loadPptxGenJS();
      const pptx = new PptxGenJSLib();
      pptx.defineLayout({ name: "RW_16x9", width: 13.33, height: 7.5 });
      pptx.layout = "RW_16x9";
      pptx.author = slideSpec.meta?.author || "";
      pptx.company = slideSpec.meta?.organization || "";
      pptx.title = slideSpec.meta?.title || "Presentation";

      const theme = DECK_THEMES[deckTheme];
      const plan = buildSlidePlan(slideSpec);
      plan.forEach((slide, idx) => addPptxSlide(pptx, slide, idx, plan.length, theme, deckIncludeNotes, slideSpec.meta));

      await pptx.writeFile({ fileName: `${slugify(slideSpec.meta?.title || topic)}.pptx` });
    } catch (e) {
      setDeckError(e.message || "Could not export the .pptx file.");
    } finally {
      setDeckDownloading(false);
    }
  }

  const contentFor = (id) =>
    id === "researcher"
      ? research
      : id === "writer"
      ? draft
      : id === "editor"
      ? final
      : id === "factcheck"
      ? verification
      : id === "deck"
      ? slideSpec
        ? JSON.stringify(slideSpec, null, 2)
        : ""
      : formatted;

  if (!authChecked) {
    return <div style={{ minHeight: "100vh", background: "#1B2A4A" }} />;
  }

  if (!currentUser) {
    return (
      <AuthGate
        authMode={authMode} setAuthMode={setAuthMode}
        authUsername={authUsername} setAuthUsername={setAuthUsername}
        authPassword={authPassword} setAuthPassword={setAuthPassword}
        authPassword2={authPassword2} setAuthPassword2={setAuthPassword2}
        authFullName={authFullName} setAuthFullName={setAuthFullName}
        authError={authError} authLoading={authLoading} onSubmit={handleAuthSubmit} onAdminSubmit={attemptAdminLogin}
      />
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#E4E7E2",
        color: "#1C2321",
        fontFamily: "Inter, sans-serif",
        padding: "0",
      }}
    >
      {showUserPanel && (
        <UserPanel
          currentUser={currentUser} userData={userData} tab={userPanelTab} setTab={setUserPanelTab}
          onClose={() => setShowUserPanel(false)}
          onAddInterest={addInterest} onRemoveInterest={removeInterest}
          newInterest={newInterest} setNewInterest={setNewInterest}
          onRemoveSearch={removeSavedSearch} onLoadSearch={loadSearch}
          onRemovePaper={removeSavedPaper} onLoadPaper={loadPaper}
          onClearHistory={clearHistory}
        />
      )}
      <style>{`
        ${FONT_IMPORT}
        * { box-sizing: border-box; }
        @keyframes pulse {
          0%, 100% { transform: scale(0.85); opacity: 0.6; }
          50% { transform: scale(1.15); opacity: 1; }
        }
        .rw-input:focus, .rw-select:focus, .rw-btn:focus-visible {
          outline: 2px solid #4A5D45;
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
        }
        .rw-grid {
          display: grid;
          grid-template-columns: 340px 1fr;
          gap: 0;
          min-height: 100vh;
        }
        @media (max-width: 760px) {
          .rw-grid { grid-template-columns: 1fr; }
        }
        .rw-panel-card {
          border: 1px solid rgba(228,231,226,0.18);
          background: rgba(255,255,255,0.06);
          border-radius: 14px;
          padding: 12px 13px;
          margin-bottom: 16px;
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.04);
        }
        .rw-workflow-shell {
          background: linear-gradient(180deg, #f7f8f4 0%, #eef2ea 100%);
          border-radius: 24px;
          border: 1px solid #d8dcd5;
          box-shadow: 0 12px 30px rgba(27,42,74,0.08);
        }
        .rw-output-shell {
          background: #ffffff;
          border: 1px solid #d6dcd3;
          border-radius: 18px;
          padding: 24px;
          box-shadow: 0 8px 20px rgba(27,42,74,0.05);
        }
        .rw-doc-body h1, .rw-doc-body h2, .rw-doc-body h3 {
          font-family: 'Fraunces', serif;
          color: #1C2321;
          margin: 26px 0 10px;
          line-height: 1.3;
        }
        .rw-doc-body h1 { font-size: 20px; }
        .rw-doc-body h2 { font-size: 18px; border-bottom: 1px solid #E4E7E2; padding-bottom: 6px; }
        .rw-doc-body h3 { font-size: 16px; color: #4A5D45; }
        .rw-doc-body p { margin: 0 0 14px; text-align: justify; }
        .rw-doc-body ul { margin: 0 0 14px; padding-left: 22px; }
        .rw-doc-body li { margin-bottom: 6px; }
        .rw-doc-body h2:first-child, .rw-doc-body h1:first-child { margin-top: 0; }
      `}</style>

      <div
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 24px", background: "#12181A", color: "#E4E7E2",
        }}
      >
        <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 12, color: "#B8BEB9" }}>
          Signed in as <strong style={{ color: "#E4E7E2" }}>{currentUser.fullName || currentUser.username}</strong>
          {currentUser.role === "admin" && (
            <span style={{ marginLeft: 10, background: "#B8863B", color: "#1C2321", borderRadius: 3, padding: "2px 7px", fontSize: 10, letterSpacing: "0.06em" }}>
              SUPER ADMIN
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={() => setShowUserPanel(true)}
            style={{ background: "transparent", border: "1px solid #B8863B", color: "#E4E7E2", borderRadius: 4, padding: "6px 12px", fontSize: 12, fontFamily: "IBM Plex Mono, monospace", cursor: "pointer" }}
          >
            MY RESEARCH
          </button>
          <button
            onClick={handleLogout}
            style={{ background: "transparent", border: "1px solid rgba(228,231,226,0.3)", color: "#E4E7E2", borderRadius: 4, padding: "6px 12px", fontSize: 12, fontFamily: "IBM Plex Mono, monospace", cursor: "pointer" }}
          >
            LOG OUT
          </button>
        </div>
      </div>
      <div className="rw-grid">
        {/* Left control panel */}
        <div
          style={{
            background: "#1B2A4A",
            color: "#E4E7E2",
            padding: "32px 28px",
            borderRight: "1px solid rgba(228,231,226,0.12)",
          }}
        >
          <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B", marginBottom: 6 }}>
            RESEARCH DESK
          </div>
          <h1
            style={{
              fontFamily: "Fraunces, serif",
              fontWeight: 600,
              fontSize: 28,
              lineHeight: 1.15,
              margin: "0 0 14px 0",
            }}
          >
            Writing Assistant
          </h1>

          <div className="rw-panel-card" style={{ marginBottom: 18 }}>
            <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.08em", color: "#B8863B" }}>
              WORKFLOW
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.5, marginTop: 6, color: "#E4E7E2" }}>
              Shape a research-backed document and presentation from one prompt.
            </div>
          </div>

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            TOPIC
          </label>
          <textarea
            className="rw-input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. The state of fusion energy research in 2026"
            rows={3}
            disabled={running}
            style={{
              width: "100%",
              background: "rgba(228,231,226,0.06)",
              border: "1px solid rgba(228,231,226,0.25)",
              borderRadius: 4,
              color: "#E4E7E2",
              padding: "10px 12px",
              fontFamily: "Inter, sans-serif",
              fontSize: 14,
              resize: "vertical",
              marginBottom: 20,
            }}
          />

          <div className="rw-panel-card">
            <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
              OUTPUT STYLE
            </label>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  className="rw-btn"
                  onClick={() => !running && setStyle(s.id)}
                  disabled={running}
                  style={{
                    textAlign: "left",
                    background: style === s.id ? "rgba(184,134,59,0.15)" : "transparent",
                    border: `1px solid ${style === s.id ? "#B8863B" : "rgba(228,231,226,0.22)"}`,
                    borderRadius: 8,
                    padding: "10px 12px",
                    color: "#E4E7E2",
                    cursor: running ? "default" : "pointer",
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{s.label}</div>
                  <div style={{ fontSize: 12, color: "#9AA39E", marginTop: 2 }}>{s.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            OUTPUT LANGUAGE
          </label>
          <select
            className="rw-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={running}
            style={{
              width: "100%",
              background: "rgba(228,231,226,0.06)",
              border: "1px solid rgba(228,231,226,0.25)",
              borderRadius: 4,
              color: "#E4E7E2",
              padding: "9px 10px",
              fontFamily: "Inter, sans-serif",
              fontSize: 14,
              marginBottom: language === "Other" ? 10 : 20,
            }}
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l} value={l} style={{ color: "#1C2321" }}>
                {l}
              </option>
            ))}
          </select>
          {language === "Other" && (
            <input
              className="rw-input"
              value={customLanguage}
              onChange={(e) => setCustomLanguage(e.target.value)}
              placeholder="e.g. Portuguese"
              disabled={running}
              style={{
                width: "100%",
                background: "rgba(228,231,226,0.06)",
                border: "1px solid rgba(228,231,226,0.25)",
                borderRadius: 4,
                color: "#E4E7E2",
                padding: "9px 10px",
                fontFamily: "Inter, sans-serif",
                fontSize: 14,
                marginBottom: 20,
              }}
            />
          )}

          <div style={{ height: 1, background: "rgba(228,231,226,0.12)", margin: "6px 0 20px" }} />

          <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B", marginBottom: 12 }}>
            ASSIGNMENT DOCUMENT
          </div>

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            NAME (OPTIONAL)
          </label>
          <input
            className="rw-input"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="For the title page"
            disabled={running}
            style={{
              width: "100%",
              background: "rgba(228,231,226,0.06)",
              border: "1px solid rgba(228,231,226,0.25)",
              borderRadius: 4,
              color: "#E4E7E2",
              padding: "9px 10px",
              fontFamily: "Inter, sans-serif",
              fontSize: 14,
              marginBottom: 14,
            }}
          />

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            COURSE / SUBJECT (OPTIONAL)
          </label>
          <input
            className="rw-input"
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            placeholder="For the title page"
            disabled={running}
            style={{
              width: "100%",
              background: "rgba(228,231,226,0.06)",
              border: "1px solid rgba(228,231,226,0.25)",
              borderRadius: 4,
              color: "#E4E7E2",
              padding: "9px 10px",
              fontFamily: "Inter, sans-serif",
              fontSize: 14,
              marginBottom: 14,
            }}
          />

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            DOCUMENT FONT
          </label>
          <select
            className="rw-select"
            value={docFont}
            onChange={(e) => setDocFont(e.target.value)}
            disabled={running}
            style={{
              width: "100%",
              background: "rgba(228,231,226,0.06)",
              border: "1px solid rgba(228,231,226,0.25)",
              borderRadius: 4,
              color: "#E4E7E2",
              padding: "9px 10px",
              fontFamily: "Inter, sans-serif",
              fontSize: 14,
              marginBottom: 26,
            }}
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id} style={{ color: "#1C2321" }}>
                {f.label}
              </option>
            ))}
          </select>

          <div style={{ height: 1, background: "rgba(228,231,226,0.12)", margin: "6px 0 20px" }} />

          <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B", marginBottom: 12 }}>
            PRESENTATION CREATOR
          </div>

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            SOURCE
          </label>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {[
              { id: "fromResearch", label: "Pipeline output" },
              { id: "custom", label: "Paste content" },
            ].map((o) => (
              <button
                key={o.id}
                className="rw-btn"
                onClick={() => setDeckMode(o.id)}
                style={{
                  flex: 1,
                  fontSize: 12,
                  padding: "8px 6px",
                  background: deckMode === o.id ? "rgba(184,134,59,0.15)" : "transparent",
                  border: `1px solid ${deckMode === o.id ? "#B8863B" : "rgba(228,231,226,0.22)"}`,
                  borderRadius: 4,
                  color: "#E4E7E2",
                  cursor: "pointer",
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
          {deckMode === "custom" && (
            <textarea
              className="rw-input"
              value={deckCustomInput}
              onChange={(e) => setDeckCustomInput(e.target.value)}
              placeholder="Paste research text, bullet points, or structured JSON here"
              rows={4}
              style={{
                width: "100%",
                background: "rgba(228,231,226,0.06)",
                border: "1px solid rgba(228,231,226,0.25)",
                borderRadius: 4,
                color: "#E4E7E2",
                padding: "10px 12px",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 12.5,
                resize: "vertical",
                marginBottom: 14,
              }}
            />
          )}

          <input
            className="rw-input"
            value={deckTitle}
            onChange={(e) => setDeckTitle(e.target.value)}
            placeholder="Presentation title (optional)"
            style={{ width: "100%", background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "9px 10px", fontFamily: "Inter, sans-serif", fontSize: 13, marginBottom: 10 }}
          />
          <input
            className="rw-input"
            value={deckSubtitle}
            onChange={(e) => setDeckSubtitle(e.target.value)}
            placeholder="Subtitle (optional)"
            style={{ width: "100%", background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "9px 10px", fontFamily: "Inter, sans-serif", fontSize: 13, marginBottom: 10 }}
          />
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input
              className="rw-input"
              value={deckAuthor}
              onChange={(e) => setDeckAuthor(e.target.value)}
              placeholder="Author"
              style={{ flex: 1, background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "9px 10px", fontFamily: "Inter, sans-serif", fontSize: 13 }}
            />
            <input
              className="rw-input"
              value={deckOrg}
              onChange={(e) => setDeckOrg(e.target.value)}
              placeholder="Organization"
              style={{ flex: 1, background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "9px 10px", fontFamily: "Inter, sans-serif", fontSize: 13 }}
            />
          </div>
          <input
            className="rw-input"
            value={deckContactEmail}
            onChange={(e) => setDeckContactEmail(e.target.value)}
            placeholder="Contact email (for closing slide)"
            style={{ width: "100%", background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "9px 10px", fontFamily: "Inter, sans-serif", fontSize: 13, marginBottom: 14 }}
          />

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            SLIDE COUNT
          </label>
          <div style={{ display: "flex", gap: 8, marginBottom: 14, alignItems: "center" }}>
            <button
              className="rw-btn"
              onClick={() => setDeckSlideCountMode("auto")}
              style={{
                flex: 1, fontSize: 12, padding: "8px 6px",
                background: deckSlideCountMode === "auto" ? "rgba(184,134,59,0.15)" : "transparent",
                border: `1px solid ${deckSlideCountMode === "auto" ? "#B8863B" : "rgba(228,231,226,0.22)"}`,
                borderRadius: 4, color: "#E4E7E2", cursor: "pointer",
              }}
            >
              Auto
            </button>
            <button
              className="rw-btn"
              onClick={() => setDeckSlideCountMode("manual")}
              style={{
                flex: 1, fontSize: 12, padding: "8px 6px",
                background: deckSlideCountMode === "manual" ? "rgba(184,134,59,0.15)" : "transparent",
                border: `1px solid ${deckSlideCountMode === "manual" ? "#B8863B" : "rgba(228,231,226,0.22)"}`,
                borderRadius: 4, color: "#E4E7E2", cursor: "pointer",
              }}
            >
              Manual
            </button>
            {deckSlideCountMode === "manual" && (
              <input
                type="number"
                min={5}
                max={30}
                value={deckSlideCountManual}
                onChange={(e) => setDeckSlideCountManual(Number(e.target.value) || 12)}
                style={{ width: 56, background: "rgba(228,231,226,0.06)", border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, color: "#E4E7E2", padding: "8px 6px", fontFamily: "IBM Plex Mono, monospace", fontSize: 13 }}
              />
            )}
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontFamily: "Inter, sans-serif", color: "#E4E7E2", marginBottom: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={deckIncludeNotes} onChange={(e) => setDeckIncludeNotes(e.target.checked)} />
            Include speaker notes
          </label>

          <label style={{ fontSize: 13, fontFamily: "IBM Plex Mono, monospace", color: "#B8BEB9", display: "block", marginBottom: 8 }}>
            THEME
          </label>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {["light", "dark"].map((t) => (
              <button
                key={t}
                className="rw-btn"
                onClick={() => setDeckTheme(t)}
                style={{
                  flex: 1, fontSize: 12, padding: "8px 6px", textTransform: "capitalize",
                  background: deckTheme === t ? "rgba(184,134,59,0.15)" : "transparent",
                  border: `1px solid ${deckTheme === t ? "#B8863B" : "rgba(228,231,226,0.22)"}`,
                  borderRadius: 4, color: "#E4E7E2", cursor: "pointer",
                }}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            className="rw-btn"
            onClick={generateDeck}
            disabled={deckGenerating || (deckMode === "fromResearch" && !formatted && !final && !draft && !research)}
            style={{
              width: "100%",
              background: deckGenerating ? "rgba(184,134,59,0.35)" : "transparent",
              color: "#E4E7E2",
              border: "1px solid #B8863B",
              borderRadius: 4,
              padding: "11px",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 13,
              letterSpacing: "0.04em",
              cursor: deckGenerating ? "default" : "pointer",
              marginBottom: 8,
            }}
          >
            {deckGenerating ? "DESIGNING DECK…" : "GENERATE PRESENTATION"}
          </button>

          {deckError && (
            <div style={{ fontSize: 12, color: "#E8A896", fontFamily: "IBM Plex Mono, monospace" }}>{deckError}</div>
          )}

          <div style={{ height: 1, background: "rgba(228,231,226,0.12)", margin: "20px 0" }} />

          <button
            className="rw-btn"
            onClick={searchWikipedia}
            disabled={wikiLoading || !topic.trim()}
            style={{
              width: "100%",
              background: wikiLoading || !topic.trim() ? "rgba(184,134,59,0.35)" : "#B8863B",
              color: "#1C2321",
              border: "none",
              borderRadius: 4,
              padding: "12px",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 13,
              letterSpacing: "0.06em",
              fontWeight: 500,
              cursor: wikiLoading || !topic.trim() ? "default" : "pointer",
            }}
          >
            {wikiLoading ? "SEARCHING WIKIPEDIA…" : "SEARCH WIKIPEDIA"}
          </button>

          {wikiError && (
            <div style={{ marginTop: 12, fontSize: 13, color: "#E8A896", fontFamily: "IBM Plex Mono, monospace" }}>
              {wikiError}
            </div>
          )}

          <button
            className="rw-btn"
            onClick={runPipeline}
            disabled={running || !topic.trim()}
            style={{
              width: "100%",
              background: running || !topic.trim() ? "rgba(184,134,59,0.35)" : "#B8863B",
              color: "#1C2321",
              border: "none",
              borderRadius: 4,
              padding: "12px",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 13,
              letterSpacing: "0.06em",
              fontWeight: 500,
              cursor: running || !topic.trim() ? "default" : "pointer",
              marginTop: 12,
            }}
          >
            {running ? "RUNNING…" : "RUN PIPELINE"}
          </button>

          <button
            className="rw-btn"
            onClick={saveCurrentSearch}
            disabled={!topic.trim()}
            style={{
              width: "100%", marginTop: 8, background: "transparent", color: "#B8BEB9",
              border: "1px solid rgba(228,231,226,0.25)", borderRadius: 4, padding: "9px",
              fontFamily: "IBM Plex Mono, monospace", fontSize: 12, letterSpacing: "0.04em",
              cursor: !topic.trim() ? "default" : "pointer",
            }}
          >
            SAVE THIS SEARCH
          </button>

          {error && (
            <div style={{ marginTop: 16, fontSize: 13, color: "#E8A896", fontFamily: "IBM Plex Mono, monospace" }}>
              {error}
            </div>
          )}
        </div>

        {/* Right: agent rail + output */}
        <div style={{ padding: "32px 32px 40px", width: "100%" }}>
          <div className="rw-workflow-shell" style={{ padding: "22px 22px 8px", marginBottom: 20 }}>
            <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.08em", color: "#B8863B", marginBottom: 8 }}>
              WORKFLOW TRACK
            </div>
            <div style={{ fontFamily: "Fraunces, serif", fontSize: 22, fontWeight: 600, color: "#1C2321", marginBottom: 8 }}>
              Live research-to-output pipeline
            </div>
            <div style={{ fontSize: 14, color: "#5B6670", lineHeight: 1.6, marginBottom: 16 }}>
              Each step appears here as the system builds your document and presentation.
            </div>
          </div>

          {(wikiLoading || wikiError || wikiResults.length > 0) && (
            <div className="rw-output-shell" style={{ marginBottom: 20, padding: "18px 20px" }}>
              <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B", marginBottom: 10 }}>
                WIKIPEDIA RESEARCH
              </div>
              {wikiLoading ? (
                <div style={{ color: "#5B6670", fontSize: 14 }}>Searching Wikipedia…</div>
              ) : wikiError ? (
                <div style={{ color: "#A8453D", fontSize: 14 }}>{wikiError}</div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {wikiResults.map((item) => (
                    <div key={item.title} style={{ padding: "12px 14px", background: "#F7F8F4", border: "1px solid #E4E7E2", borderRadius: 8 }}>
                      <a href={item.url} target="_blank" rel="noreferrer" style={{ color: "#1B2A4A", fontWeight: 600, textDecoration: "none", display: "block", marginBottom: 4 }}>
                        {item.title}
                      </a>
                      <div style={{ color: "#4A5D45", fontSize: 13, lineHeight: 1.55 }}>{item.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ marginBottom: 40 }}>
            {AGENTS.map((agent, i) => (
              <div key={agent.id} style={{ display: "flex", gap: 16, position: "relative" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <StampMark state={statuses[agent.id]} />
                  {i < AGENTS.length - 1 && (
                    <div
                      style={{
                        width: 2,
                        flexGrow: 1,
                        minHeight: 28,
                        background: statuses[agent.id] === "done" ? "#B8863B" : "#C7CBC5",
                        margin: "2px 0",
                        transition: "background 0.3s ease",
                      }}
                    />
                  )}
                </div>
                <div style={{ paddingBottom: 28, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                    <span style={{ fontFamily: "Fraunces, serif", fontSize: 17, fontWeight: 600 }}>{agent.name}</span>
                    <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, color: "#5B6670", letterSpacing: "0.05em" }}>
                      {statuses[agent.id] === "active"
                        ? agent.verb.toUpperCase() + "…"
                        : statuses[agent.id] === "done"
                        ? "COMPLETE"
                        : statuses[agent.id] === "error"
                        ? "FAILED"
                        : "WAITING"}
                    </span>
                  </div>
                  {statuses[agent.id] === "done" && contentFor(agent.id) && (
                    <button
                      className="rw-btn"
                      onClick={() => setExpanded((p) => ({ ...p, [agent.id]: !p[agent.id] }))}
                      style={{
                        marginTop: 6,
                        background: "none",
                        border: "none",
                        padding: 0,
                        color: "#4A5D45",
                        fontSize: 13,
                        cursor: "pointer",
                        fontFamily: "Inter, sans-serif",
                        textDecoration: "underline",
                      }}
                    >
                      {expanded[agent.id]
                        ? "Hide notes"
                        : agent.id === "researcher"
                        ? "Show research notes"
                        : agent.id === "factcheck"
                        ? "Show verification report"
                        : "Show text"}
                    </button>
                  )}
                  {expanded[agent.id] && contentFor(agent.id) && (
                    <pre
                      style={{
                        marginTop: 10,
                        whiteSpace: "pre-wrap",
                        fontFamily:
                          agent.id === "researcher" || agent.id === "factcheck"
                            ? "IBM Plex Mono, monospace"
                            : "Inter, sans-serif",
                        fontSize: 13,
                        lineHeight: 1.6,
                        background: "#FFFFFF",
                        border: "1px solid #D2D6D0",
                        borderRadius: 4,
                        padding: "14px 16px",
                        color: "#333A36",
                        maxHeight: 260,
                        overflowY: "auto",
                      }}
                    >
                      {contentFor(agent.id)}
                    </pre>
                  )}
                </div>
              </div>
            ))}
          </div>

          {!running && !formatted && !error && (
            <div style={{ color: "#5B6670", fontSize: 14, fontFamily: "Inter, sans-serif", maxWidth: 440 }}>
              Enter a topic and pick a style on the left. The Researcher will search the web, the Writer will draft,
              the Editor will polish, the Fact-Checker will verify, and the Formatter will turn it into a structured,
              well-managed assignment document — you'll see each step land here.
            </div>
          )}

          {formatted && (
            <div ref={outputRef}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
                <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B" }}>
                  ASSIGNMENT — {docFont.toUpperCase()} · {(language === "Other" ? customLanguage || "English" : language).toUpperCase()}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="rw-btn"
                    onClick={handleCopy}
                    style={{
                      background: "transparent",
                      color: "#1B2A4A",
                      border: "1px solid #1B2A4A",
                      borderRadius: 4,
                      padding: "7px 12px",
                      fontSize: 12,
                      fontFamily: "IBM Plex Mono, monospace",
                      cursor: "pointer",
                    }}
                  >
                    {copied ? "COPIED" : "COPY TEXT"}
                  </button>
                  <button
                    className="rw-btn"
                    onClick={handlePrintPdf}
                    style={{
                      background: "transparent",
                      color: "#1B2A4A",
                      border: "1px solid #1B2A4A",
                      borderRadius: 4,
                      padding: "7px 12px",
                      fontSize: 12,
                      fontFamily: "IBM Plex Mono, monospace",
                      cursor: "pointer",
                    }}
                  >
                    SAVE AS PDF
                  </button>
                  <button
                    className="rw-btn"
                    onClick={handleDownloadWord}
                    style={{
                      background: "#1B2A4A",
                      color: "#E4E7E2",
                      border: "none",
                      borderRadius: 4,
                      padding: "7px 14px",
                      fontSize: 12,
                      fontFamily: "IBM Plex Mono, monospace",
                      cursor: "pointer",
                    }}
                  >
                    DOWNLOAD .DOC
                  </button>
                  <button
                    className="rw-btn"
                    onClick={saveCurrentPaper}
                    style={{
                      background: "transparent",
                      color: "#4A5D45",
                      border: "1px solid #4A5D45",
                      borderRadius: 4,
                      padding: "7px 12px",
                      fontSize: 12,
                      fontFamily: "IBM Plex Mono, monospace",
                      cursor: "pointer",
                    }}
                  >
                    SAVE TO MY PAPERS
                  </button>
                </div>
              </div>

              <div
                className="rw-output-shell"
                style={{
                  fontFamily: `${docFont}, serif`,
                  fontSize: 15.5,
                  lineHeight: 1.75,
                  color: "#1C2321",
                }}
              >
                <div style={{ textAlign: "center", marginBottom: 28, paddingBottom: 22, borderBottom: "1px solid #E4E7E2" }}>
                  <div style={{ fontFamily: "Fraunces, serif", fontSize: 24, fontWeight: 600, marginBottom: 10 }}>
                    {extractTitle(formatted)}
                  </div>
                  <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 12, color: "#5B6670", lineHeight: 1.9 }}>
                    {studentName && <div>{studentName}</div>}
                    {courseName && <div>{courseName}</div>}
                    <div>{new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</div>
                  </div>
                </div>
                <div
                  className="rw-doc-body"
                  dangerouslySetInnerHTML={{ __html: mdToHtml(formatted.replace(/^#\s+.+\n?/, "")) }}
                />
              </div>
            </div>
          )}

          {slideSpec && (() => {
            const plan = buildSlidePlan(slideSpec);
            const theme = DECK_THEMES[deckTheme];
            const current = plan[Math.min(slideIndex, plan.length - 1)];
            return (
              <div style={{ marginTop: 40 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
                  <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.12em", color: "#B8863B" }}>
                    PRESENTATION — {plan.length} SLIDES · {deckTheme.toUpperCase()}
                  </div>
                  <button
                    className="rw-btn"
                    onClick={handleDownloadPptx}
                    disabled={deckDownloading}
                    style={{
                      background: "#1B2A4A",
                      color: "#E4E7E2",
                      border: "none",
                      borderRadius: 4,
                      padding: "7px 14px",
                      fontSize: 12,
                      fontFamily: "IBM Plex Mono, monospace",
                      cursor: deckDownloading ? "default" : "pointer",
                    }}
                  >
                    {deckDownloading ? "BUILDING…" : "DOWNLOAD .PPTX"}
                  </button>
                </div>

                <div style={{ border: "1px solid #D2D6D0", borderRadius: 6, overflow: "hidden", aspectRatio: "16 / 9", maxWidth: 760 }}>
                  <SlidePreview slide={current} theme={theme} idx={slideIndex} total={plan.length} />
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 12 }}>
                  <button
                    className="rw-btn"
                    onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                    disabled={slideIndex === 0}
                    style={{ background: "transparent", border: "1px solid #1B2A4A", color: "#1B2A4A", borderRadius: 4, padding: "6px 12px", fontSize: 12, fontFamily: "IBM Plex Mono, monospace", cursor: slideIndex === 0 ? "default" : "pointer" }}
                  >
                    ← PREV
                  </button>
                  <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 12, color: "#5B6670" }}>
                    Slide {slideIndex + 1} of {plan.length} — {current.kind}
                  </div>
                  <button
                    className="rw-btn"
                    onClick={() => setSlideIndex((i) => Math.min(plan.length - 1, i + 1))}
                    disabled={slideIndex === plan.length - 1}
                    style={{ background: "transparent", border: "1px solid #1B2A4A", color: "#1B2A4A", borderRadius: 4, padding: "6px 12px", fontSize: 12, fontFamily: "IBM Plex Mono, monospace", cursor: slideIndex === plan.length - 1 ? "default" : "pointer" }}
                  >
                    NEXT →
                  </button>
                </div>

                {deckIncludeNotes && current.data && current.data.notes && (
                  <div style={{ marginTop: 14, fontSize: 13, color: "#5B6670", fontFamily: "Inter, sans-serif", maxWidth: 760 }}>
                    <strong style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, letterSpacing: "0.08em", color: "#B8863B" }}>SPEAKER NOTES — </strong>
                    {current.data.notes}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

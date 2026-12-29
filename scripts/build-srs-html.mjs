// Builds a standalone, offline-shareable Revision V SRS HTML file by extending the Revision U baseline (srs.html)
// with the Revision V Markdown addenda (Phase A + 0021, Section 35 Banquets, Section 36 Direct Marketing, Section 37 IoT)
// and embedding the full acceptance test matrices from ADRs 0015 and 0016 so there are zero broken relative links.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const SRS_DIR = resolve(ROOT, 'docs/srs/rezervate-hotels');
const DECISIONS_DIR = resolve(ROOT, 'docs/decisions');

const BASE_HTML = resolve(SRS_DIR, 'srs.html');
const OUT_HTML = resolve(SRS_DIR, 'srs-revision-v.html');

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/** Converts inline Markdown (**bold**, `code`, and links) into safe standalone HTML with no relative .md links. */
function renderInline(raw) {
  let out = escapeHtml(raw);
  // Replace Markdown links [label](target): keep https URLs clickable, turn repo-relative links into plain text.
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, target) => {
    if (/^https?:\/\//i.test(target)) {
      return `<a href="${target}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
    return label;
  });
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return out;
}

/** Extracts a Markdown table block starting after a heading match (e.g. "## 14. Required Verification Tests"). */
function extractTableAfterHeading(mdText, headingPrefix) {
  const lines = mdText.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(headingPrefix));
  if (start === -1) throw new Error(`Heading not found: ${headingPrefix}`);
  const tableLines = [];
  for (let i = start + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('|')) {
      tableLines.push(trimmed);
    } else if (tableLines.length > 0) {
      break;
    }
  }
  if (tableLines.length < 3) throw new Error(`Table not found after: ${headingPrefix}`);
  return tableLines.join('\n');
}

function renderTable(tableLines, cssClass = '') {
  const parseRow = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const headers = parseRow(tableLines[0]);
  const bodyRows = tableLines.slice(2).map(parseRow);
  const headHtml = headers.map((h) => `<th scope="col">${renderInline(h)}</th>`).join('');
  const bodyHtml = bodyRows
    .map((cells) => `<tr>${cells.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="scroll"><table class="${cssClass}"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`;
}

/**
 * Converts a Revision V Markdown addendum into native srs.html <section> markup plus TOC sub-entries.
 * Matches srs.html classes: .hn, .req, .rn, .rel, .scroll, table.tests.
 */
function renderAddendumSection({ sectionId, sectionNum, sectionTitle, mdText, extraTableByHeading = {}, statusLabel }) {
  const lines = mdText.split(/\r?\n/);
  const parts = [
    `<section><h2 id="${sectionId}"><span class="hn">${escapeHtml(sectionNum)}</span> ${escapeHtml(sectionTitle)}</h2>`,
  ];
  if (statusLabel) {
    parts.push(`<p><span class="rel" style="margin-left:0">${escapeHtml(statusLabel)}</span></p>`);
  }

  const subToc = [];
  let i = 0;
  // Skip top H1 line since section H2 is rendered above.
  if (lines[0]?.startsWith('# ')) i = 1;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line || line === '---') {
      i += 1;
      continue;
    }

    // Sub-section heading (## ...)
    if (line.startsWith('## ')) {
      const headingText = line.slice(3).trim();
      const numMatch = /^(\d+\.\d+)\s+(.+)$/.exec(headingText);
      const subId = numMatch
        ? `s-${numMatch[1].replaceAll('.', '-')}`
        : `${sectionId}-${headingText
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')}`;
      if (numMatch) {
        parts.push(
          `<h3 id="${subId}"><span class="hn">${escapeHtml(numMatch[1])}</span> ${escapeHtml(numMatch[2])}</h3>`,
        );
        subToc.push({ id: subId, num: numMatch[1], title: numMatch[2] });
      } else {
        parts.push(`<h3 id="${subId}">${escapeHtml(headingText)}</h3>`);
        subToc.push({ id: subId, num: '', title: headingText });
      }

      // Inject embedded test matrix table if this subheading references an external ADR table.
      const injectedKey = Object.keys(extraTableByHeading).find((prefix) => headingText.startsWith(prefix));
      if (injectedKey) {
        parts.push(renderTable(extraTableByHeading[injectedKey].split('\n'), 'tests'));
      }
      i += 1;
      continue;
    }

    // Markdown table
    if (line.startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const isTestTable = tableLines[0].includes('Test ID') || tableLines[0].includes('ID');
      parts.push(renderTable(tableLines, isTestTable ? 'tests' : ''));
      continue;
    }

    // Numbered SRS requirement bullet: - **35.1.1** Text... (Test: `BNQ-01`)
    const reqMatch = /^- \*\*(\d+\.\d+\.\d+)\*\*\s+(.+)$/.exec(line);
    if (reqMatch) {
      const reqNum = reqMatch[1];
      const reqId = `r-${reqNum.replaceAll('.', '-')}`;
      let body = reqMatch[2];
      let testBadge = '';
      const testMatch = /\s*\(Test:\s*([^)]+)\)\s*$/.exec(body);
      if (testMatch) {
        body = body.slice(0, testMatch.index);
        testBadge = ` <span class="rel">${escapeHtml(testMatch[1].replaceAll('`', ''))}</span>`;
      }
      parts.push(
        `<div class="req" id="${reqId}"><a class="rn" href="#${reqId}">${escapeHtml(reqNum)}</a><p>${renderInline(body)}${testBadge}</p></div>`,
      );
      i += 1;
      continue;
    }

    // Standard bullet list
    if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(`<li>${renderInline(lines[i].trim().slice(2))}</li>`);
        i += 1;
      }
      parts.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Plain paragraph (skip boilerplate "defined in full in [0015/0016]" lines when table is embedded inline).
    if (/defined in full in \[001[56]-/.test(line)) {
      i += 1;
      continue;
    }
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('|') &&
      !lines[i].trim().startsWith('- ') &&
      lines[i].trim() !== '---'
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    parts.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
  }

  parts.push('</section>');

  const subItemsHtml = subToc
    .map((item) => {
      const numSpan = item.num ? `<span class="hn">${escapeHtml(item.num)}</span> ` : '';
      return `<li><a href="#${item.id}">${numSpan}${escapeHtml(item.title)}</a></li>`;
    })
    .join('');

  const tocHtml = `<li><a href="#${sectionId}"><span class="hn">${escapeHtml(sectionNum)}</span> ${escapeHtml(sectionTitle)}</a><ul>${subItemsHtml}</ul></li>`;
  return { html: parts.join(''), tocHtml };
}

export function buildRevisionVHtml() {
  const baseHtml = readFileSync(BASE_HTML, 'utf8');
  const operaMd = readFileSync(resolve(SRS_DIR, 'revision-v-opera-foundation.md'), 'utf8');
  const banquetMd = readFileSync(resolve(SRS_DIR, 'revision-v-banquet-management.md'), 'utf8');
  const marketingMd = readFileSync(resolve(SRS_DIR, 'revision-v-direct-marketing-and-growth.md'), 'utf8');
  const iotMd = readFileSync(resolve(SRS_DIR, 'revision-v-iot-and-smart-room.md'), 'utf8');
  const adr0015Md = readFileSync(resolve(DECISIONS_DIR, '0015-direct-marketing-and-growth-suite.md'), 'utf8');
  const adr0016Md = readFileSync(resolve(DECISIONS_DIR, '0016-iot-and-smart-room-hub.md'), 'utf8');

  const dmgTable = extractTableAfterHeading(adr0015Md, '## 14. Required Verification Tests');
  const iotTable = extractTableAfterHeading(adr0016Md, '## 7. Acceptance Test Matrix');

  const sections = [
    renderAddendumSection({
      sectionId: 's-v-0',
      sectionNum: 'V.0',
      sectionTitle: 'Revision V foundation and department issue triggers',
      mdText: operaMd,
      statusLabel: 'Implemented (migrations 0020 and 0021)',
    }),
    renderAddendumSection({
      sectionId: 's-35',
      sectionNum: '35',
      sectionTitle: 'Banquet and Event Management',
      mdText: banquetMd,
      statusLabel: 'Proposed (ADR 0014, tests BNQ-01 to BNQ-20)',
    }),
    renderAddendumSection({
      sectionId: 's-36',
      sectionNum: '36',
      sectionTitle: 'Direct Marketing, Conversion, Metasearch, B2B/GDS and Indonesia Compliance',
      mdText: marketingMd,
      extraTableByHeading: { 36.11: dmgTable },
      statusLabel: 'Proposed (ADR 0015, tests DMG-01 to DMG-24)',
    }),
    renderAddendumSection({
      sectionId: 's-37',
      sectionNum: '37',
      sectionTitle: 'IoT, Smart Access, GRMS, Room Sensors and FIAS Edge Bridge',
      mdText: iotMd,
      extraTableByHeading: { 37.7: iotTable },
      statusLabel: 'Implemented Foundation (migration 0022, ADR 0016, tests IOT-01 to IOT-16)',
    }),
  ];

  let out = baseHtml;

  // 1. Update page title and cover metadata table to Revision V.
  out = out.replace('<title>Rezervate Hotels SRS</title>', '<title>Rezervate Hotels SRS (Revision V)</title>');
  const headerPattern =
    /<tr><th scope="row">Revision<\/th><td>U<\/td><\/tr>\r?\n<tr><th scope="row">Date<\/th><td>26 December 2026<\/td><\/tr>\r?\n<tr><th scope="row">Status<\/th><td>Draft\. Not approved\. No code exists\.<\/td><\/tr>/;
  if (!headerPattern.test(out)) throw new Error('Could not find Revision U header table in srs.html');
  out = out.replace(
    headerPattern,
    [
      '<tr><th scope="row">Revision</th><td>V (Full Shareable Edition - Sections 1 to 37 + Appendix A)</td></tr>',
      '<tr><th scope="row">Date</th><td>29 December 2026</td></tr>',
      '<tr><th scope="row">Status</th><td>Active specification. Release 1 built through Build 08, plus Revision V Phase A (0020), Department Issue Triggers (0021) and IoT Smart Room Hub Foundation (0022).</td></tr>',
    ].join('\n'),
  );

  // 2. Insert Revision V sections into the sidebar TOC immediately before Appendix A.
  const tocAnchor = '<li><a href="#s-app-a">';
  if (!out.includes(tocAnchor)) throw new Error('Could not find Appendix A TOC anchor in srs.html');
  out = out.replace(tocAnchor, `${sections.map((s) => s.tocHtml).join('')}${tocAnchor}`);

  // 3. Insert Revision V sections into <main> immediately before Appendix A.
  const mainAnchor = '<section><h2 id="s-app-a">';
  if (!out.includes(mainAnchor)) throw new Error('Could not find Appendix A main section anchor in srs.html');
  out = out.replace(mainAnchor, `${sections.map((s) => s.html).join('')}${mainAnchor}`);

  // Safety guard: ensure zero long dashes were introduced.
  if (/[\u2013\u2014]/.test(out)) {
    throw new Error('Long dash detected in generated srs-revision-v.html');
  }

  writeFileSync(OUT_HTML, out, 'utf8');
  return { outPath: OUT_HTML, bytes: Buffer.byteLength(out, 'utf8') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = buildRevisionVHtml();
  console.log(`Built ${result.outPath} (${result.bytes} bytes).`);
}

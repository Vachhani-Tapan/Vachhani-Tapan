// Space-shooter GitHub contribution heatmap generator.
// Zero dependencies. Needs Node 18+ (global fetch).
//
//   GITHUB_TOKEN=xxx GH_USERNAME=vachhani-tapan node space-shooter.mjs
//   node space-shooter.mjs --input sample.json     (offline test, same shape as the API calendar)
//
// Writes dist/space-shooter-dark.svg and dist/space-shooter-light.svg

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const USERNAME = process.env.GH_USERNAME || "vachhani-tapan";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = process.env.OUT_DIR || "dist";
const inputIdx = process.argv.indexOf("--input");
const INPUT = inputIdx > -1 ? process.argv[inputIdx + 1] : null;

// GitHub's enum is NONE / FIRST_QUARTILE / SECOND_QUARTILE / THIRD_QUARTILE / FOURTH_QUARTILE.
// Match on the prefix so spelling variants still work, and fall back to the raw count if unknown.
function levelOf(day) {
  const raw = day.contributionLevel;
  if (typeof raw === "number") return Math.max(0, Math.min(4, raw));
  const name = String(raw || "").toUpperCase();
  if (name === "NONE") return 0;
  const i = ["FIRST", "SECOND", "THIRD", "FOURTH"].findIndex((p) => name.startsWith(p));
  if (i > -1) return i + 1;
  const c = day.contributionCount || 0;
  return c === 0 ? 0 : c < 4 ? 1 : c < 8 ? 2 : c < 12 ? 3 : 4;
}

const THEMES = {
  dark: {
    bg: "#0d1117",
    border: "#30363d",
    text: "#8b949e",
    levels: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"],
    ship: "#58a6ff",
    bullet: "#79c0ff",
    boom: "#f0883e",
    star: "#ffffff",
  },
  light: {
    bg: "#ffffff",
    border: "#d0d7de",
    text: "#57606a",
    levels: ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"],
    ship: "#0969da",
    bullet: "#0550ae",
    boom: "#bc4c00",
    star: "#8c959f",
  },
};

async function fetchCalendar() {
  if (INPUT) return JSON.parse(readFileSync(INPUT, "utf8"));
  if (!TOKEN) throw new Error("GITHUB_TOKEN is required (or pass --input file.json)");

  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks { contributionDays { contributionCount contributionLevel weekday } }
          }
        }
      }
    }`;

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "space-shooter-heatmap",
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });
  if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);
  const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new Error(`User "${USERNAME}" not found`);
  return cal;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

// tiny seeded PRNG so the starfield is identical on every run (no noisy commits)
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSvg(cal, theme) {
  const CELL = 11, GAP = 3, STEP = CELL + GAP;
  const PAD_X = 20, TOP = 44;
  const weeks = cal.weeks;
  const GRID_H = 7 * STEP - GAP;
  const W = PAD_X * 2 + weeks.length * STEP - GAP;
  const SHIP_Y = TOP + GRID_H + 26;
  const H = SHIP_Y + 22;
  const colX = (w) => PAD_X + w * STEP + CELL / 2;

  // ---- cells & shot list ----
  const cells = []; // {w, d, x, y, color, count}
  weeks.forEach((week, w) => {
    week.contributionDays.forEach((day) => {
      const lvl = levelOf(day);
      const d = day.weekday;
      cells.push({ w, d, x: PAD_X + w * STEP, y: TOP + d * STEP, color: theme.levels[lvl], count: day.contributionCount, hit: null });
    });
  });

  // ---- timeline (raw seconds) ----
  const FLIGHT = 0.14, SHOT_GAP = 0.11, ARRIVE_PAUSE = 0.05;
  const shots = [];
  const shipKeys = [];
  let t = 0.6;
  let prevCol = Math.floor(weeks.length / 2);
  shipKeys.push([0, colX(prevCol)]);
  shipKeys.push([t, colX(prevCol)]);
  for (let w = 0; w < weeks.length; w++) {
    const targets = cells.filter((c) => c.w === w && c.count > 0).sort((a, b) => b.d - a.d); // bottom first
    if (!targets.length) continue;
    t += 0.06 + 0.015 * Math.abs(w - prevCol);
    shipKeys.push([t, colX(w)]);
    targets.forEach((cell, i) => {
      const ts = t + ARRIVE_PAUSE + i * SHOT_GAP;
      cell.hit = ts + FLIGHT;
      shots.push({ cell, ts, hit: cell.hit });
    });
    t += ARRIVE_PAUSE + targets.length * SHOT_GAP;
    shipKeys.push([t, colX(w)]);
    prevCol = w;
  }
  const activeEnd = t + 0.4;

  // keep the loop a sensible length
  const s = Math.min(1, 34 / activeEnd);
  const HOLD = 2.5, FADE_IN = 1;
  const T = activeEnd * s + HOLD + FADE_IN;
  const kt = (sec) => Math.min(1, Math.max(0, sec / T)).toFixed(5);
  const tReset = kt(activeEnd * s + HOLD);

  // ---- starfield ----
  const rnd = mulberry32(20260101);
  let stars = "";
  for (let i = 0; i < 55; i++) {
    const x = (rnd() * W).toFixed(1), y = (rnd() * H).toFixed(1);
    const r = (0.4 + rnd() * 0.8).toFixed(2);
    const dur = (3 + rnd() * 4).toFixed(1);
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="${theme.star}" opacity="0.25"><animate attributeName="opacity" values="0.15;0.7;0.15" dur="${dur}s" repeatCount="indefinite"/></circle>`;
  }

  // ---- cells ----
  let cellSvg = "";
  for (const c of cells) {
    if (c.hit == null) {
      cellSvg += `<rect x="${c.x}" y="${c.y}" width="${CELL}" height="${CELL}" rx="2" fill="${c.color}"/>`;
    } else {
      const h = c.hit * s;
      cellSvg += `<rect x="${c.x}" y="${c.y}" width="${CELL}" height="${CELL}" rx="2" fill="${c.color}">` +
        `<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;${kt(h)};${kt(h + 0.08)};${tReset};1" dur="${T.toFixed(2)}s" repeatCount="indefinite"/></rect>`;
    }
  }

  // ---- bullets + explosions ----
  let shotSvg = "";
  for (const sh of shots) {
    const ts = sh.ts * s, th = sh.hit * s;
    const cx = sh.cell.x + CELL / 2;
    const y0 = SHIP_Y - 12, y1 = sh.cell.y + CELL / 2;
    shotSvg +=
      `<rect x="${(cx - 1).toFixed(1)}" y="${y0}" width="2" height="8" rx="1" fill="${theme.bullet}" opacity="0">` +
      `<animate attributeName="y" values="${y0};${y0};${y1};${y1}" keyTimes="0;${kt(ts)};${kt(th)};1" dur="${T.toFixed(2)}s" repeatCount="indefinite"/>` +
      `<animate attributeName="opacity" values="0;1;0;0" keyTimes="0;${kt(ts)};${kt(th)};1" calcMode="discrete" dur="${T.toFixed(2)}s" repeatCount="indefinite"/></rect>`;
    const a = th + 0.05, b = th + 0.35;
    shotSvg +=
      `<circle cx="${cx.toFixed(1)}" cy="${(sh.cell.y + CELL / 2).toFixed(1)}" r="1" fill="${theme.boom}" opacity="0">` +
      `<animate attributeName="opacity" values="0;0;0.9;0;0" keyTimes="0;${kt(th)};${kt(a)};${kt(b)};1" dur="${T.toFixed(2)}s" repeatCount="indefinite"/>` +
      `<animate attributeName="r" values="1;1;4;8;8" keyTimes="0;${kt(th)};${kt(a)};${kt(b)};1" dur="${T.toFixed(2)}s" repeatCount="indefinite"/></circle>`;
  }

  // ---- ship ----
  const shipKeyTimes = [], shipValues = [];
  let last = -1;
  for (const [sec, x] of shipKeys) {
    const k = Number(kt(sec * s));
    if (k <= last) continue;
    shipKeyTimes.push(k.toFixed(5));
    shipValues.push(`${x.toFixed(1)} ${SHIP_Y}`);
    last = k;
  }
  // return to centre for the reset phase
  shipKeyTimes.push("0.96000"); shipValues.push(shipValues[shipValues.length - 1]);
  shipKeyTimes.push("1.00000"); shipValues.push(shipValues[0]);
  if (Number(shipKeyTimes[shipKeyTimes.length - 3]) >= 0.96) shipKeyTimes[shipKeyTimes.length - 2] = (Number(shipKeyTimes[shipKeyTimes.length - 3]) + 0.0001).toFixed(5);

  const shipAnim = shots.length
    ? `<animateTransform attributeName="transform" type="translate" values="${shipValues.join(";")}" keyTimes="${shipKeyTimes.join(";")}" dur="${T.toFixed(2)}s" repeatCount="indefinite"/>`
    : "";
  const shipSvg =
    `<g transform="translate(${(W / 2).toFixed(1)} ${SHIP_Y})">` +
    `<polygon points="0,-10 8,8 0,4 -8,8" fill="${theme.ship}"/>` +
    `<rect x="-1.5" y="8" width="3" height="4" rx="1.5" fill="${theme.boom}"><animate attributeName="height" values="3;6;3" dur="0.3s" repeatCount="indefinite"/></rect>` +
    shipAnim + `</g>`;

  const title = `${esc(USERNAME)} · ${cal.totalContributions} contributions in the last year`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
<title>${title}</title>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${theme.bg}" stroke="${theme.border}"/>
${stars}
<text x="${PAD_X}" y="26" fill="${theme.text}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif" font-size="13">${title}</text>
${cellSvg}
${shotSvg}
${shipSvg}
</svg>
`;
}

const cal = await fetchCalendar();
mkdirSync(OUT_DIR, { recursive: true });
for (const name of Object.keys(THEMES)) {
  const file = `${OUT_DIR}/space-shooter-${name}.svg`;
  writeFileSync(file, buildSvg(cal, THEMES[name]));
  console.log(`wrote ${file}`);
}
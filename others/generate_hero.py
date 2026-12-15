"""
Generates the animated hero banners for the GitHub profile README.
Edit the CONTENT block below, run:  python generate_hero.py
Outputs go to ../images/ (run it from the others/ folder or anywhere)
"""
import random, os, re, json, urllib.request

# ---------------- CONTENT (edit these) ----------------
GREETING   = "Hi, I'm Tapan Vachhani"
TITLE_D    = ["Full-Stack Web Developer | MERN Stack", "UI/UX Designer | IIIT Surat Hackathon Winner"]
ACCENT_D   = "Open Source Contributor, GSSoC'26 & ECSoC'26"
SUB_D      = "Building scalable, real-world web apps · Problem solver · DSA on LeetCode"

TITLE_M    = ["Full-Stack Web Developer", "MERN Stack | UI/UX Designer", "IIIT Surat Hackathon Winner"]
ACCENT_M   = "GSSoC'26 #383 · ECSoC'26 #18"
SUB_M      = ["Building scalable, real-world web apps", "Problem solver · DSA on LeetCode"]
ALT        = "Tapan Vachhani"
MASCOT     = "owl"   # "owl" or "chip"
USERNAME   = "Vachhani-Tapan"   # grid is drawn from this GitHub user's real contributions
# ------------------------------------------------------

THEMES = {
  "dark": dict(bg="#1c1b18", border="#2e2d29", text="#ece8e0", muted="#a8a399", accent="#c084fc",
               base=["#2a2926","#33312d","#25241f","#1f1e1b","#2d2b27"],
               glow=["#3d3a7a","#4a4590","#5b4bb5","#7c6ae0","#a78bfa"], chip="#a78bfa", chip_t="#1c1b18", levels=["#4a4590","#6a58c8","#8b78ec","#b69bff"], owl="#6b5f55", belly="#efe6d8", eye="#ffffff", ink="#241f1c"),
  "light": dict(bg="#faf9f6", border="#e5e2da", text="#1f1d1a", muted="#6b665c", accent="#7c3aed",
               base=["#ecebe6","#e4e2db","#efeeea","#e8e6e0","#f1f0ec"],
               glow=["#e2d8ff","#d4c4ff","#bda6ff","#a78bfa","#8b5cf6"], chip="#7c3aed", chip_t="#ffffff", levels=["#e2d8ff","#c4b0ff","#a78bfa","#7c3aed"], owl="#8a7b6e", belly="#f6efe3", eye="#ffffff", ink="#241f1c"),
}
SERIF = "Georgia, 'Times New Roman', serif"


def load_contrib():
    """Live contribution calendar straight from GitHub (no token, no JSON cache).
    Returns None if GitHub can't be reached -> the grid falls back to a random one."""
    try:
        req = urllib.request.Request(f"https://github.com/users/{USERNAME}/contributions",
                                     headers={"User-Agent": "Mozilla/5.0"})
        html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
        cells = re.findall(r'<td[^>]*data-date="([^"]+)"[^>]*id="contribution-day-component-(\d+)-(\d+)"[^>]*data-level="(\d)"', html)
        tips = dict(re.findall(r'for="(contribution-day-component-\d+-\d+)"[^>]*>\s*([^<]*?)\.?\s*<', html))
        rows = []
        for d, r, c, l in cells:
            m = re.match(r"(\d+) contribution", tips.get(f"contribution-day-component-{r}-{c}", ""))
            rows.append(dict(row=int(r), col=int(c), level=int(l), count=int(m.group(1)) if m else 0))
        if not rows:
            raise ValueError("no contribution cells found")
    except Exception as e:
        print("live fetch failed (%s); using random grid" % e)
        return None
    cells = {(o["col"], o["row"]): o["level"] for o in rows}
    return dict(cells=cells, weeks=max(o["col"] for o in rows) + 1, total=sum(o["count"] for o in rows))

def build(theme, mobile):
    t = THEMES[theme]
    rnd = random.Random(7 if not mobile else 11)
    W, H = (600, 565) if mobile else (1200, 500)
    pitch, cell = 25, 22
    cols = W // pitch
    rows = 7
    gy = H - rows * pitch - 7
    out = []
    out.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{ALT}">')
    out.append(f'''<style>
@keyframes tw{{0%,100%{{opacity:.45}}50%{{opacity:1}}}}
@keyframes bob{{0%,100%{{transform:translateY(0)}}50%{{transform:translateY(-5px)}}}}
@keyframes blink{{0%,92%,100%{{opacity:1}}95%{{opacity:0}}}}
.t{{animation-name:tw;animation-iteration-count:infinite;animation-timing-function:ease-in-out}}
.bob{{animation:bob 3s ease-in-out infinite}}
.cur{{animation:blink 1.1s steps(1) infinite}}
@keyframes lid{{0%,90%,100%{{transform:scaleY(1)}}94%{{transform:scaleY(.1)}}}}
.pup{{transform-box:fill-box;transform-origin:center;animation:lid 4s infinite}}
@media (prefers-reduced-motion:reduce){{.t,.bob,.cur,.pup{{animation:none}}}}
text{{font-family:{SERIF}}}
</style>''')
    out.append(f'<rect x="1" y="1" width="{W-2}" height="{H-2}" rx="22" fill="{t["bg"]}" stroke="{t["border"]}" stroke-width="2"/>')

    # ---- text ----
    x = 40 if mobile else 48
    y = 70
    out.append(f'<text x="{x}" y="{y}" font-size="{19 if mobile else 22}" fill="{t["muted"]}">{GREETING}</text>')
    titles = TITLE_M if mobile else TITLE_D
    fs = 30 if mobile else 36
    lh = 46 if mobile else 50
    y += 58
    for ln in titles:
        out.append(f'<text x="{x}" y="{y}" font-size="{fs}" fill="{t["text"]}">{ln.replace("&","&amp;")}</text>')
        y += lh
    y -= 4
    out.append(f'<text x="{x}" y="{y}" font-size="{fs-2}" font-style="italic" fill="{t["accent"]}">{(ACCENT_M if mobile else ACCENT_D).replace("&","&amp;")}<tspan class="cur">_</tspan></text>')
    y += 46 if not mobile else 40
    subs = SUB_M if mobile else [SUB_D]
    for ln in subs:
        out.append(f'<text x="{x}" y="{y}" font-size="{17 if mobile else 21}" fill="{t["muted"]}">{ln}</text>')
        y += 28

    # ---- grid: real contributions (same levels as GitHub's own graph); falls back to random if no data ----
    first_col = max(0, CONTRIB["weeks"] - cols) if CONTRIB else 0
    for r in range(rows):
        for c in range(cols):
            px, py = 3 + c * pitch, gy + r * pitch
            if CONTRIB:
                lvl = CONTRIB["cells"].get((first_col + c, r))
                if lvl is None:      # days that haven't happened yet
                    continue
            else:
                roll = rnd.random()
                lvl = rnd.randint(1, 4) if roll < 0.2 else 0
            if lvl == 0:
                out.append(f'<rect x="{px}" y="{py}" width="{cell}" height="{cell}" rx="4" fill="{rnd.choice(t["base"])}"/>')
            else:
                fill = t["levels"][lvl - 1]
                if lvl >= 3 or rnd.random() < 0.35:
                    dur = round(rnd.uniform(2.2, 5.5), 1)
                    delay = round(-rnd.uniform(0, 5), 1)
                    out.append(f'<rect class="t" x="{px}" y="{py}" width="{cell}" height="{cell}" rx="4" fill="{fill}" style="animation-duration:{dur}s;animation-delay:{delay}s"/>')
                else:
                    out.append(f'<rect x="{px}" y="{py}" width="{cell}" height="{cell}" rx="4" fill="{fill}"/>')
    if CONTRIB:
        out.append(f'<text x="{x}" y="{gy-14}" font-size="{14 if mobile else 15}" fill="{t["muted"]}">{CONTRIB["total"]:,} contributions in the last year</text>')

    # ---- mascot (outer <g> positions it, inner <g> bobs: CSS transform would otherwise override the position) ----
    mx = W - (120 if mobile else 200)
    my = gy - (46 if MASCOT == "owl" else 34)
    out.append(f'<g transform="translate({mx},{my})"><g class="bob">')
    if MASCOT == "owl":
        out.append(
          f'<polygon points="6,16 13,0 23,13" fill="{t["owl"]}"/>'
          f'<polygon points="50,16 43,0 33,13" fill="{t["owl"]}"/>'
          f'<ellipse cx="28" cy="40" rx="26" ry="28" fill="{t["owl"]}"/>'
          f'<ellipse cx="28" cy="52" rx="14" ry="15" fill="{t["belly"]}"/>'
          f'<circle cx="17" cy="30" r="11" fill="{t["eye"]}" stroke="{t["chip"]}" stroke-width="3"/>'
          f'<circle cx="39" cy="30" r="11" fill="{t["eye"]}" stroke="{t["chip"]}" stroke-width="3"/>'
          f'<line x1="27" y1="30" x2="29" y2="30" stroke="{t["chip"]}" stroke-width="3"/>'
          f'<circle class="pup" cx="18" cy="31" r="5" fill="{t["ink"]}"/>'
          f'<circle class="pup" cx="38" cy="31" r="5" fill="{t["ink"]}"/>'
          f'<polygon points="24,39 32,39 28,47" fill="#f4a63a"/>')
    else:
        out.append(f'<rect width="54" height="54" rx="14" fill="{t["chip"]}"/>'
                   f'<text x="27" y="35" text-anchor="middle" font-size="21" font-weight="700" fill="{t["chip_t"]}" style="font-family:Consolas,monospace">&lt;/&gt;</text>')
    out.append('</g></g>')
    out.append('</svg>')
    return "\n".join(out)

CONTRIB = load_contrib()
OUT = os.environ.get("HERO_OUT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "images")
os.makedirs(OUT, exist_ok=True)
for theme in THEMES:
    for mobile in (False, True):
        name = os.path.join(OUT, f"hero-{'m-' if mobile else ''}{theme}.svg")
        open(name, "w", encoding="utf-8").write(build(theme, mobile))
        print("wrote", name, os.path.getsize(name)//1024, "KB")
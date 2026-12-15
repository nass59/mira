from html import escape

STYLE = """<style>
:root{--bg:#ffffff;--panel:#f6f8fa;--border:#d0d7de;--text:#1f2328;--muted:#59636e;--blue:#0969da;--green:#1a7f37;--amber:#9a6700;--purple:#8250df;--red:#cf222e}
@media (prefers-color-scheme: dark){:root{--bg:#0d1117;--panel:#161b22;--border:#30363d;--text:#e6edf3;--muted:#8b949e;--blue:#58a6ff;--green:#3fb950;--amber:#f0b72f;--purple:#bc8cff;--red:#f85149}}
.bg{fill:var(--bg)}
.box{fill:var(--panel);stroke:var(--border);stroke-width:1.5}
.group{fill:none;stroke:var(--border);stroke-width:1.5;stroke-dasharray:6 5}
.proj{stroke-dasharray:5 4}
text{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;fill:var(--muted)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.title{font-size:22px;font-weight:700;fill:var(--text)}
.sub{font-size:13.5px}
.name{font-size:15px;font-weight:600;fill:var(--text)}
.field{font-size:12.5px;fill:var(--text)}
.note{font-size:12.5px}
.label{font-size:12px;font-weight:500}
.num{font-size:11px;font-weight:700;fill:var(--bg)}
.line{fill:none;stroke:var(--muted);stroke-width:1.6}
.dash{stroke-dasharray:6 5}
.life{stroke:var(--border);stroke-width:1.2;stroke-dasharray:4 4}
.s-blue{stroke:var(--blue)}.s-green{stroke:var(--green)}.s-amber{stroke:var(--amber)}.s-purple{stroke:var(--purple)}.s-red{stroke:var(--red)}.s-text{stroke:var(--text)}
.f-blue{fill:var(--blue)}.f-green{fill:var(--green)}.f-amber{fill:var(--amber)}.f-purple{fill:var(--purple)}.f-red{fill:var(--red)}.f-muted{fill:var(--muted)}.f-text{fill:var(--text)}
</style>"""

COLORS = ["muted", "blue", "green", "amber", "purple", "red"]


class Svg:
    def __init__(self, w, h, title, sub):
        self.w, self.h = w, h
        self.title = title
        self.parts = [f'<rect class="bg" width="{w}" height="{h}" rx="16"/>']
        self.text(40, 52, title, "title")
        self.text(40, 76, sub, "sub")

    def text(self, x, y, s, cls, anchor="start"):
        self.parts.append(f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}">{escape(s)}</text>')

    def box(self, x, y, w, h, name, notes=(), accent=None, tag=None, mono=True, dashed=False):
        stroke = f" s-{accent}" if accent else ""
        proj = " proj" if dashed else ""
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" class="box{stroke}{proj}"/>')
        if accent:
            self.parts.append(f'<rect x="{x}" y="{y + 12}" width="3" height="{h - 24}" rx="1.5" class="f-{accent}"/>')
        lines = 1 + (1 if tag else 0) + len(notes)
        cy = y + h / 2 - (lines - 1) * 9.5 + 5
        cx = x + w / 2
        self.text(cx, cy, name, "name mono" if mono else "name", "middle")
        if tag:
            cy += 19
            self.text(cx, cy, tag, f"label f-{accent or 'muted'}", "middle")
        for n in notes:
            cy += 18
            self.text(cx, cy, n, "note", "middle")

    def group(self, x, y, w, h, name, note=""):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" class="group"/>')
        self.text(x + 20, y + 26, name, "name mono")
        if note:
            self.parts.append(
                f'<text x="{x + 20 + len(name) * 9.2 + 14}" y="{y + 26}" class="note">{escape(note)}</text>')

    def line(self, d, color="muted", dashed=False, start=False):
        cls = f"line s-{color}" + (" dash" if dashed else "")
        ms = f' marker-start="url(#m-{color})"' if start else ""
        self.parts.append(f'<path d="{d}" class="{cls}" marker-end="url(#m-{color})"{ms}/>')

    def raw(self, s):
        self.parts.append(s)

    def render(self, aria):
        markers = "".join(
            f'<marker id="m-{c}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
            f'orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="f-{c}"/></marker>'
            for c in COLORS)
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
                f'viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{escape(aria)}">\n'
                f'<title>{escape(self.title)}</title>\n{STYLE}\n<defs>{markers}</defs>\n')
        return head + "\n".join(self.parts) + "\n</svg>\n"


def sequence(svg, actors, messages, top=110, step=44, xs=None):
    """actors: list of (key, name, accent). messages: (from, to, label, kind) kind in solid|reply|self; color optional."""
    n = len(actors)
    xs = xs or [svg.w / (n) * (i + 0.5) for i in range(n)]
    pos = {}
    bottom = top + 52 + 30 + step * len(messages) + 10
    for (key, name, accent), x in zip(actors, xs):
        pos[key] = x
        svg.raw(f'<line x1="{x}" y1="{top + 52}" x2="{x}" y2="{bottom}" class="life"/>')
        svg.box(x - 82, top, 164, 52, name, accent=accent, mono=False)
    y = top + 52 + 40
    for i, m in enumerate(messages, 1):
        a, b, label, kind = m[:4]
        color = m[4] if len(m) > 4 else "muted"
        x1, x2 = pos[a], pos[b]
        if kind == "self":
            svg.line(f"M{x1} {y - 6} H{x1 + 34} V{y + 12} H{x1 + 4}", color)
            svg.text(x1 + 44, y + 7, label, "label")
            nx = x1 - 14
        else:
            d = 1 if x2 > x1 else -1
            svg.line(f"M{x1 + 4 * d} {y} H{x2 - 4 * d}", color, dashed=(kind == "reply"))
            svg.text((x1 + x2) / 2, y - 8, label, "label", "middle")
            nx = x1 - 14 * d
        svg.raw(f'<circle cx="{nx}" cy="{y}" r="9" class="f-{color if color != "muted" else "text"}"/>')
        svg.text(nx, y + 4, str(i), "num", "middle")
        y += step
    return bottom

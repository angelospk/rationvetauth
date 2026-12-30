"""Build the Greek, reader-friendly workbook from the verified v3 workbook.

uv run --with openpyxl python scripts/build-professor-workbook.py
Then recalculate with LibreOffice so that the formulas carry cached values.
"""
import json
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter as L

D = Path(__file__).resolve().parent.parent / "data/recoverable-study/2026-10-v3"
OUT = D / "professor/sitiresia-21-periptoseis.xlsx"
src = openpyxl.load_workbook(D / "recoverable-study-21-cases-v3-PROVISIONAL.xlsx", data_only=True)
inp = json.loads((D / "inputs.json").read_text())
feeds = json.loads((D / "study-inputs-v2.json").read_text())["feeds"]
feeds += [dict(m["nutrients"], Title=m["Title"], price=m["price"]["value"], footprint=m["footprint"]["value"], footprint_ref=m["footprint"]["ref"]) for m in inp["minerals"]]
order = [f["Title"] for f in feeds]
caps = {x["Title"]: x["high"] for x in inp["feedLimits"]}


def rows(sheet, key):
    head, out = None, []
    for r in src[sheet].iter_rows(values_only=True):
        if key in r:
            head = r
        elif head and r[0] is None:
            break
        elif head:
            out.append(dict(zip(head, r)))
    return out


cases = rows("Cases", "case_id")[:21]
comp = {r["case_id"]: r for r in rows("Compositions", "case_id")}
me_pairs = rows("Sensitivity", "pair_id")
assert len(cases) == 21 and len(me_pairs) == 12

START = {"MIN_COST": "Ελάχιστο κόστος", "INTERMEDIATE": "Ενδιάμεση", "MIN_FOOTPRINT": "Ελάχιστο αποτύπωμα"}
rank = list(START).index
cases.sort(key=lambda c: (c["shock"] != "NONE", rank(c["start_ration"])))
me_pairs.sort(key=lambda p: ("3100" in p["pair_id"], rank(p["start_ration"])))
SHOCK = {"NONE": "Χωρίς μεταβολή", "PRICE_SHOCK": "Τιμή σιταριού +20%", "AVAILABILITY_SHOCK": "Σιτάρι έως 25%"}
RESP = {"STARTING": "Αρχική λύση", "UNCHANGED": "Χωρίς αναπροσαρμογή", "MIN_COST": "Ελάχιστο κόστος", "MIN_CHANGE": "Ελάχιστη αλλαγή"}
NAME = {"Σόγιας - 44": "Σογιάλευρο 44", "Ηλίανθου": "Ηλιάλευρο", "Σιτάρι (μαλακό)": "Μαλακό σιτάρι", "Φωσφορικό ασβέστιο 22": "Φωσφορικό μονοασβέστιο"}
PRICE_SRC = {
    "Καλαμπόκι": "ΕΕ Agri-food Data Portal, Ιωάννινα, 10/2026", "Κριθάρι": "ΕΕ Agri-food Data Portal, Ιωάννινα, 10/2026",
    "Σιτάρι (μαλακό)": "ΕΕ Agri-food Data Portal, Ιωάννινα, 10/2026", "Σόγιας - 44": "ΕΕ Agri-food Data Portal, Μπολόνια, 10/2026",
    "Ηλίανθου": "ΕΕ Agri-food Data Portal, Μπολόνια, 10/2026", "Μπιζέλι": "ΕΕ Agri-food Data Portal, Μπολόνια, 10/2026",
    "Ανθρακικό ασβέστιο": "Europages, ανεπιβεβαίωτη τιμή", "Φωσφορικό ασβέστιο 22": "FDCM, τιμή σάκου 25 kg", "Αλάτι": "Eurosalt, τιμή παλέτας",
}
NUT = [("CrudeProtein", "Ολική πρωτεΐνη"), ("Lysine", "Λυσίνη"), ("Methionine", "Μεθειονίνη"), ("MethiCystine", "Μεθειονίνη + κυστίνη"), ("Threonine", "Θρεονίνη"), ("Tryptophan", "Τρυπτοφάνη"), ("Calcium", "Ασβέστιο"), ("Phosphorus", "Φώσφορος"), ("Sodium", "Νάτριο")]
need = {r["Title"]: r["rawValue"] for r in inp["requirements"]}

wb = openpyxl.Workbook()


def sheet(title, widths):
    ws = wb.create_sheet(title)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[L(i)].width = w
    return ws, 1


def put(ws, r, values, fmt=None, head=False):
    for c, v in enumerate(values, 1):
        x = ws.cell(r, c, v)
        if head:
            x.font = Font(bold=True)
            x.alignment = Alignment(wrap_text=True, vertical="top")
        elif isinstance(v, (int, float)) or (isinstance(v, str) and v.startswith("=")):
            x.number_format = (fmt or {}).get(c, "0.0")


# Data
dat, r = sheet("Δεδομένα", [26, 12, 14, 15, 13] + [13] * 10 + [44, 46])
put(dat, r, ["Πρώτη ύλη", "Τιμή (€/τόνο)", "Τιμή με σιτάρι +20%", "Αποτύπωμα (kg CO₂-eq/τόνο)", "Ανώτατη συμμετοχή (%)", "Ενέργεια ME (kcal/kg)"] + [f"{n} (g/kg)" for _, n in NUT] + ["Πηγή τιμής", "Αποτύπωμα: εγγραφή στο Feed Tables (ILCD)"], head=True)
F0 = r + 1
for f in feeds:
    r += 1
    put(dat, r, [NAME.get(f["Title"], f["Title"]), f["price"] * 1000, f"=B{r}*1.2" if f["Title"].startswith("Σιτάρι") else f"=B{r}", f["footprint"] * 1000, caps[f["Title"]], f["MEswine"]] + [f[k] for k, _ in NUT] + [PRICE_SRC[f["Title"]], f["footprint_ref"]], {5: "0", 6: "0"})
r += 2
put(dat, r, ["Ελάχιστη απαίτηση", "Πίνακας (90% ΞΟ)", "Στο μοντέλο (87% ΞΟ)"], head=True)
need_row = {}
for k, n in NUT:
    r += 1
    need_row[k] = r
    put(dat, r, [f"{n} (g/kg)", need[k], f"=B{r}*870/900"], {2: "0.0", 3: "0.00"})
r += 1
put(dat, r, ["Ενέργεια ME (kcal/kg)", 3300, f"=B{r}*870/900"], {2: "0", 3: "0"})
dat.cell(r, 4, "δεν μπήκε ως περιορισμός")
dat.cell(r + 2, 1, "Απαιτήσεις: Merck Vet Manual / NRC 2012, χοίροι 75-100 kg, ολικά αμινοξέα και ολικός φώσφορος")
dat.cell(r + 3, 1, "Θρεπτικά: Φλώρου-Πανέρη, Χρηστάκη, Γιάννενας 2013")

# Compositions
com, r = sheet("Συνθέσεις", [7, 21, 21, 23] + [13] * 9 + [11])
put(com, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση"] + [f"{NAME.get(t, t)} (kg/τόνο)" for t in order] + ["Σύνολο"], head=True)
com.freeze_panes = com.cell(r + 1, 5)
C0 = r + 1
row_of = {}
for i, c in enumerate(cases, 1):
    r += 1
    row_of[c["case_id"]] = r
    put(com, r, [i, START[c["start_ration"]], SHOCK[c["shock"]], RESP[c["response"]]] + [comp[c["case_id"]][t] for t in order] + [f"=SUM(E{r}:M{r})"], {1: "0"})

# Cases
cas, r = sheet("21 περιπτώσεις", [6, 21, 20, 22, 19, 11, 13, 15, 14, 16, 22, 14, 17, 13])
put(cas, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση", "Κατάσταση επίλυσης", "Κόστος (€/τόνο)", "Διαφορά από αρχική (€/τόνο)", "Αποτύπωμα (kg CO₂-eq/τόνο)", "Όριο αποτυπώματος", "Διατροφικοί περιορισμοί", "Όρια συμμετοχής", "Συνολική μεταβολή (kg/τόνο)", "Αντικαθίσταται (kg/τόνο)", "Ενέργεια ME (kcal/kg)"], head=True)
cas.freeze_panes = cas.cell(r + 1, 5)
K0 = r + 1
case_row = {}
for i, c in enumerate(cases, 1):
    r += 1
    case_row[c["case_id"]] = r
    q = row_of[c["case_id"]]
    s = row_of[f"START_{c['start_ration']}"]
    price = "C" if c["shock"] == "PRICE_SHOCK" else "B"
    dot = lambda col: "(" + "+".join(f"Συνθέσεις!{L(5 + j)}{q}*Δεδομένα!{col}{F0 + j}" for j in range(9)) + ")/1000"
    start_row = K0 + list(START).index(c["start_ration"])
    assert cases[start_row - K0]["start_ration"] == c["start_ration"]
    over = not c["feed_bounds_ok"]
    put(cas, r, [i, START[c["start_ration"]], SHOCK[c["shock"]], RESP[c["response"]],
                 {"optimal": "Βέλτιστη λύση", "unchanged": "Χωρίς νέα επίλυση"}[c["status"]],
                 "=" + dot(price), f"=F{r}-F{start_row}", "=" + dot("D"),
                 "Κανένα" if c["footprint_cap_kg_co2e_per_t"] is None else c["footprint_cap_kg_co2e_per_t"],
                 "Τηρούνται" if c["nutrients_ok"] else "Δεν τηρούνται",
                 "Σιτάρι 50% (όριο 25%)" if over else "Τηρούνται",
                 "=" + "+".join(f"ABS(Συνθέσεις!{L(5 + j)}{q}-Συνθέσεις!{L(5 + j)}{s})" for j in range(9)), f"=L{r}/2", c["MEswine_achieved"]], {1: "0", 6: "0.00", 7: "0.00", 14: "0"})

# Nutrients
nut, r = sheet("Θρεπτικά", [7, 21, 21, 23] + [14] * 9 + [15])
put(nut, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση"] + [f"{n} (g/kg)" for _, n in NUT] + ["Ενέργεια ME (kcal/kg)"], head=True)
r += 1
put(nut, r, ["", "Ελάχιστη απαίτηση", "", ""] + [f"=Δεδομένα!C{need_row[k]}" for k, _ in NUT] + ["Δεν επιβλήθηκε"], {c: "0.00" for c in range(5, 14)})
nut.freeze_panes = nut.cell(r + 1, 5)
for i, c in enumerate(cases, 1):
    r += 1
    put(nut, r, [i, START[c["start_ration"]], SHOCK[c["shock"]], RESP[c["response"]]] + [c[f"{k}_achieved"] for k, _ in NUT] + [c["MEswine_achieved"]], {1: "0", 14: "0", **{x: "0.00" for x in range(5, 14)}})

# Extra
ext, r = sheet("Επιπλέον δοκιμές", [24, 24, 20, 20, 20, 20])
ext.cell(r, 1, "Κριθάρι +20%")
r += 1
put(ext, r, ["Αρχική λύση", "Αρχικό κόστος (€/τόνο)", "Κόστος χωρίς αλλαγή (€/τόνο)", "Αύξηση (€/τόνο)", "Αντικαθίσταται: ελάχιστο κόστος (kg/τόνο)", "Αντικαθίσταται: ελάχιστη αλλαγή (kg/τόνο)"], head=True)
bar = order.index("Κριθάρι")
# Moved kg solved with scipy linprog on the same inputs (independent of GLPK).
for s, moved in (("MIN_COST", 17.27), ("INTERMEDIATE", 27.26), ("MIN_FOOTPRINT", 0)):
    r += 1
    q, k = row_of[f"START_{s}"], case_row[f"START_{s}"]
    put(ext, r, [START[s], f"='21 περιπτώσεις'!F{k}", f"=B{r}+Συνθέσεις!{L(5 + bar)}{q}*Δεδομένα!B{F0 + bar}*0.2/1000", f"=C{r}-B{r}", moved, 0], {2: "0.00", 3: "0.00", 4: "0.00"})
r += 2
ext.cell(r, 1, "Σιτάρι +20% με ελάχιστη ενέργεια")
r += 1
put(ext, r, ["Ελάχιστη ενέργεια ME", "Αρχική λύση", "Αντικαθίσταται: ελάχιστο κόστος (kg/τόνο)", "Αντικαθίσταται: ελάχιστη αλλαγή (kg/τόνο)", "Μείωση (%)"], head=True)
for p in me_pairs:
    if p["shock"] == "PRICE_SHOCK":
        r += 1
        a, b = p["min_cost_moved_kg_per_t"], p["min_change_moved_kg_per_t"]
        put(ext, r, ["3.000 kcal/kg" if "3000" in p["pair_id"] else "3.100 kcal/kg", START[p["start_ration"]], a, b, (1 - b / a) * 100 if a > 0.01 else "Καμία αλλαγή"])
r += 1
ext.cell(r, 1, "Με σιτάρι έως 25% δεν υπάρχει εφικτή λύση στα 3.000 και 3.100")

# Scenarios
sc, r = sheet("Σενάρια", [28, 80])
for a, b in (
    ("Αρχική: ελάχιστο κόστος", "Ελάχιστο κόστος με κάλυψη των απαιτήσεων"),
    ("Αρχική: ελάχιστο αποτύπωμα", "Ελάχιστο ανθρακικό αποτύπωμα, ίδιες απαιτήσεις"),
    ("Αρχική: ενδιάμεση", "Ελάχιστο κόστος με όριο αποτυπώματος στο μέσο των δύο παραπάνω"),
    ("Σενάριο τιμής", "Μαλακό σιτάρι +20%"),
    ("Σενάριο διαθεσιμότητας", "Μαλακό σιτάρι έως 25% (από 50%)"),
    ("Χωρίς αναπροσαρμογή", "Ίδια σύνθεση με την αρχική"),
    ("Ελάχιστο κόστος", "Νέα επίλυση για κόστος, αποτύπωμα έως της αρχικής"),
    ("Ελάχιστη αλλαγή", "Ελάχιστο άθροισμα απόλυτων διαφορών από την αρχική, κόστος έως +1% από το ελάχιστο, αποτύπωμα έως της αρχικής"),
):
    put(sc, r, [a, b])
    r += 1

wb.remove(wb["Sheet"])
wb._sheets = [wb[n] for n in ("21 περιπτώσεις", "Συνθέσεις", "Θρεπτικά", "Δεδομένα", "Σενάρια", "Επιπλέον δοκιμές")]
wb.active = 0
wb.save(OUT)
print(OUT)

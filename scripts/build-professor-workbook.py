"""Build the Greek, reader-friendly workbook from the verified v3 workbook.

uv run --with openpyxl python scripts/build-professor-workbook.py
Then recalculate with LibreOffice so that the formulas carry cached values.
"""
import json
from pathlib import Path

import openpyxl
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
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
pairs = rows("Cases", "pair_id")
me_pairs = rows("Sensitivity", "pair_id")
assert len(cases) == 21 and len(pairs) == 6 and len(me_pairs) == 12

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
INK, HEAD, WARN = "1C1C1A", PatternFill("solid", fgColor="E8E6E1"), PatternFill("solid", fgColor="FCE8C8")
line = Border(bottom=Side(style="thin", color="D5D2CB"))


def sheet(title, heading, widths, notes=()):
    ws = wb.create_sheet(title)
    ws.sheet_view.showGridLines = False
    ws["A1"] = heading
    ws["A1"].font = Font(name="Calibri", size=15, bold=True, color=INK)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[L(i)].width = w
    r = 2
    for n in notes:
        ws.cell(r, 1, n).font = Font(name="Calibri", size=11, color="5C5A55")
        r += 1
    ws.page_setup.orientation, ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = "landscape", 1, 0
    ws.sheet_properties.pageSetUpPr = openpyxl.worksheet.properties.PageSetupProperties(fitToPage=True)
    return ws, r + 1


def put(ws, r, values, fmt=None, head=False, nums=()):
    for c, v in enumerate(values, 1):
        x = ws.cell(r, c, v)
        x.font = Font(name="Calibri", size=11, bold=head, color=INK)
        x.border = line
        num = not head and (isinstance(v, (int, float)) or (isinstance(v, str) and v.startswith("=")))
        x.alignment = Alignment(vertical="center", wrap_text=True, horizontal="right" if num or c in nums else "left", indent=0 if num or c in nums else 1)
        if head:
            x.fill = HEAD
            ws.row_dimensions[r].height = 50
        if num:
            x.number_format = (fmt or {}).get(c, "#,##0.0")


def text(ws, r, value, width, height, bold=False):
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=width)
    ws.cell(r, 1, value).font = Font(name="Calibri", size=11, bold=bold, color=INK)
    ws.cell(r, 1).alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = height


# Data
dat, r = sheet("Δεδομένα", "Δεδομένα εισόδου", [26, 12, 14, 15, 13] + [13] * 10 + [44, 46],
               ["Χοίροι 75-100 kg. Όλες οι τιμές αναφέρονται σε τροφή ως έχει."])
put(dat, r, ["Πρώτη ύλη", "Τιμή (€/τόνο)", "Τιμή με σιτάρι +20%", "Αποτύπωμα (kg CO₂-eq/τόνο)", "Ανώτατη συμμετοχή (%)", "Ενέργεια ME (kcal/kg)"] + [f"{n} (g/kg)" for _, n in NUT] + ["Πηγή τιμής", "Αποτύπωμα: εγγραφή στο Feed Tables (ILCD)"], head=True, nums=range(2, 16))
F0 = r + 1
for f in feeds:
    r += 1
    put(dat, r, [NAME.get(f["Title"], f["Title"]), f["price"] * 1000, f"=B{r}*1.2" if f["Title"].startswith("Σιτάρι") else f"=B{r}", f["footprint"] * 1000, caps[f["Title"]], f["MEswine"]] + [f[k] for k, _ in NUT] + [PRICE_SRC[f["Title"]], f["footprint_ref"]], {5: "0", 6: "#,##0"})
r += 2
put(dat, r, ["Ελάχιστη απαίτηση", "Πίνακας (90% ΞΟ)", "Στο μοντέλο (87% ΞΟ)"], head=True, nums=(2, 3))
need_row = {}
for k, n in NUT:
    r += 1
    need_row[k] = r
    put(dat, r, [f"{n} (g/kg)", need[k], f"=B{r}*870/900"], {2: "0.0", 3: "0.00"})
r += 1
put(dat, r, ["Ενέργεια ME (kcal/kg)", 3300, f"=B{r}*870/900"], {2: "#,##0", 3: "#,##0"})
dat.cell(r, 4, "Δεν μπήκε ως περιορισμός στις 21 περιπτώσεις.").font = Font(name="Calibri", size=11, bold=True, color=INK)
for n in ("Απαιτήσεις: Merck Veterinary Manual, προσαρμογή από NRC (2012). Αφορούν ολικά (όχι πεπτά) αμινοξέα και ολικό φώσφορο.",
          "Θρεπτική σύσταση: ελληνικός πίνακας ζωοτροφών (Φλώρου-Πανέρη, Χρηστάκη, Γιάννενας 2013). Η ξηρή ουσία 87% είναι παραδοχή.",
          "Αποτύπωμα σογιαλεύρου: χρησιμοποιήθηκε η εγγραφή για σογιάλευρο 48 Βραζιλίας. Ανώτατα όρια: βασίστηκαν στο Feedipedia για τα δημητριακά, ενώ τα υπόλοιπα είναι προσωρινές παραδοχές."):
    r += 1
    dat.cell(r + 1, 1, n).font = Font(name="Calibri", size=11, color="5C5A55")

# Compositions
com, r = sheet("Συνθέσεις", "Αναλυτικές συνθέσεις (kg/τόνο)", [7, 21, 21, 23] + [13] * 9 + [11])
put(com, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση"] + [NAME.get(t, t) for t in order] + ["Σύνολο"], head=True, nums=(1, *range(5, 15)))
com.freeze_panes = com.cell(r + 1, 5)
C0 = r + 1
row_of = {}
for i, c in enumerate(cases, 1):
    r += 1
    row_of[c["case_id"]] = r
    put(com, r, [i, START[c["start_ration"]], SHOCK[c["shock"]], RESP[c["response"]]] + [comp[c["case_id"]][t] for t in order] + [f"=SUM(E{r}:M{r})"], {1: "0"})

# Cases
cas, r = sheet("21 περιπτώσεις", "Οι 21 περιπτώσεις", [7, 21, 21, 23, 20, 12, 14, 15, 15, 17, 30, 15, 15, 13],
               ["Κόστος, αποτύπωμα και μεταβολή υπολογίζονται με τύπους από τα φύλλα «Δεδομένα» και «Συνθέσεις».",
                "Συνολική μεταβολή: άθροισμα των απόλυτων διαφορών ανά πρώτη ύλη. Ποσότητα που αντικαθίσταται: το μισό της."])
put(cas, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση", "Κατάσταση επίλυσης", "Κόστος (€/τόνο)", "Διαφορά από αρχική (€/τόνο)", "Αποτύπωμα (kg CO₂-eq/τόνο)", "Όριο αποτυπώματος", "Διατροφικοί περιορισμοί", "Όρια συμμετοχής", "Συνολική μεταβολή (kg/τόνο)", "Αντικαθίσταται (kg/τόνο)", "Ενέργεια ME (kcal/kg)"], head=True, nums=(1, 6, 7, 8, 9, 12, 13, 14))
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
                 "Εκτός ορίου: σιτάρι 50% αντί για έως 25%" if over else "Τηρούνται",
                 "=" + "+".join(f"ABS(Συνθέσεις!{L(5 + j)}{q}-Συνθέσεις!{L(5 + j)}{s})" for j in range(9)), f"=L{r}/2", c["MEswine_achieved"]], {1: "0", 6: "0.00", 7: "0.00", 14: "#,##0"}, nums=(9,))
    if over:
        cas.cell(r, 11).fill = WARN

# Nutrients
nut, r = sheet("Διατροφικός έλεγχος", "Θρεπτικά στοιχεία ανά περίπτωση (g/kg ως έχει)", [7, 21, 21, 23] + [14] * 9 + [15])
put(nut, r, ["Α/Α", "Αρχική λύση", "Σενάριο", "Αντιμετώπιση"] + [n for _, n in NUT] + ["Ενέργεια ME (kcal/kg)"], head=True, nums=(1, *range(5, 15)))
r += 1
put(nut, r, ["", "Ελάχιστη απαίτηση", "", ""] + [f"=Δεδομένα!C{need_row[k]}" for k, _ in NUT] + ["Δεν επιβλήθηκε"], {c: "0.00" for c in range(5, 14)}, nums=(14,))
nut.freeze_panes = nut.cell(r + 1, 5)
for i, c in enumerate(cases, 1):
    r += 1
    put(nut, r, [i, START[c["start_ration"]], SHOCK[c["shock"]], RESP[c["response"]]] + [c[f"{k}_achieved"] for k, _ in NUT] + [c["MEswine_achieved"]], {1: "0", 14: "#,##0", **{x: "0.00" for x in range(5, 14)}})

# Extra
ext, r = sheet("Επιπλέον δοκιμές", "Δοκιμές εκτός των 21 περιπτώσεων", [24, 24, 20, 20, 20, 20])
text(ext, r, "Αύξηση τιμής 20% στο κριθάρι, με τις ίδιες αρχικές λύσεις", 6, 20, True)
r += 1
put(ext, r, ["Αρχική λύση", "Αρχικό κόστος (€/τόνο)", "Κόστος χωρίς αλλαγή (€/τόνο)", "Αύξηση (€/τόνο)", "Αντικαθίσταται: ελάχιστο κόστος (kg/τόνο)", "Αντικαθίσταται: ελάχιστη αλλαγή (kg/τόνο)"], head=True, nums=range(2, 7))
bar = order.index("Κριθάρι")
# Moved kg solved with scipy linprog on the same inputs (independent of GLPK).
for s, moved in (("MIN_COST", 17.27), ("INTERMEDIATE", 27.26), ("MIN_FOOTPRINT", 0)):
    r += 1
    q, k = row_of[f"START_{s}"], case_row[f"START_{s}"]
    put(ext, r, [START[s], f"='21 περιπτώσεις'!F{k}", f"=B{r}+Συνθέσεις!{L(5 + bar)}{q}*Δεδομένα!B{F0 + bar}*0.2/1000", f"=C{r}-B{r}", moved, 0], {2: "0.00", 3: "0.00", 4: "0.00"})
r += 2
text(ext, r, "Αύξηση τιμής σιταριού 20% με ελάχιστη ενέργεια ως περιορισμό (νέα επίλυση και των αρχικών λύσεων)", 6, 20, True)
r += 1
put(ext, r, ["Ελάχιστη ενέργεια ME", "Αρχική λύση", "Αντικαθίσταται: ελάχιστο κόστος (kg/τόνο)", "Αντικαθίσταται: ελάχιστη αλλαγή (kg/τόνο)", "Μείωση (%)"], head=True, nums=(3, 4, 5))
for p in me_pairs:
    if p["shock"] == "PRICE_SHOCK":
        r += 1
        a, b = p["min_cost_moved_kg_per_t"], p["min_change_moved_kg_per_t"]
        put(ext, r, ["3.000 kcal/kg" if "3000" in p["pair_id"] else "3.100 kcal/kg", START[p["start_ration"]], a, b, (1 - b / a) * 100 if a > 0.01 else "Καμία αλλαγή"], nums=(5,))
r += 1
text(ext, r, "Με όριο σιταριού 25% δεν υπάρχει εφικτή λύση σε καμία από τις δύο τιμές ενέργειας. Στα 3.100 kcal/kg οι τρεις αρχικές λύσεις συμπίπτουν.", 6, 34)
img = Image(str(D / "professor/diagramma-sitari-krithari.png"))
scale = 760 / img.width
img.width, img.height = 760, int(img.height * scale)
ext.add_image(img, f"A{r + 2}")

# Summary
top, r = sheet("Σύνοψη", "Αναπροσαρμογή σιτηρεσίων: πρώτα αποτελέσματα", [24, 22, 20, 20, 14, 16, 24])
text(top, r, "Το ερώτημα: μπορεί μια μικρή οικονομική επιβάρυνση, έως 1%, να επιτρέψει σημαντικά μικρότερες αλλαγές στη σύνθεση; Η ποσότητα που αντικαθίσταται είναι το μισό του αθροίσματος των απόλυτων διαφορών ανά πρώτη ύλη. Τα αποτελέσματα είναι προκαταρκτικά.", 7, 50)
r += 2
put(top, r, ["Αρχική λύση", "Σενάριο", "Αντικαθίσταται: ελάχιστο κόστος (kg/τόνο)", "Αντικαθίσταται: ελάχιστη αλλαγή (kg/τόνο)", "Μείωση (%)", "Επιπλέον κόστος (€/τόνο)", "Παρατήρηση"], head=True, nums=(3, 4, 5, 6))
for s in ("MIN_COST", "INTERMEDIATE", "MIN_FOOTPRINT"):
    for sh in ("PRICE_SHOCK", "AVAILABILITY_SHOCK"):
        r += 1
        a, b = (case_row[f"START_{s}__{sh}__{x}"] for x in ("MIN_COST", "MIN_CHANGE"))
        p = next(p for p in pairs if p["pair_id"] == f"{s}__{sh}")
        moved = p["min_cost_moved_kg_per_t"] > 0.01
        note = "Δεν χρειάστηκε αλλαγή" if not moved else {"MIN_COST__PRICE_SHOCK": "Μικρή μείωση", "MIN_COST__AVAILABILITY_SHOCK": "Σχεδόν καμία μείωση", "INTERMEDIATE__PRICE_SHOCK": "Η μεγαλύτερη μείωση"}[p["pair_id"]]
        put(top, r, [START[s], SHOCK[sh], f"='21 περιπτώσεις'!M{a}", f"='21 περιπτώσεις'!M{b}", f"=(1-D{r}/C{r})*100" if moved else "", f"=ROUND('21 περιπτώσεις'!F{b}-'21 περιπτώσεις'!F{a},4)", note], {6: "0.00"})
r += 2
for t, h in (
    ("Επιλογή πρώτης ύλης. Η πρώτη δοκιμή έγινε με το σογιάλευρο, που συμμετείχε μόνο με 2-3%, και οι συνθέσεις δεν άλλαζαν. Το σιτάρι επιλέχθηκε μετά, ως η πρώτη ύλη με το μεγαλύτερο μερίδιο κόστους στη λύση ελάχιστου κόστους.", 50),
    ("Ενέργεια. Δεν επιβλήθηκε ελάχιστη τιμή. Οι αρχικές λύσεις δίνουν 2.848-3.034 kcal ME/kg, ενώ ο πίνακας αντιστοιχεί σε 3.190. Στο φύλλο «Επιπλέον δοκιμές» φαίνεται πώς αλλάζει το αποτέλεσμα με 3.000 και 3.100.", 50),
    ("Διαθεσιμότητα. Το όριο 25% για το σιτάρι επηρέασε μόνο τη λύση ελάχιστου κόστους. Οι άλλες δύο ήταν ήδη κάτω από αυτό.", 34),
):
    text(top, r, t, 7, h)
    r += 1
r += 1
text(top, r, "Σημεία προς συζήτηση", 7, 20, True)
for t in ("1. Ποια ελάχιστη ενέργεια πρέπει να μπει ως περιορισμός;",
          "2. Αρκεί μία πρώτη ύλη ανά σενάριο ή χρειάζεται να εξεταστούν όλες οι βασικές;",
          "3. Είναι ρεαλιστικά τα ανώτατα όρια για το μπιζέλι (20%) και το ηλιάλευρο (15%); Και οι τρεις αρχικές λύσεις φτάνουν σε αυτά και δεν περιέχουν καλαμπόκι."):
    r += 1
    text(top, r, t, 7, 34 if len(t) > 110 else 18)

# Scenarios
sc, r = sheet("Σενάρια", "Περιγραφή σεναρίων", [30, 100])
for a, b in (
    ("Αρχική: ελάχιστο κόστος", "Το φθηνότερο μείγμα που καλύπτει τις απαιτήσεις."),
    ("Αρχική: ελάχιστο αποτύπωμα", "Το μείγμα με το μικρότερο ανθρακικό αποτύπωμα που καλύπτει τις ίδιες απαιτήσεις."),
    ("Αρχική: ενδιάμεση", "Ελάχιστο κόστος, με όριο αποτυπώματος στο μέσο των δύο προηγούμενων λύσεων."),
    ("Σενάριο τιμής", "Η τιμή του μαλακού σιταριού αυξάνεται κατά 20%."),
    ("Σενάριο διαθεσιμότητας", "Το μαλακό σιτάρι περιορίζεται στο 25% του μείγματος και για τις τρεις αρχικές λύσεις. Το βασικό όριο είναι 50%."),
    ("Χωρίς αναπροσαρμογή", "Η αρχική σύνθεση μένει ίδια και ελέγχονται το κόστος και η τήρηση των περιορισμών."),
    ("Ελάχιστο κόστος", "Νέα επίλυση με τις ίδιες απαιτήσεις και αποτύπωμα έως εκείνο της αρχικής λύσης."),
    ("Ελάχιστη αλλαγή", "Ελαχιστοποιείται το άθροισμα των απόλυτων διαφορών από την αρχική σύνθεση, με τους ίδιους περιορισμούς και κόστος έως 1% πάνω από τη λύση ελάχιστου κόστους."),
):
    put(sc, r, [a, b])
    r += 1

wb.remove(wb["Sheet"])
wb._sheets = [wb[n] for n in ("Σύνοψη", "Σενάρια", "21 περιπτώσεις", "Συνθέσεις", "Διατροφικός έλεγχος", "Δεδομένα", "Επιπλέον δοκιμές")]
wb.active = 0
for ws in wb:
    ws.sheet_view.tabSelected = ws.title == "Σύνοψη"
wb.save(OUT)
print(OUT)

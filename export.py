# -*- coding: utf-8 -*-
"""Экспорт данных книги в JSON для сайта."""
import openpyxl, json, os, datetime, re

P = r"C:\Users\АиМО Тихорецк\Desktop\Проект\База Березанское ЛПУМГ.xlsm"
OUT = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\data.json"

wb = openpyxl.load_workbook(P, keep_vba=True, data_only=True)

def norm(v):
    if v is None: return ""
    if isinstance(v, datetime.datetime):
        return v.strftime("%d.%m.%Y")
    if isinstance(v, datetime.date):
        return v.strftime("%d.%m.%Y")
    s = str(v).strip()
    return s

def rows(ws, start, cols):
    out = []
    for r in range(start, ws.max_row + 1):
        vals = [norm(ws.cell(r, c).value) for c in cols]
        if any(vals):
            out.append(vals)
    return out

data = {}

# ---------- ГРС ----------
ws = wb["Системы"]
grs = []
for r in range(2, ws.max_row + 1):
    v = norm(ws.cell(r, 6).value)
    if v and v != "Список ГРС" and v not in grs:
        grs.append(v)
data["grs"] = grs

# ---------- Системы ----------
systems = {}
for r in range(2, ws.max_row + 1):
    g = norm(ws.cell(r, 1).value)
    s = norm(ws.cell(r, 2).value)
    k = norm(ws.cell(r, 3).value)
    if g and s:
        systems.setdefault(g, []).append({"name": s, "tk": k})
data["systems"] = systems

# ---------- Поверка ----------
ws = wb["Поверка"]
pov = []
for r in range(3, ws.max_row + 1):
    name = norm(ws.cell(r, 1).value)
    if not name: continue
    pov.append({
        "name": name,
        "serial": norm(ws.cell(r, 2).value),
        "type": norm(ws.cell(r, 3).value),
        "resp": norm(ws.cell(r, 4).value),
        "comment": norm(ws.cell(r, 5).value),
        "object": norm(ws.cell(r, 6).value),
        "gosreestr": norm(ws.cell(r, 7).value),
        "date": norm(ws.cell(r, 8).value),
        "valid": norm(ws.cell(r, 9).value),
        "cert": norm(ws.cell(r, 10).value),
        "card": norm(ws.cell(r, 11).value),
        "card_reestr": norm(ws.cell(r, 12).value),
        "match": norm(ws.cell(r, 13).value),
        "card_type": norm(ws.cell(r, 14).value),
        "verifier": norm(ws.cell(r, 15).value),
        "owner": norm(ws.cell(r, 16).value),
        "year": norm(ws.cell(r, 17).value),
        "note": norm(ws.cell(r, 18).value),
    })
data["poverka"] = pov

# ---------- Справочник (ТК) ----------
ws = wb["Справочник"]
sp = []
cur_g = ""
cur_s = ""
for r in range(2, ws.max_row + 1):
    g = norm(ws.cell(r, 1).value)
    s = norm(ws.cell(r, 2).value)
    if g: cur_g = g
    if s: cur_s = s
    num = norm(ws.cell(r, 3).value)
    nm = norm(ws.cell(r, 4).value)
    if num and nm:
        sp.append({"grs": cur_g, "system": cur_s, "num": num, "name": nm})
data["spravochnik"] = sp

# ---------- ТО_Данные ----------
ws = wb["ТО_Данные"]
to = []
for r in range(2, ws.max_row + 1):
    v = [norm(ws.cell(r, c).value) for c in range(1, 10)]
    if any(v):
        to.append({"num": v[0], "date": v[1], "grs": v[2], "system": v[3],
                   "who": v[4], "operator": v[5], "note": v[6], "recorded": v[7], "act": v[8]})
data["to"] = to

# ---------- Замечания_Данные ----------
ws = wb["Замечания_Данные"]
zam = []
for r in range(2, ws.max_row + 1):
    v = [norm(ws.cell(r, c).value) for c in range(1, 8)]
    if any(v):
        zam.append({"num": v[0], "grs": v[1], "date": v[2], "text": v[3],
                    "photo": v[4], "who": v[5], "recorded": v[6]})
data["zamechania"] = zam

# ---------- Связи_Сканы ----------
ws = wb["Связи_Сканы"]
sv = []
for r in range(2, ws.max_row + 1):
    g = norm(ws.cell(r, 1).value)
    f = norm(ws.cell(r, 2).value)
    if g and f:
        sv.append({"grs": g, "file": f})
data["svyazi"] = sv

# ---------- Акты ----------
ws = wb["Акты"]
acts = []
for r in range(2, ws.max_row + 1):
    v = [norm(ws.cell(r, c).value) for c in range(1, 4)]
    if any(v):
        acts.append({"grs": v[0], "system": v[1], "file": v[2]})
data["akty"] = acts

# ---------- Инструкции (матрица) ----------
MP = r"C:\Users\АиМО Тихорецк\Desktop\Проект\Использование инструкций по ГРС.xlsx"
instr = {"grs": [], "items": []}
if os.path.exists(MP):
    m = openpyxl.load_workbook(MP, read_only=True)
    ms = m.active
    ig = []
    c = 3
    while True:
        v = ms.cell(4, c).value
        if not v or str(v).strip() in ("Всего ГРС", ""):
            break
        ig.append(str(v).strip()); c += 1
    instr["grs"] = ig
    r = 5
    while True:
        nm = ms.cell(r, 2).value
        if not nm or str(nm).strip().startswith("ИТОГО"):
            break
        marks = [ig[i] for i in range(len(ig)) if str(ms.cell(r, 3+i).value or "").strip() == "+"]
        if marks:
            instr["items"].append({"name": str(nm).strip(), "grs": marks})
        r += 1
    m.close()
data["instructions"] = instr

# ---------- мета ----------
data["meta"] = {
    "org": "Березанское ЛПУМГ",
    "company": "ООО «Газпром трансгаз Краснодар»",
    "built": datetime.datetime.now().strftime("%d.%m.%Y %H:%M"),
    "counts": {
        "grs": len(grs),
        "poverka": len(pov),
        "to": len(to),
        "zamechania": len(zam),
        "svyazi": len(sv),
        "akty": len(acts),
        "spravochnik": len(sp),
    }
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

print("data.json:", os.path.getsize(OUT), "байт")
print("ГРС:", len(grs))
print("Поверка:", len(pov))
print("ТО:", len(to))
print("Замечания:", len(zam))
print("Связи:", len(sv))
print("Акты:", len(acts))
print("Справочник:", len(sp))
print("Инструкции:", len(instr["items"]))

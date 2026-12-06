# -*- coding: utf-8 -*-
"""Обновляет data.json: извлекает URL карточек из гиперссылок Excel."""
import openpyxl, json, os

P = r"C:\Users\АиМО Тихорецк\Desktop\Проект\База Березанское ЛПУМГ.xlsm"
D = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\data.json"

wb = openpyxl.load_workbook(P, keep_vba=True, data_only=True)
ws = wb["Поверка"]

# собираем URL из гиперссылок колонки K (11)
urls = {}
for r in range(3, ws.max_row + 1):
    c = ws.cell(r, 11)
    serial = str(ws.cell(r, 2).value or "").strip()
    if not serial:
        continue
    target = None
    if c.hyperlink is not None:
        target = c.hyperlink.target
    if not target:
        # иногда URL лежит прямо в значении
        v = str(c.value or "").strip()
        if v.startswith("http"):
            target = v
    if target:
        urls[serial] = target

wb.close()

with open(D, encoding="utf-8") as f:
    data = json.load(f)

fixed = 0
for p in data["poverka"]:
    s = str(p.get("serial", "")).strip()
    if s in urls:
        p["card"] = urls[s]
        fixed += 1
    elif p.get("card") and not str(p["card"]).startswith("http"):
        p["card"] = ""

with open(D, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

print("URL карточек извлечено:", fixed)
print("всего приборов:", len(data["poverka"]))
print("с URL:", sum(1 for p in data["poverka"] if str(p.get("card", "")).startswith("http")))
print("размер:", os.path.getsize(D))

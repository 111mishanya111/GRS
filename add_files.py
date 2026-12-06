# -*- coding: utf-8 -*-
import json, os

P = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\data.json"
INSTR = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\site\docs\instructions"
TK = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\site\docs\tk"

with open(P, encoding="utf-8") as f:
    d = json.load(f)

# карта короткое имя -> реальный файл
instr_files = {}
for fn in os.listdir(INSTR):
    if not fn.lower().endswith(".pdf"): continue
    base = os.path.splitext(fn)[0]
    for pre in ("Инструкция по эксплуатации  ", "Инструкция по эксплуатации ", "Инструкция по эксплуатации"):
        if base.startswith(pre):
            base = base[len(pre):]
            break
    instr_files[base.strip()] = fn

tk_files = sorted(fn for fn in os.listdir(TK) if fn.lower().endswith((".xlsx", ".xls")))

d["instrFiles"] = instr_files
d["tkFiles"] = tk_files

with open(P, "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, separators=(",", ":"))

print("инструкций:", len(instr_files))
print("техкарт:", len(tk_files))
print("размер:", os.path.getsize(P))
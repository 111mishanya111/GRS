# -*- coding: utf-8 -*-
"""Добавляет стабильный id каждому прибору для QR-кодов.

ID = нормализованный заводской номер. При коллизии — суффикс -2, -3.
Порядок разрешения коллизий детерминирован: сортировка по (ГРС, госреестр).
Это гарантирует, что при повторной генерации data.json ID не поменяются.
"""
import json, os, re

D = r"C:\Users\АиМО Тихорецк\Desktop\Проект\_site\data.json"

with open(D, encoding="utf-8") as f:
    data = json.load(f)

def norm_grs(obj):
    m = re.match(r"^ГРС\s+([^,]+)", str(obj or ""), re.I)
    return m.group(1).strip() if m else ""

def slug(serial):
    """Нормализует заводской номер в безопасный для URL вид."""
    s = str(serial or "").strip()
    if not s:
        return "bez-nomera"
    # заменяем проблемные символы
    s = s.replace('"', "").replace("'", "").replace("\\", "-").replace("/", "-")
    s = s.replace(" ", "-").replace(",", "-").replace("№", "N")
    s = re.sub(r"-+", "-", s)
    s = s.strip("-")
    return s or "bez-nomera"

# группируем по базовому слагу
groups = {}
for idx, p in enumerate(data["poverka"]):
    base = slug(p.get("serial"))
    p["_idx"] = idx
    groups.setdefault(base, []).append(p)

# разрешаем коллизии детерминированно
for base, items in groups.items():
    if len(items) == 1:
        items[0]["id"] = base
        continue
    # сортируем по (ГРС, госреестр, дата) — стабильный порядок
    items_sorted = sorted(items, key=lambda x: (
        norm_grs(x.get("object")),
        str(x.get("gosreestr") or ""),
        str(x.get("date") or ""),
        str(x.get("cert") or ""),
    ))
    for n, p in enumerate(items_sorted, 1):
        p["id"] = base if n == 1 else f"{base}-{n}"

# убираем служебное поле
for p in data["poverka"]:
    p.pop("_idx", None)

# проверка уникальности
ids = [p["id"] for p in data["poverka"]]
assert len(ids) == len(set(ids)), "ID не уникальны!"

# статистика
dup_ids = [k for k, v in groups.items() if len(v) > 1]

with open(D, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

print("приборов:", len(data["poverka"]))
print("уникальных ID:", len(set(ids)))
print("групп с коллизиями:", len(dup_ids))
print("примеры ID:", ", ".join(ids[:5]))
print("примеры с суффиксом:", ", ".join([i for i in ids if re.search(r"-\d+$", i)][:5]))
print("размер:", os.path.getsize(D))

"""Ghép content/*.txt thành data.js cho trang mind map.

Cú pháp file nội dung (các trường cách nhau bằng " | "):
  @ số môn | tên môn | tên tiếng Việt | Reading đầu tiên trong Question Bank
  = số bài | tên bài | tên tiếng Việt | trang PDF curriculum
  # chủ đề | tên tiếng Việt | trang PDF curriculum
  - thuật ngữ | tiếng Việt | định nghĩa tiếng Anh | định nghĩa tiếng Việt | công thức (không bắt buộc)
Số trang và số Reading chỉ để tra cứu khi sửa, không đưa lên trang.
"""
import json
import pathlib
import sys

here = pathlib.Path(__file__).parent
subjects, errors = [], []

for path in sorted((here / "content").glob("*.txt")):
    subject = module = topic = None
    for no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        mark, parts = line[0], [p.strip() for p in line[1:].split(" | ")]
        where = f"{path.name}:{no}"
        if mark == "@" and len(parts) == 4:
            subject = {"id": int(parts[0]), "en": parts[1], "vi": parts[2], "c": []}
            subjects.append(subject)
        elif mark == "=" and len(parts) == 4:
            module = {"n": int(parts[0]), "en": parts[1], "vi": parts[2], "c": []}
            subject["c"].append(module)
        elif mark == "#" and len(parts) == 3:
            topic = {"en": parts[0], "vi": parts[1], "c": []}
            module["c"].append(topic)
        elif mark == "-" and len(parts) in (4, 5):
            if not all(parts):
                errors.append(f"{where}: trường trống: {line}")
            term = {"en": parts[0], "vi": parts[1], "d": parts[2], "dv": parts[3]}
            if len(parts) == 5:
                term["f"] = parts[4]
            topic["c"].append(term)
        else:
            errors.append(f"{where}: sai cú pháp: {line}")

if errors:
    sys.exit("\n".join(errors))

subjects.sort(key=lambda s: s["id"])
(here / "data.js").write_text(
    "window.CFA=" + json.dumps(subjects, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
for s in subjects:
    print(f'{s["id"]:>2} {s["en"]}: {len(s["c"])} bài, {sum(len(t["c"]) for m in s["c"] for t in m["c"])} mục')
print("Tổng:", sum(len(t["c"]) for s in subjects for m in s["c"] for t in m["c"]))

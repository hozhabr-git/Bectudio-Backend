"""Extract numbered answers from the user-provided PDF's pdftotext -layout output."""
import json
import re
import sys
from pathlib import Path

text = re.sub('[\u202a-\u202e\u200e\u200f]', '', Path(sys.argv[1]).read_text())
pages = text.split('\f')
digits = str.maketrans('۰۱۲۳۴۵۶۷۸۹', '0123456789')
lines = []
for page_number, page in enumerate(pages, 1):
    for line in page.splitlines():
        value = line.strip()
        if not value or value.startswith('نظری ·') or value.translate(digits).isdigit():
            continue
        lines.append((page_number, value))
markers = []
for i, (page, line) in enumerate(lines):
    if page < 20:
        continue
    normalized = line.translate(digits)
    match = re.search(r'دیتاپوینت\s*·?\s*(\d+)', normalized)
    if match and '·' in line and ('بند ' in line or 'Storyliving' in line or 'Brand Skin' in line):
        number = int(match[1])
    elif 'Storyliving' in line and 'افزوده بر شابلون' in line:
        number = 62
    else:
        continue
    title = re.sub(r'\s+[۰-۹0-9]+$', '', lines[i - 1][1]).strip()
    markers.append((number, page, i, title))
assert [item[0] for item in markers] == list(range(1, 69)), markers
end_pages = {12: 27, 24: 40, 35: 73, 45: 158, 62: 179, 68: 192}
answers = []
for index, (number, page, start, title) in enumerate(markers):
    stop = markers[index + 1][2] - 1 if index + 1 < len(markers) else len(lines)
    limit = end_pages.get(number, 202)
    body = [(p, value) for p, value in lines[start + 1:stop] if p <= limit]
    assert body, number
    answers.append({'number': number, 'title': title, 'sourcePage': page,
                    'sourceEndPage': body[-1][0], 'answer': '\n'.join(value for _, value in body)})
print(json.dumps(answers, ensure_ascii=False, indent=2))

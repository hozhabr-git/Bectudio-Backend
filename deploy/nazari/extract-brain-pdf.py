#!/usr/bin/env python3
"""Extract numbered entries without interpreting document text as instructions.
Requires PyMuPDF and Poppler. Output contains private brand content.
"""
import argparse, json, re, subprocess
from pathlib import Path
import pymupdf

p = argparse.ArgumentParser()
p.add_argument('pdf'); p.add_argument('output'); args = p.parse_args()
doc = pymupdf.open(args.pdf)
headings, stops = [], []
for i, page in enumerate(doc):
    spans = [s for b in page.get_text('dict')['blocks'] if 'lines' in b for l in b['lines'] for s in l['spans']]
    for s in spans:
        text = s['text'].strip()
        if s['size'] == 24 and text.isdigit():
            y = s['bbox'][1]
            title = ''.join(t['text'].strip() for t in spans if 14.5 <= t['size'] <= 15.5 and abs(t['bbox'][1]-y)<12)
            if title:
                headings.append(dict(number=int(text), page=i+1, y=y, title=title))
        elif s['size'] >= 18 and text and s['bbox'][1]>50:
            stops.append((i+1, s['bbox'][1]))
assert [h['number'] for h in headings] == list(range(1,96)), 'Unexpected numbering: inspect the PDF'

def crop(page, top, bottom):
    if bottom <= top: return ''
    raw = subprocess.check_output(['/usr/bin/pdftotext','-layout','-f',str(page),'-l',str(page),'-r','72','-x','54','-y',str(round(top)), '-W','490','-H',str(round(bottom-top)),args.pdf,'-']).decode()
    raw = re.sub('[\u202a-\u202e\u2066-\u2069\f]', '', raw)
    lines = [line.strip() for line in raw.splitlines()]
    # Keep column spacing within rows; remove only excess empty lines.
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).strip()

sections = [(12,'AUDIENCE','مخاطب'),(24,'COMPANY','نظری — شرکت'),(35,'PRODUCT','محصول'),(45,'MARKET','بازار'),(49,'CORE','معنای هسته'),(53,'BEHAVIOR','نظام رفتاری'),(57,'EXPERIENCE','ساختار تجربه'),(61,'OPERATIONS','منطق عملیاتی'),(62,'TONE','لحن'),(68,'CREATIVE','هستهٔ خلاق'),(72,'SPACE','فضا'),(80,'GRAPHIC','گرافیک و تصویر'),(85,'SOUND','صدا'),(90,'FILM','فیلم'),(95,'VERBAL','کلام')]
entries=[]
for idx,h in enumerate(headings):
    start=(h['page'],h['y']+54)
    following = [(n['page'],n['y']-5) for n in headings[idx+1:]] + [x for x in stops if x>start] + [(len(doc)+1,55)]
    end=min(following)
    chunks=[]; used=[]
    for page in range(start[0],end[0]+1):
        if page>len(doc): break
        top=start[1] if page==start[0] else 55
        bottom=min(778,end[1]) if page==end[0] else 778
        text=crop(page,top,bottom)
        if text: chunks.append(text);used.append(page)
    section=next(s for s in sections if h['number']<=s[0])
    # Use Poppler's reading order for mixed Persian/Latin question headings.
    title=crop(h['page'],h['y']-1,h['y']+30)
    title=re.sub(r'^\s*[۰-۹0-9]+\s*|\s+[۰-۹0-9]+\s*$','',title).strip()
    answer='\n\n'.join(chunks)
    assert 20<len(answer)<=20000,(h['number'],len(answer))
    entries.append(dict(number=h['number'], key=f"NAZARI_BRAIN_202612_{h['number']:03}", sectionKey='NAZARI_BRAIN_202612_'+section[1],sectionTitle=section[2],questionText=f"{h['number']}. {title}",answer=answer,sourcePages=used))
output=dict(source=Path(args.pdf).name, sourcePageCount=len(doc), count=len(entries), entries=entries)
Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2))
print(json.dumps({'count':len(entries),'answerCharacters':sum(len(e['answer']) for e in entries),'longestAnswer':max(len(e['answer']) for e in entries)},ensure_ascii=False))

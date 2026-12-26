export type CalendarSystem = "jalali" | "gregorian";

export type CalendarEntry = {
  system: CalendarSystem;
  year: number;
  month: number;
  day: number;
  label: string;
};

const PERSIAN_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

const ENGLISH_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number) {
  return ~~(a / b);
}

function mod(a: number, b: number) {
  return a - ~~(a / b) * b;
}

function jalCal(jy: number) {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jump = 0;
  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) return null;
  for (let i = 1; i < bl; i += 1) {
    const jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number) {
  let day =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  day = day - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return day;
}

function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = (div(i, 153) % 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  if (!r) return null;
  return (
    g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
  );
}

export function jalaliToGregorian(year: number, month: number, day: number) {
  const julian = j2d(year, month, day);
  if (julian == null) return null;
  return d2g(julian);
}

function isJalaliLeap(year: number) {
  return jalCal(year)?.leap === 0;
}

function monthLength(system: CalendarSystem, year: number, month: number) {
  if (system === "gregorian") return new Date(year, month, 0).getDate();
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  return isJalaliLeap(year) ? 30 : 29;
}

function weekdayIndex(entry: Pick<CalendarEntry, "system" | "year" | "month" | "day">) {
  if (entry.system === "gregorian") {
    return new Date(entry.year, entry.month - 1, entry.day).getDay();
  }
  const gregorian = jalaliToGregorian(entry.year, entry.month, entry.day);
  if (!gregorian) return 0;
  return new Date(gregorian.gy, gregorian.gm - 1, gregorian.gd).getDay();
}

export function toPersianDigits(value: string | number) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function englishMonth(token: string) {
  const name = token.toLowerCase();
  const index = ENGLISH_MONTHS.findIndex(
    (month) => month === name || month.slice(0, 3) === name.slice(0, 3),
  );
  return index === -1 ? 0 : index + 1;
}

function labelAfter(line: string, matched: string) {
  return line
    .slice(line.indexOf(matched) + matched.length)
    .replace(/^[\s|:–—\-/,]+/, "")
    .trim();
}

function pushEntry(
  entries: CalendarEntry[],
  entry: CalendarEntry | null,
) {
  if (!entry) return;
  if (entry.month < 1 || entry.month > 12 || entry.day < 1 || entry.day > 31) {
    return;
  }
  if (entry.day > monthLength(entry.system, entry.year, entry.month)) return;
  entries.push(entry);
}

export function parseCalendarEntries(text: string): CalendarEntry[] {
  const normalized = normalizeDigits(text.replace(/\r\n/g, "\n"));
  const entries: CalendarEntry[] = [];
  let context: { system: CalendarSystem; year: number; month: number } | null =
    null;

  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trim().replace(/^[-*•#]+\s*/, "");
    if (!line) continue;

    const monthHeading = line.match(
      new RegExp(`^(${PERSIAN_MONTHS.join("|")})\\s+(\\d{4})$`),
    );
    if (monthHeading) {
      context = {
        system: "jalali",
        month: PERSIAN_MONTHS.indexOf(monthHeading[1]) + 1,
        year: Number(monthHeading[2]),
      };
      continue;
    }
    const englishHeading = line.match(
      /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i,
    );
    if (englishHeading) {
      context = {
        system: "gregorian",
        month: englishMonth(englishHeading[1]),
        year: Number(englishHeading[2]),
      };
      continue;
    }

    const jalali = line.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (jalali && Number(jalali[1]) >= 1200 && Number(jalali[1]) < 1600) {
      pushEntry(entries, {
        system: "jalali",
        year: Number(jalali[1]),
        month: Number(jalali[2]),
        day: Number(jalali[3]),
        label: labelAfter(line, jalali[0]) || "Content",
      });
      continue;
    }
    const gregorian = line.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (gregorian && Number(gregorian[1]) >= 1900 && Number(gregorian[1]) < 2200) {
      pushEntry(entries, {
        system: "gregorian",
        year: Number(gregorian[1]),
        month: Number(gregorian[2]),
        day: Number(gregorian[3]),
        label: labelAfter(line, gregorian[0]) || "Content",
      });
      continue;
    }
    const persianNamed = line.match(
      new RegExp(`^(\\d{1,2})\\s+(${PERSIAN_MONTHS.join("|")})(?:\\s+(\\d{4}))?`),
    );
    if (persianNamed) {
      const year = persianNamed[3] ? Number(persianNamed[3]) : context?.year;
      if (year) {
        pushEntry(entries, {
          system: "jalali",
          year,
          month: PERSIAN_MONTHS.indexOf(persianNamed[2]) + 1,
          day: Number(persianNamed[1]),
          label: labelAfter(line, persianNamed[0]) || "Content",
        });
      }
      continue;
    }
    const englishNamed = line.match(
      /^(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+(\d{4}))?/i,
    );
    if (englishNamed) {
      const year = englishNamed[3] ? Number(englishNamed[3]) : context?.year;
      if (year) {
        pushEntry(entries, {
          system: "gregorian",
          year,
          month: englishMonth(englishNamed[2]),
          day: Number(englishNamed[1]),
          label: labelAfter(line, englishNamed[0]) || "Content",
        });
      }
      continue;
    }
    const dayOnly = line.match(/^(\d{1,2})\b/);
    if (context && dayOnly && Number(dayOnly[1]) <= 31) {
      pushEntry(entries, {
        system: context.system,
        year: context.year,
        month: context.month,
        day: Number(dayOnly[1]),
        label: labelAfter(line, dayOnly[1]) || "Content",
      });
    }
  }
  return entries;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function monthTitle(system: CalendarSystem, year: number, month: number, persian: boolean) {
  if (system === "jalali") {
    const title = `${PERSIAN_MONTHS[month - 1]} ${year}`;
    return persian ? toPersianDigits(title) : title;
  }
  const name = ENGLISH_MONTHS[month - 1];
  const titled = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
  return persian ? toPersianDigits(titled) : titled;
}

function dayNumber(day: number, persian: boolean) {
  return persian ? toPersianDigits(day) : String(day);
}

export function calendarGraphicHtml(text: string, persian: boolean) {
  const entries = parseCalendarEntries(text);
  if (entries.length === 0) return "";
  const groups = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const key = `${entry.system}:${entry.year}:${entry.month}`;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      const [system, yearText, monthText] = key.split(":");
      const year = Number(yearText);
      const month = Number(monthText);
      const calendar = system as CalendarSystem;
      const first = weekdayIndex({ system: calendar, year, month, day: 1 });
      const offset = calendar === "jalali" || persian ? (first + 1) % 7 : first;
      const days = monthLength(calendar, year, month);
      const byDay = new Map<number, string[]>();
      for (const entry of group) {
        const notes = byDay.get(entry.day) ?? [];
        notes.push(entry.label);
        byDay.set(entry.day, notes);
      }
      const weekdays =
        calendar === "jalali" || persian
          ? ["ش", "ی", "د", "س", "چ", "پ", "ج"]
          : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const cells = weekdays
        .map((name) => `<div class="dow">${name}</div>`)
        .join("");
      const blanks = Array.from({ length: offset }, () => `<div class="day pad"></div>`).join(
        "",
      );
      const dates = Array.from({ length: days }, (_, index) => {
        const day = index + 1;
        const notes = byDay.get(day) ?? [];
        const preview = notes[0] ? escapeHtml(notes[0].slice(0, 72)) : "";
        return `<div class="day${notes.length ? " has" : ""}"><span class="num">${dayNumber(day, persian || calendar === "jalali")}</span>${preview ? `<span class="note">${preview}</span>` : ""}</div>`;
      }).join("");
      const list = group
        .map(
          (entry) =>
            `<li><strong>${dayNumber(entry.day, persian || calendar === "jalali")}</strong> ${escapeHtml(entry.label)}</li>`,
        )
        .join("");
      return `<section class="cal" data-content-calendar="1"><h2 class="cal-title">${escapeHtml(monthTitle(calendar, year, month, persian || calendar === "jalali"))}</h2><div class="cal-grid">${cells}${blanks}${dates}</div><ul class="cal-list">${list}</ul></section>`;
    })
    .join("");
}

export const CALENDAR_GRAPHIC_STYLE = [
  `.cal{margin:0 0 28px}`,
  `.cal-title{margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:800}`,
  `.cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}`,
  `.dow{text-align:center;font-size:12px;font-weight:700;color:#667085;padding-bottom:4px}`,
  `.day{min-height:74px;border:1px solid #e4e7ec;border-radius:12px;background:#f8fafc;padding:6px}`,
  `.day.pad{background:transparent;border-color:transparent}`,
  `.day.has{background:#eef2ff;border-color:#c7d2fe}`,
  `.num{display:block;font-weight:800;font-size:14px;line-height:1.2}`,
  `.note{display:block;margin-top:4px;font-size:11px;line-height:1.35;color:#243152}`,
  `.cal-list{margin:14px 0 0;padding:0 18px;color:#243152}`,
  `.cal-list li{margin:0 0 6px}`,
].join("");

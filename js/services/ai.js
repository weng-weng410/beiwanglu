// 服務層：AI 解析作業說明（F3）與本週摘要（F9）
// W13：以規則比對模擬 AI（規格 5a），回傳格式與規格 B-8 的 responseSchema 相同
// W14：改用 Firebase AI Logic（Gemini + responseSchema + 多模型備援 + App Check），匯出的函式名稱與回傳格式不變
import { addDays, startOfDay, startOfWeek, fmtDue } from '../logic/dates.js';
import { nextDue, progress, isDueThisWeek, urgency } from '../logic/assignments.js';

const thinking = (ms) => new Promise((r) => setTimeout(r, ms));
const WD = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const DUE_SUFFIX = '(?:\\s*(?:前|以前|之前))?(?:\\s*(?:要交|交|繳交|截止))?';

// ---------- 日期與時間 ----------
function findDates(text, now) {
  const today = startOfDay(now);
  const found = [];
  const add = (m, date) => {
    if (date && !isNaN(date)) found.push({ index: m.index, length: m[0].length, date });
  };
  let m;

  const reYmd = new RegExp(`(\\d{4})\\s*[/\\-.年]\\s*(\\d{1,2})\\s*[/\\-.月]\\s*(\\d{1,2})\\s*[日號]?${DUE_SUFFIX}`, 'g');
  while ((m = reYmd.exec(text))) add(m, new Date(+m[1], +m[2] - 1, +m[3]));

  const reMd = new RegExp(`(?<![\\d/])(\\d{1,2})\\s*(?:/|月)\\s*(\\d{1,2})(?:\\s*[日號])?(?![\\d/])(?:\\s*[（(][一二三四五六日][)）])?${DUE_SUFFIX}`, 'g');
  while ((m = reMd.exec(text))) {
    const mo = +m[1], d = +m[2];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    let date = new Date(now.getFullYear(), mo - 1, d);
    if (date < addDays(today, -60)) date = new Date(now.getFullYear() + 1, mo - 1, d); // 跨年
    add(m, date);
  }

  const reRel = new RegExp(`(大後天|後天|明天|明日|今天|今日|今晚)${DUE_SUFFIX}`, 'g');
  const REL = { 大後天: 3, 後天: 2, 明天: 1, 明日: 1, 今天: 0, 今日: 0, 今晚: 0 };
  while ((m = reRel.exec(text))) add(m, addDays(today, REL[m[1]]));

  const reWeek = new RegExp(`(下下|下|這|本)?\\s*(?:週|周|星期|禮拜)\\s*([一二三四五六日天])${DUE_SUFFIX}`, 'g');
  while ((m = reWeek.exec(text))) {
    const wd = WD[m[2]];
    const monday = startOfWeek(now);
    const offset = (wd + 6) % 7; // 週一=0 … 週日=6
    let date;
    if (m[1] === '下') date = addDays(monday, 7 + offset);
    else if (m[1] === '下下') date = addDays(monday, 14 + offset);
    else if (m[1]) date = addDays(monday, offset);
    else date = addDays(today, (wd - today.getDay() + 7) % 7); // 「週五」= 最近的週五（含今天）
    add(m, date);
  }

  const reAfter = new RegExp(`(\\d{1,2})\\s*天後${DUE_SUFFIX}`, 'g');
  while ((m = reAfter.exec(text))) add(m, addDays(today, +m[1]));

  // 去除重疊，保留先出現且較長者
  found.sort((a, b) => a.index - b.index || b.length - a.length);
  const result = [];
  for (const f of found) {
    const last = result[result.length - 1];
    if (!last || f.index >= last.index + last.length) result.push(f);
  }
  return result;
}

function findTime(text) {
  let m = /(\d{1,2}):(\d{2})/.exec(text);
  if (m && +m[1] < 24 && +m[2] < 60) return { h: +m[1], m: +m[2], index: m.index, length: m[0].length };
  m = /(上午|早上|中午|下午|晚上|今晚)?\s*(\d{1,2})\s*[點点時](?:\s*(半|(\d{1,2})\s*分))?/.exec(text);
  if (m) {
    let h = +m[2];
    const min = m[3] === '半' ? 30 : m[4] ? +m[4] : 0;
    if (/下午|晚上|今晚/.test(m[1] || '') && h < 12) h += 12;
    if (m[1] === '中午' && h < 6) h += 12;
    if (h < 24 && min < 60) return { h, m: min, index: m.index, length: m[0].length };
  }
  return null;
}

function toIso(date, time) {
  const d = new Date(date);
  if (time) d.setHours(time.h, time.m, 0, 0);
  else d.setHours(23, 59, 0, 0); // 規格 D1：沒有時間預設 23:59
  return d.toISOString();
}

// ---------- 課程、方式、連結 ----------
function longestCommon(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  let best = '';
  for (let i = 0; i < a.length; i++)
    for (let j = i + best.length + 1; j <= a.length; j++) {
      const s = a.slice(i, j);
      if (b.includes(s)) best = s; else break;
    }
  return best;
}

function matchCourse(text, courseNames) {
  let best = null;
  for (const name of courseNames) {
    const common = longestCommon(name, text);
    const need = Math.min(name.length, 3);
    if (common.trim().length >= need && (!best || common.length > best.common.length)) best = { name, common };
  }
  return best;
}

const METHODS = [
  [/表單|google\s*form/i, 'Google 表單'],
  [/eeclass/i, 'eeclass 上傳'],
  [/e-?mail|信箱|寄給|寄到/i, 'Email'],
  [/紙本|書面|手寫|課堂繳交|上課交/, '紙本繳交'],
  [/上傳/, '線上上傳'],
];
const detectMethod = (t) => (METHODS.find(([re]) => re.test(t)) || [, ''])[1];
const URL_RE = /https?:\/\/[^\s，。、)）]+/gi;

// ---------- 文字清理 ----------
function stripNoise(s, dates, extraWords = []) {
  let out = s;
  // 由後往前移除日期片段（index 以 s 為準）
  [...dates].sort((a, b) => b.index - a.index).forEach((d) => {
    out = out.slice(0, d.index) + ' ' + out.slice(d.index + d.length);
  });
  out = out
    .replace(URL_RE, ' ')
    .replace(/(上午|早上|中午|下午|晚上)?\s*\d{1,2}:\d{2}/g, ' ')
    .replace(/(上午|早上|中午|下午|晚上)\s*\d{1,2}\s*[點点時](半)?/g, ' ')
    .replace(/(本週|本周|這週)?作業(說明)?[：:]|公告[：:]|提醒[：:]/g, ' ')
    .replace(/(?:前|以前|之前)?\s*(?:請|要)?\s*(?:上傳|繳交|交|寄)\s*(?:到|至)?\s*(?:eeclass|google\s*表單|表單|信箱|email)\S*/gi, ' ')
    .replace(/(?:上課|課堂)?\s*(?:要)?(?:繳交|交)?\s*(?:紙本|書面)(?:繳交)?/g, ' ')
    .replace(/(^|\s)(eeclass|表單|email)(?=\s|$)/gi, ' ')
    .replace(/(^|\s)(前|以前|之前)(?=\s|$)/g, ' ');
  for (const w of extraWords) if (w) out = out.split(w).join(' ');
  out = out.replace(/\s+/g, ' ').replace(/^[\s,，。:：、;；\-]+|[\s,，。:：、;；\-]+$/g, '').trim();
  return /^((本週|本周|這週)?作業(說明)?|公告|提醒)$/.test(out) ? '' : out;
}

/** 取第一個分隔符號前的片段（不切 23:59 這種時間中的冒號） */
function headPart(s) {
  const m = /^(.{2,}?)(?:[：，,。；;]|(?<!\d):|:(?!\d))/.exec(s);
  return m ? m[1] : s;
}

// ---------- 繳交項目切分 ----------
const ITEM_RE = /^(?:\d{1,2}\s*[.、)）]|0[1-9]\s|[（(]\d{1,2}[)）]|[•\-*・●○▪]|[①②③④⑤⑥⑦⑧⑨⑩])\s*(.+)$/;

function splitLines(text) {
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // 同一行出現 2 個以上「01 xxx 02 yyy」時拆開
    const marks = [...line.matchAll(/(?:^|[\s：:])(0[1-9])[\s.、]/g)];
    if (marks.length >= 2) {
      const first = marks[0].index + (/[\s：:]/.test(line[marks[0].index]) ? 1 : 0);
      if (first > 0) lines.push({ text: line.slice(0, first).trim(), item: false });
      const parts = line.slice(first).split(/(?=(?:^|\s)0[1-9][\s.、])/);
      parts.map((p) => p.trim()).filter(Boolean).forEach((p) => lines.push({ text: p.replace(/^0[1-9][\s.、]\s*/, ''), item: true }));
      continue;
    }
    const m = ITEM_RE.exec(line);
    lines.push(m ? { text: m[1].trim(), item: true } : { text: line, item: false });
  }
  return lines;
}

/**
 * F3：解析作業說明
 * @returns {Promise<{courseName:string,title:string,items:{name,method,link,dueAt}[],needsReview:string[]}>}
 */
export async function parseAssignment(text, courseNames, now = new Date()) {
  await thinking(800);
  const src = (text || '').trim();
  if (src.length < 4) throw new Error('文字太短，AI 看不出作業內容，請多寫一點或改用手動填寫');

  const needsReview = [];
  const lines = splitLines(src);
  const header = lines.filter((l) => !l.item);
  const itemLines = lines.filter((l) => l.item);

  // 課程
  const course = matchCourse(src, courseNames);
  if (!course) needsReview.push('course');

  // 全文共用的期限、方式、連結
  let globalDue = '';
  for (const l of [...header, ...itemLines]) {
    const ds = findDates(l.text, now);
    if (ds.length) { globalDue = toIso(ds[0].date, findTime(l.text)); break; }
  }
  const globalMethod = detectMethod(src);
  const urls = src.match(URL_RE) || [];
  const globalLink = urls.length === 1 ? urls[0] : '';

  // 作業名稱
  const removeWords = course ? [course.name, course.common] : [];
  let title = '';
  if (header.length) {
    const first = header[0].text;
    title = stripNoise(headPart(first), findDates(headPart(first), now), removeWords);
    if (!title) title = stripNoise(first, findDates(first, now), removeWords);
    if (title.length > 40) title = title.slice(0, 40);
  }
  if (!title) needsReview.push('title');

  // 繳交項目
  let items;
  if (itemLines.length) {
    items = itemLines.map((l) => {
      const ds = findDates(l.text, now);
      const own = ds.length ? toIso(ds[0].date, findTime(l.text)) : '';
      const link = (l.text.match(URL_RE) || [])[0] || globalLink;
      const name = stripNoise(headPart(l.text.replace(URL_RE, ' ')), findDates(headPart(l.text.replace(URL_RE, ' ')), now)) || l.text;
      return { name: name.slice(0, 40), method: detectMethod(l.text) || globalMethod, link, dueAt: own || globalDue };
    });
  } else {
    items = [{ name: title || '繳交作業', method: globalMethod, link: globalLink, dueAt: globalDue }];
  }
  items.forEach((it, i) => { if (!it.dueAt) needsReview.push(`items.${i}.dueAt`); });

  return { courseName: course ? course.name : '', title, items, needsReview };
}

/**
 * F9：本週摘要（只讀資料、不修改，規格 D5）
 * @param {{todo:object[], overdue:object[]}} groups 已分組排序的未完成作業
 */
export async function weeklySummary({ todo, overdue }, courses, now = new Date()) {
  await thinking(900);
  const cname = (id) => courses.find((c) => c.id === id)?.name || '未分類';
  const week = todo.filter((a) => isDueThisWeek(a, now));
  const out = [];

  if (!week.length && !overdue.length) {
    out.push('這週沒有要交的作業，可以喘口氣 🎉');
    const next = todo[0];
    out.push(next ? `下一份是「${cname(next.courseId)}｜${next.title}」，期限 ${fmtDue(nextDue(next), now)}。` : '目前也沒有其他待辦作業。');
    return out.join('\n');
  }

  if (week.length) {
    out.push(`本週還要交 ${week.length} 份作業：`);
    week.forEach((a) => out.push(`・${cname(a.courseId)}｜${a.title}（${fmtDue(nextDue(a), now)}，剩 ${progress(a).left} 項）`));
  } else {
    out.push('本週沒有其他快到期的作業。');
  }
  if (overdue.length) {
    out.push('');
    out.push(`另外有 ${overdue.length} 份已經逾期，記得盡快補交或詢問老師：`);
    overdue.forEach((a) => out.push(`・${cname(a.courseId)}｜${a.title}（${urgency(a, now).label}）`));
  }

  const pick = overdue[0] || week[0];
  const left = progress(pick).left;
  const reason = overdue[0] ? '它已經逾期，越早補交越好' : left === 1 ? '期限最近，而且只剩 1 項就完成' : '期限最近';
  out.push('');
  out.push(`建議先做：「${cname(pick.courseId)}｜${pick.title}」，因為${reason}。`);
  return out.join('\n');
}

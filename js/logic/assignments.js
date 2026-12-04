// 邏輯層：作業的衍生欄位、狀態、排序與驗證（純函式）
import { dayDiff, isSameDay, startOfWeek, addDays } from './dates.js';

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 規格 1a：作業期限 = 所有繳交項目中最晚的期限 */
export function latestDue(items) {
  let max = '';
  for (const it of items) if (it.dueAt && (!max || new Date(it.dueAt) > new Date(max))) max = it.dueAt;
  return max;
}

/** 規格 1a：排序與顏色依「最早未完成項目」的期限 */
export function nextDue(a) {
  let min = '';
  for (const it of a.items) {
    if (it.done || !it.dueAt) continue;
    if (!min || new Date(it.dueAt) < new Date(min)) min = it.dueAt;
  }
  return min;
}

export function progress(a) {
  const total = a.items.length;
  const done = a.items.filter((i) => i.done).length;
  return { done, total, left: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * 提醒狀態（規格 B-3.1）
 * overdue：最早未完成期限已過；today：今天到期；soon：1–3 天；later：4 天以上；done：已完成
 */
export function urgency(a, now = new Date()) {
  if (a.status === 'done') return { level: 'done', label: '已完成', days: 0 };
  const iso = nextDue(a);
  if (!iso) return { level: 'later', label: '未設定期限', days: Infinity };
  const due = new Date(iso);
  if (due < now) {
    const days = dayDiff(due, now);
    return { level: 'overdue', label: days >= 1 ? `逾期 ${days} 天` : '已逾期', days: -days };
  }
  if (isSameDay(due, now)) return { level: 'today', label: '今天到期', days: 0 };
  const n = dayDiff(now, due);
  return { level: n <= 3 ? 'soon' : 'later', label: `剩 ${n} 天`, days: n };
}

/** 依 items 重新計算 dueAt、status、completedAt（存檔前一律經過這裡） */
export function normalize(a, now = new Date()) {
  const items = a.items.map((i) => ({ ...i }));
  const allDone = items.length > 0 && items.every((i) => i.done);
  return {
    ...a,
    items,
    dueAt: latestDue(items),
    status: allDone ? 'done' : 'todo',
    completedAt: allDone ? (a.status === 'done' && a.completedAt ? a.completedAt : now.toISOString()) : null,
  };
}

export function toggleItem(a, itemId, now = new Date()) {
  return normalize({ ...a, items: a.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) }, now);
}

const byNextDue = (x, y) => new Date(nextDue(x) || 8.64e15) - new Date(nextDue(y) || 8.64e15);

/** 分成 待辦（未逾期）／逾期／已完成 三組並各自排序 */
export function partition(assignments, now = new Date()) {
  const todo = [], overdue = [], done = [];
  for (const a of assignments) {
    if (a.status === 'done') done.push(a);
    else if (urgency(a, now).level === 'overdue') overdue.push(a);
    else todo.push(a);
  }
  todo.sort(byNextDue);
  overdue.sort(byNextDue);
  done.sort((x, y) => new Date(y.completedAt || 0) - new Date(x.completedAt || 0));
  return { todo, overdue, done };
}

export function countByLevel(list, now = new Date()) {
  const c = { today: 0, soon: 0, later: 0 };
  for (const a of list) {
    const l = urgency(a, now).level;
    if (l in c) c[l]++;
  }
  return c;
}

/** 最早未完成期限落在本週（週一～週日）內 */
export function isDueThisWeek(a, now = new Date()) {
  const iso = nextDue(a);
  if (!iso) return false;
  const d = new Date(iso);
  const start = startOfWeek(now);
  return d >= start && d < addDays(start, 7);
}

/** 確認卡片驗證（AC-09），回傳 { 欄位: 錯誤訊息 } */
export function validateDraft(draft, courses) {
  const errors = {};
  if (!draft.courseId || !courses.some((c) => c.id === draft.courseId)) errors.course = '請選擇課程';
  if (!draft.title.trim()) errors.title = '請輸入作業名稱';
  if (!draft.items.length) errors.items = '至少要有 1 個繳交項目';
  draft.items.forEach((it, i) => {
    if (!it.name.trim()) errors[`items.${i}.name`] = '請輸入項目名稱';
    if (!it.dueAt) errors[`items.${i}.dueAt`] = '請設定期限';
  });
  return errors;
}

/** 課程名稱驗證（AC-02） */
export function validateCourseName(name, courses, exceptId = null) {
  const n = name.trim();
  if (!n) return '請輸入課程名稱';
  if (n.length > 30) return '課程名稱最多 30 字';
  if (courses.some((c) => c.id !== exceptId && c.name.trim() === n)) return '已經有同名的課程';
  return '';
}

export const PALETTE = [
  '#F2994A', '#2F8F83', '#5B8DEF', '#E5739D', '#8E6BD8', '#3FA34D',
  '#D9A21B', '#4AB3C9', '#B5651D', '#6C7AE0', '#7A8B99', '#C25BB4',
];

/** D7：自動帶入尚未使用的顏色 */
export function nextColor(courses) {
  const used = new Set(courses.map((c) => c.color));
  return PALETTE.find((c) => !used.has(c)) || PALETTE[courses.length % PALETTE.length];
}

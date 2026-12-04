// 介面層：各畫面的 HTML 產生函式（只負責「長什麼樣子」，不處理事件與資料存取）
import { esc, safeUrl } from './dom.js';
import { fmtDue, fmtDateLong, fmtDateTime, isSameDay, addDays, startOfMonth, dateKey, WEEKDAYS } from '../logic/dates.js';
import { urgency, progress, nextDue, PALETTE } from '../logic/assignments.js';

const UNKNOWN = { name: '未分類', color: '#B8AC9E' };

export function paletteHtml(selected, attr = 'data-color') {
  return `<div class="palette" role="radiogroup" aria-label="課程顏色">${PALETTE.map(
    (c) => `<button type="button" ${attr}="${c}" class="${c === selected ? 'on' : ''}" style="background:${c}" role="radio" aria-checked="${c === selected}" aria-label="顏色 ${c}"></button>`
  ).join('')}</div>`;
}

// ---------- 側邊選單 ----------
export function sideHtml({ view, filterCourse, courses, groups, user, mock }) {
  const open = [...groups.todo, ...groups.overdue];
  const nav = [
    ['todo', '☰', '待辦', groups.todo.length, ''],
    ['overdue', '⚠', '逾期', groups.overdue.length, groups.overdue.length ? 'red' : ''],
    ['calendar', '▦', '月曆', '', ''],
    ['done', '✓', '已完成', groups.done.length, ''],
    ['courses', '◎', '課程管理', '', ''],
  ];
  const initial = esc((user.displayName || '?').slice(0, 1));
  return `
    <div class="brand"><span class="brand-mark">✓</span>被忘錄</div>
    <button class="btn btn-primary side-add" data-action="open-add">＋ 記作業</button>
    <nav class="nav" aria-label="主選單">
      ${nav.map(([v, ico, label, n, cls]) => `
        <button data-action="nav" data-view="${v}" class="${view === v ? 'on' : ''}" ${view === v ? 'aria-current="page"' : ''}>
          <span class="ico">${ico}</span>${label}${n !== '' ? `<span class="count ${cls}">${n}</span>` : ''}
        </button>`).join('')}
    </nav>
    <div class="side-sec"><span>我的課程（${courses.length}）</span></div>
    <div class="course-list">
      ${courses.length ? courses.map((c) => {
        const n = open.filter((a) => a.courseId === c.id).length;
        return `<button data-action="filter-course" data-id="${c.id}" class="${filterCourse === c.id && view === 'todo' ? 'on' : ''}" title="${esc(c.name)}">
          <i class="dot" style="background:${c.color}"></i><span class="name">${esc(c.name)}</span><span class="n">${n}</span></button>`;
      }).join('') : '<div class="side-empty">還沒有課程，到「課程管理」新增吧</div>'}
    </div>
    <div class="side-foot">
      ${mock ? `<div class="mock-box"><b>模擬模式</b>：資料只存在這個瀏覽器（測試用）
        <div class="row"><button data-action="mock-seed">載入示範資料</button><button data-action="mock-clear">清空資料</button></div></div>` : ''}
      <div class="user">
        <div class="avatar">${user.photoURL ? `<img src="${esc(safeUrl(user.photoURL))}" alt="">` : initial}</div>
        <div class="who"><b>${esc(user.displayName || '使用者')}</b><small>已登入 Google</small></div>
        <button class="btn btn-ghost btn-sm" data-action="logout">登出</button>
      </div>
    </div>`;
}

// ---------- 作業卡片 ----------
export function taskCardHtml(a, course, now, selectedId, mode = 'todo') {
  const c = course || UNKNOWN;
  const u = urgency(a, now);
  const p = progress(a);
  const right = mode === 'done'
    ? `<span class="pill done">已完成</span><span class="when">完成於 ${esc(fmtDue(a.completedAt, now))}</span>`
    : `<span class="pill ${u.level}">${esc(u.label)}</span><span class="when">${esc(fmtDue(nextDue(a), now))}</span>`;
  return `
    <button class="task ${a.id === selectedId ? 'selected' : ''}" data-action="select" data-id="${a.id}" aria-label="${esc(c.name)} ${esc(a.title)}">
      <span class="bar" style="background:${c.color}"></span>
      <span class="body">
        <span class="course" style="color:${c.color}">${esc(c.name)}</span>
        <span class="title" style="display:block">${esc(a.title)}</span>
        <span class="foot"><span class="progress"><span style="width:${p.pct}%"></span></span>${p.done} / ${p.total} 項</span>
      </span>
      <span class="due">${right}</span>
    </button>`;
}

function listHtml(list, ctx, mode) {
  return `<div class="task-list">${list.map((a) => taskCardHtml(a, ctx.courseOf(a.courseId), ctx.now, ctx.selectedId, mode)).join('')}</div>`;
}

function emptyHtml(em, title, text, action = '') {
  return `<div class="empty"><div class="em">${em}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;
}

function greeting(now) {
  const h = now.getHours();
  return h < 11 ? '早安' : h < 18 ? '午安' : '晚安';
}

// ---------- P3 待辦 ----------
export function todoHtml(ctx) {
  const { now, groups, counts, filterCourse, courses, user } = ctx;
  const openCount = groups.todo.length + groups.overdue.length;
  const list = filterCourse ? groups.todo.filter((a) => a.courseId === filterCourse) : groups.todo;
  const withTodo = courses.filter((c) => groups.todo.some((a) => a.courseId === c.id) || c.id === filterCourse);

  let body;
  if (!courses.length) {
    body = emptyHtml('🗂️', '先建立你的課程', '有了課程清單，AI 才能把作業對應到正確的課。', '<button class="btn btn-primary" data-action="nav" data-view="courses">前往課程管理</button>');
  } else if (!groups.todo.length) {
    body = emptyHtml('🎉', '目前沒有被忘記的作業', groups.overdue.length ? '不過逾期區還有作業喔！' : '有新作業時，按「＋ 記作業」記下來吧。', '<button class="btn btn-primary" data-action="open-add">＋ 記下第一份作業</button>');
  } else if (!list.length) {
    body = emptyHtml('🌿', '這門課目前沒有待辦作業', '可以換一門課看看。', '<button class="btn btn-ghost" data-action="filter-course" data-id="">顯示全部</button>');
  } else {
    body = listHtml(list, ctx, 'todo');
  }

  return `
    <div class="page-head">
      <div><h1>${greeting(now)}，${esc(user.displayName || '')} ☀️</h1>
      <p>${fmtDateLong(now)}｜還有 ${openCount} 份作業待完成</p></div>
    </div>
    <div class="stats">
      <button class="stat red clickable" data-action="nav" data-view="overdue"><b>${groups.overdue.length}</b>逾期</button>
      <div class="stat red"><b>${counts.today}</b>今天到期</div>
      <div class="stat yellow"><b>${counts.soon}</b>3 天內到期</div>
      <div class="stat calm"><b>${counts.later}</b>之後到期</div>
    </div>
    ${groups.overdue.length ? `<button class="banner red" data-action="nav" data-view="overdue">⚠️ 有 ${groups.overdue.length} 份作業已逾期，別讓它們被忘記<span class="go">查看逾期區 ›</span></button>` : ''}
    <button class="summary-btn" data-action="open-summary"><span class="si">✦</span><span><b>AI 本週摘要</b>　一鍵整理本週要交哪些作業、建議先做哪一份</span><span class="go">產生 ›</span></button>
    ${withTodo.length > 1 || filterCourse ? `<div class="chips" role="toolbar" aria-label="課程篩選">
      <button class="chip ${!filterCourse ? 'on' : ''}" data-action="filter-course" data-id="">全部 ${groups.todo.length}</button>
      ${withTodo.map((c) => `<button class="chip ${filterCourse === c.id ? 'on' : ''}" data-action="filter-course" data-id="${c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}
    </div>` : ''}
    ${body}`;
}

// ---------- P4 逾期 ----------
export function overdueHtml(ctx) {
  const { groups } = ctx;
  return `
    <div class="page-head"><div><h1>⚠️ 逾期作業</h1><p>期限已過但還沒交完的作業。補交後打勾，就會移到「已完成」。</p></div></div>
    ${groups.overdue.length ? listHtml(groups.overdue, ctx, 'overdue') : emptyHtml('😌', '沒有逾期作業', '太棒了，繼續保持！')}`;
}

// ---------- P6 已完成 ----------
export function doneHtml(ctx) {
  const { groups } = ctx;
  return `
    <div class="page-head"><div><h1>✓ 已完成</h1><p>本學期已完成 <b>${groups.done.length}</b> 份作業，給自己拍拍手 👏</p></div></div>
    ${groups.done.length ? listHtml(groups.done, ctx, 'done') : emptyHtml('📭', '還沒有完成的作業', '在作業詳情把繳交項目全部打勾，就會出現在這裡。')}`;
}

// ---------- P5 月曆 ----------
export function calendarHtml(ctx) {
  const { now, calMonth, calSelected, groups } = ctx;
  const open = [...groups.overdue, ...groups.todo];
  const byDay = new Map();
  for (const a of open) {
    const k = dateKey(new Date(nextDue(a)));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(a);
  }
  const first = startOfMonth(calMonth);
  const gridStart = addDays(first, -first.getDay()); // 週日開頭
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(gridStart, i);
    const list = byDay.get(dateKey(d)) || [];
    const dots = list.slice(0, 3).map((a) => `<i class="dot" style="background:${ctx.courseOf(a.courseId)?.color || UNKNOWN.color}"></i>`).join('');
    cells.push(`
      <button class="cal-day ${d.getMonth() !== first.getMonth() ? 'other' : ''} ${isSameDay(d, now) ? 'today' : ''} ${isSameDay(d, calSelected) ? 'sel' : ''}"
        data-action="cal-pick" data-date="${dateKey(d)}" aria-label="${d.getMonth() + 1} 月 ${d.getDate()} 日，${list.length} 份作業到期">
        <span class="num">${d.getDate()}</span>
        <span class="dots">${dots}${list.length > 3 ? `+${list.length - 3}` : ''}</span>
      </button>`);
  }
  const dayList = byDay.get(dateKey(calSelected)) || [];
  return `
    <div class="page-head"><div><h1>▦ 月曆</h1><p>圓點代表當天有作業到期（依最早未完成項目的期限）。</p></div></div>
    <div class="cal">
      <div class="cal-head">
        <h2>${first.getFullYear()} 年 ${first.getMonth() + 1} 月</h2>
        <button class="icon-btn" data-action="cal-move" data-step="-1" aria-label="上個月">‹</button>
        <button class="btn btn-ghost btn-sm" data-action="cal-today">今天</button>
        <button class="icon-btn" data-action="cal-move" data-step="1" aria-label="下個月">›</button>
      </div>
      <div class="cal-grid" style="margin-top:10px">
        ${WEEKDAYS.map((w) => `<div class="cal-wd">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
    </div>
    <h3 class="sub-head">${fmtDateLong(calSelected)} 到期（${dayList.length}）</h3>
    ${dayList.length ? listHtml(dayList, ctx, 'todo') : '<p class="muted">這天沒有作業到期。</p>'}`;
}

// ---------- P7 課程管理 ----------
export function coursesHtml(ctx) {
  const { courses, assignments, newCourseColor } = ctx;
  return `
    <div class="page-head"><div><h1>◎ 課程管理</h1><p>每門課一個顏色，AI 解析時會自動對應到這裡的課程。</p></div></div>
    <form class="card add-course" id="add-course-form" novalidate>
      <div class="label">新增課程</div>
      <div class="row">
        <input class="input" id="new-course-name" maxlength="30" placeholder="課程名稱，例如：微積分" autocomplete="off">
        <button class="btn btn-primary" type="submit">新增</button>
      </div>
      ${paletteHtml(newCourseColor, 'data-new-color')}
      <div class="err" id="new-course-err" role="alert"></div>
    </form>
    <div class="card">
      ${courses.length ? `<div class="course-rows">${courses.map((c) => {
        const n = assignments.filter((a) => a.courseId === c.id).length;
        return `<div class="course-row">
          <i class="dot" style="background:${c.color}"></i>
          <span class="name">${esc(c.name)}</span>
          <span class="n">${n} 份作業</span>
          <button class="btn btn-ghost btn-sm" data-action="edit-course" data-id="${c.id}">編輯</button>
          <button class="btn btn-danger-ghost btn-sm" data-action="delete-course" data-id="${c.id}">刪除</button>
        </div>`;
      }).join('')}</div>` : emptyHtml('🗂️', '還沒有課程', '在上方輸入課程名稱，建立你的第一門課。')}
    </div>`;
}

// ---------- P9 作業詳情 ----------
export function detailHtml(a, course, now, sourceOpen) {
  if (!a) {
    return `<div class="detail-empty"><div><div class="em">📝</div><p>點選左邊的作業<br>查看詳情與繳交項目</p></div></div>`;
  }
  const c = course || UNKNOWN;
  const u = urgency(a, now);
  const p = progress(a);
  const msg = a.status === 'done' ? '全部交完了，太棒了！🎉' : p.left === 1 ? `已完成 ${p.done} / ${p.total} 項，再一項就交完了！` : `已完成 ${p.done} / ${p.total} 項`;
  return `
    <button class="icon-btn detail-close" data-action="close-detail" aria-label="關閉詳情">✕</button>
    <div class="d-head" style="background:${c.color}">
      <div class="course">● ${esc(c.name)}</div>
      <h2>${esc(a.title)}</h2>
      <div class="meta"><span>⏰ ${esc(fmtDue(a.dueAt, now))}</span><span>${esc(u.label)}</span>${a.createdBy === 'ai' ? '<span>✦ AI 整理</span>' : ''}</div>
      <div class="prog-big"><span style="width:${p.pct}%"></span></div>
      <div class="msg">${msg}</div>
    </div>
    <div class="sec-title">繳交項目<span class="muted" style="font-size:12px;font-weight:600">點選即可打勾</span></div>
    <div class="checks">
      ${a.items.map((it) => {
        const url = safeUrl(it.link);
        return `<div class="check-row">
          <button class="check ${it.done ? 'done' : ''}" data-action="toggle-item" data-item="${it.id}" role="checkbox" aria-checked="${it.done}">
            <span class="box">${it.done ? '✓' : ''}</span>
            <span class="txt"><b>${esc(it.name)}</b><small>${esc(it.method || '未指定方式')}・${esc(fmtDue(it.dueAt, now))}</small></span>
          </button>
          ${url ? `<a class="open-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">開啟連結 ↗</a>` : ''}
        </div>`;
      }).join('')}
    </div>
    ${a.sourceText ? `
      <div class="sec-title">原始說明<button class="link-btn" data-action="toggle-source" aria-expanded="${sourceOpen}">${sourceOpen ? '收合 ▴' : '展開 ▾'}</button></div>
      ${sourceOpen ? `<div class="source">${esc(a.sourceText)}</div>` : ''}` : ''}
    <div class="d-actions">
      <button class="btn btn-ghost" data-action="edit-assignment">✎ 編輯</button>
      <button class="btn btn-danger-ghost" data-action="delete-assignment">🗑 刪除</button>
    </div>
    <div class="d-foot">建立於 ${esc(fmtDateTime(a.createdAt))}${a.completedAt ? `｜完成於 ${esc(fmtDateTime(a.completedAt))}` : ''}</div>`;
}

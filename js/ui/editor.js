// 介面層：P8 記作業視窗（輸入 → AI 解析 → 確認卡片）與編輯作業（F3、F4、F5、F8）
import { openModal, esc, toast, setBusy, $ } from './dom.js';
import { toLocalInput, fromLocalInput, fmtDateTime } from '../logic/dates.js';
import { newId, latestDue, normalize, validateDraft, validateCourseName, nextColor } from '../logic/assignments.js';

const METHOD_OPTIONS = ['Google 表單', 'eeclass 上傳', 'Email', '紙本繳交', '線上上傳', 'GitHub'];
const blankItem = (dueAt = '') => ({ id: newId(), name: '', method: '', link: '', dueAt, done: false });

/**
 * @param {object} ctx { repo, ai, getCourses, onSaved(id) }
 */
export function openAddFlow(ctx) {
  const m = openModal({ title: '＋ 記作業' });
  renderInput(m, ctx, '');
}

/** 編輯既有作業：直接開啟確認卡片並帶入資料 */
export function openEditAssignment(ctx, assignment) {
  const m = openModal({ title: '✎ 編輯作業' });
  const draft = {
    mode: 'edit',
    original: assignment,
    courseId: assignment.courseId,
    title: assignment.title,
    items: assignment.items.map((i) => ({ ...i })),
    sourceText: assignment.sourceText || '',
    createdBy: assignment.createdBy,
    needsReview: [],
    errors: {},
    addingCourse: false,
  };
  renderCard(m, ctx, draft);
}

// ---------- 步驟 1：輸入 ----------
function renderInput(m, ctx, text, errorMsg = '') {
  m.setTitle('＋ 記作業');
  m.setBody(`
    <div class="field">
      <label for="src-text">貼上 eeclass 公告，或輸入老師上課說的一句話</label>
      <textarea id="src-text" class="textarea" autofocus placeholder="例如：微積分 習題 5 下週三上課交紙本&#10;或貼上整段 eeclass 作業公告">${esc(text)}</textarea>
    </div>
    <div class="err" id="src-err" role="alert"></div>
    ${errorMsg ? `<div class="ai-error">😵 ${esc(errorMsg)}<button class="btn btn-sm btn-ghost" data-act="manual">改用手動填寫</button></div>` : ''}
    <div class="privacy">🔒 按下「AI 幫我整理」後，貼上的文字會傳送至 Google Gemini 處理（目前為模擬版本，文字不會離開你的瀏覽器）。AI 的結果會先讓你確認，確認後才會儲存。</div>`);
  m.setFoot(`
    <button class="link-btn" data-act="manual" style="margin-right:auto">不用 AI，手動填寫</button>
    <button class="btn btn-ghost" data-close>取消</button>
    <button class="btn btn-teal" data-act="ai">✦ AI 幫我整理</button>`);

  const textarea = $('#src-text', m.el);
  textarea.focus();

  m.el.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'manual') {
      renderCard(m, ctx, {
        mode: 'add', courseId: '', title: '', items: [blankItem()], sourceText: textarea.value.trim(),
        createdBy: 'manual', needsReview: [], errors: {}, addingCourse: false,
      });
    } else if (act === 'ai') {
      const value = textarea.value.trim();
      if (!value) {
        $('#src-err', m.el).textContent = '請先貼上作業說明或輸入一句話';
        textarea.focus();
        return;
      }
      const btn = e.target.closest('[data-act]');
      setBusy(btn, true, ' AI 整理中…');
      try {
        const courses = ctx.getCourses();
        const result = await ctx.ai.parseAssignment(value, courses.map((c) => c.name), new Date());
        const course = courses.find((c) => c.name === result.courseName);
        renderCard(m, ctx, {
          mode: 'add',
          courseId: course ? course.id : '',
          title: result.title,
          items: result.items.map((it) => ({ ...blankItem(it.dueAt), name: it.name, method: it.method, link: it.link })),
          sourceText: value,
          createdBy: 'ai',
          needsReview: [...result.needsReview],
          errors: {},
          addingCourse: false,
        });
      } catch (err) {
        renderInput(m, ctx, value, err.message || 'AI 暫時無法回應，請稍後再試');
      }
    }
  };
}

// ---------- 步驟 2：確認卡片 ----------
function renderCard(m, ctx, draft) {
  const courses = ctx.getCourses();
  const has = (k) => draft.needsReview.includes(k);
  const err = (k) => draft.errors[k] || '';
  const cls = (k) => `field ${has(k) ? 'review' : ''} ${err(k) ? 'invalid' : ''}`;
  const warn = (k) => (has(k) ? '<span class="warn-tag">⚠️ 請確認</span>' : '');
  const due = latestDue(draft.items);

  m.setTitle(draft.mode === 'edit' ? '✎ 編輯作業' : draft.createdBy === 'ai' ? '✦ 確認 AI 整理的結果' : '✎ 手動填寫作業');
  m.setBody(`
    ${draft.needsReview.length ? `<div class="review-hint">⚠️ AI 有 ${draft.needsReview.length} 個欄位不太確定，請檢查黃色標示的欄位</div>` : ''}
    <div class="${cls('course')}">
      <label for="f-course">課程 ${warn('course')}</label>
      ${draft.addingCourse ? `
        <div class="new-course">
          <i class="dot" style="background:${nextColor(courses)}"></i>
          <input class="input" id="nc-name" maxlength="30" placeholder="新課程名稱" autocomplete="off">
          <button class="btn btn-primary btn-sm" data-act="nc-add" type="button">加入</button>
          <button class="btn btn-ghost btn-sm" data-act="nc-cancel" type="button">取消</button>
        </div>
        <div class="err" id="nc-err"></div>` : `
        <select id="f-course" class="select" data-f="course">
          <option value="">— 請選擇課程 —</option>
          ${courses.map((c) => `<option value="${c.id}" ${c.id === draft.courseId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          <option value="__new__">＋ 新增課程…</option>
        </select>`}
      <div class="err">${esc(err('course'))}</div>
    </div>
    <div class="${cls('title')}">
      <label for="f-title">作業名稱 ${warn('title')}</label>
      <input id="f-title" class="input" data-f="title" maxlength="60" value="${esc(draft.title)}" placeholder="例如：習題 5（3.1–3.4）">
      <div class="err">${esc(err('title'))}</div>
    </div>
    <div class="due-auto">作業期限（自動取最晚的繳交項目）：<b id="due-auto">${due ? esc(fmtDateTime(due)) : '尚未設定'}</b></div>
    <div>
      <div class="label" style="margin-bottom:8px">繳交項目（${draft.items.length}）</div>
      <div class="items-edit">
        ${draft.items.map((it, i) => `
          <div class="item-card">
            <div class="top">項目 ${i + 1}${it.done ? '　<span class="pill done">已打勾</span>' : ''}
              <button class="icon-btn" type="button" data-act="del-item" data-i="${i}" ${draft.items.length <= 1 ? 'disabled' : ''} aria-label="刪除項目 ${i + 1}">🗑</button>
            </div>
            <div class="grid-2">
              <div class="${cls(`items.${i}.name`)}">
                <label for="it-name-${i}">名稱 ${warn(`items.${i}.name`)}</label>
                <input id="it-name-${i}" class="input" data-i="${i}" data-k="name" maxlength="60" value="${esc(it.name)}" placeholder="例如：書面報告">
                <div class="err">${esc(err(`items.${i}.name`))}</div>
              </div>
              <div class="${cls(`items.${i}.dueAt`)}">
                <label for="it-due-${i}">期限 ${warn(`items.${i}.dueAt`)}</label>
                <input id="it-due-${i}" class="input" type="datetime-local" data-i="${i}" data-k="dueAt" value="${toLocalInput(it.dueAt)}">
                <div class="err">${esc(err(`items.${i}.dueAt`))}</div>
              </div>
              <div class="field">
                <label for="it-method-${i}">繳交方式</label>
                <input id="it-method-${i}" class="input" list="method-options" data-i="${i}" data-k="method" maxlength="30" value="${esc(it.method)}" placeholder="例如：eeclass 上傳">
              </div>
              <div class="field">
                <label for="it-link-${i}">繳交連結（選填）</label>
                <input id="it-link-${i}" class="input" type="url" data-i="${i}" data-k="link" value="${esc(it.link)}" placeholder="https://…">
              </div>
            </div>
          </div>`).join('')}
      </div>
      <div class="err" style="margin-top:6px">${esc(err('items'))}</div>
      <button class="btn btn-ghost btn-sm" type="button" data-act="add-item" style="margin-top:10px">＋ 新增繳交項目</button>
      <datalist id="method-options">${METHOD_OPTIONS.map((o) => `<option value="${o}">`).join('')}</datalist>
    </div>
    ${draft.sourceText ? `<details><summary class="muted" style="cursor:pointer;font-size:13px">查看原始說明</summary><div class="source" style="margin-top:8px">${esc(draft.sourceText)}</div></details>` : ''}`);
  m.setFoot(`
    ${draft.mode === 'add' ? '<button class="btn btn-ghost" data-act="back" style="margin-right:auto">‹ 返回</button>' : ''}
    <button class="btn btn-ghost" data-close>放棄</button>
    <button class="btn btn-primary" data-act="save">${draft.mode === 'edit' ? '儲存修改' : '確認儲存'}</button>`);

  if (draft.addingCourse) $('#nc-name', m.el)?.focus();

  const unflag = (k) => { draft.needsReview = draft.needsReview.filter((x) => x !== k); delete draft.errors[k]; };

  m.el.oninput = (e) => {
    const t = e.target;
    if (t.dataset.f === 'title') { draft.title = t.value; unflag('title'); clearMark(t); }
    if (t.dataset.k) {
      const i = +t.dataset.i, k = t.dataset.k;
      draft.items[i][k] = k === 'dueAt' ? fromLocalInput(t.value) : t.value;
      unflag(`items.${i}.${k}`);
      clearMark(t);
      if (k === 'dueAt') {
        const d = latestDue(draft.items);
        $('#due-auto', m.el).textContent = d ? fmtDateTime(d) : '尚未設定';
      }
    }
  };
  m.el.onchange = (e) => {
    const t = e.target;
    if (t.dataset.f === 'course') {
      if (t.value === '__new__') { draft.addingCourse = true; renderCard(m, ctx, draft); return; }
      draft.courseId = t.value;
      unflag('course');
      clearMark(t);
    }
  };
  m.el.onkeydown = (e) => {
    if (e.target.id === 'nc-name' && e.key === 'Enter') { e.preventDefault(); $('[data-act="nc-add"]', m.el).click(); }
  };

  m.el.onclick = async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'add-item') {
      draft.items.push(blankItem(draft.items[draft.items.length - 1]?.dueAt || ''));
      delete draft.errors.items;
      renderCard(m, ctx, draft);
      $(`#it-name-${draft.items.length - 1}`, m.el)?.focus();
    } else if (act === 'del-item') {
      const i = +el.dataset.i;
      draft.items.splice(i, 1);
      draft.needsReview = shiftKeys(draft.needsReview, i);
      draft.errors = {};
      renderCard(m, ctx, draft);
    } else if (act === 'nc-cancel') {
      draft.addingCourse = false;
      renderCard(m, ctx, draft);
    } else if (act === 'nc-add') {
      const input = $('#nc-name', m.el);
      const msg = validateCourseName(input.value, ctx.getCourses());
      if (msg) { $('#nc-err', m.el).textContent = msg; input.focus(); return; }
      setBusy(el, true);
      try {
        const c = await ctx.repo.addCourse({ name: input.value, color: nextColor(ctx.getCourses()) });
        draft.courseId = c.id;
        draft.addingCourse = false;
        unflag('course');
        toast(`已新增課程「${c.name}」`);
        renderCard(m, ctx, draft);
      } catch (err) {
        setBusy(el, false);
        $('#nc-err', m.el).textContent = err.message;
      }
    } else if (act === 'back') {
      renderInput(m, ctx, draft.sourceText);
    } else if (act === 'save') {
      await save(m, ctx, draft, el);
    }
  };
}

function clearMark(input) {
  const f = input.closest('.field');
  if (!f) return;
  f.classList.remove('review', 'invalid');
  f.querySelector('.warn-tag')?.remove();
  const e = f.querySelector('.err');
  if (e) e.textContent = '';
}

/** 刪除第 i 個項目後，調整 needsReview 中 items.N.* 的索引 */
function shiftKeys(keys, removed) {
  return keys.flatMap((k) => {
    const m = /^items\.(\d+)\.(.+)$/.exec(k);
    if (!m) return [k];
    const n = +m[1];
    if (n === removed) return [];
    return [n > removed ? `items.${n - 1}.${m[2]}` : k];
  });
}

async function save(m, ctx, draft, btn) {
  if (draft.addingCourse) {
    draft.errors = { course: '請先按「加入」完成新增課程，或取消' };
    renderCard(m, ctx, draft);
    return;
  }
  const errors = validateDraft(draft, ctx.getCourses());
  if (Object.keys(errors).length) {
    draft.errors = errors;
    renderCard(m, ctx, draft);
    m.el.querySelector('.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const now = new Date();
  const base = draft.mode === 'edit' ? draft.original : { status: 'todo', completedAt: null };
  const data = normalize({
    ...base,
    courseId: draft.courseId,
    title: draft.title.trim(),
    items: draft.items.map((i) => ({
      id: i.id, name: i.name.trim(), method: i.method.trim(), link: i.link.trim(), dueAt: i.dueAt, done: !!i.done,
    })),
    sourceText: draft.sourceText,
    createdBy: draft.createdBy,
    needsReview: draft.needsReview,
  }, now);

  setBusy(btn, true, ' 儲存中…');
  try {
    let id;
    if (draft.mode === 'edit') {
      await ctx.repo.updateAssignment(draft.original.id, data);
      id = draft.original.id;
      toast('已儲存修改');
    } else {
      id = (await ctx.repo.addAssignment(data)).id;
      toast('記下來了！不會再被忘記 ✓');
    }
    m.close();
    ctx.onSaved(id);
  } catch (err) {
    setBusy(btn, false);
    toast(`儲存失敗：${err.message}`, 'error');
  }
}

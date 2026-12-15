// 介面層：P2 課程引導、課程編輯、P10 AI 本週摘要
import { openModal, esc, toast, $ } from './dom.js';
import { paletteHtml } from './views.js';
import { validateCourseName, nextColor } from '../logic/assignments.js';

/** P2：首次登入（沒有課程）時引導建立課程，可跳過（D3） */
export function openOnboarding(ctx, { onDone }) {
  let color = nextColor(ctx.getCourses());
  const m = openModal({ title: '👋 歡迎使用被忘錄', dismissible: false, size: 'sm' });

  const render = () => {
    const courses = ctx.getCourses();
    m.setBody(`
      <p style="margin:0">先把這學期的課程建立起來，AI 才能把作業對應到正確的課。每門課會有自己的顏色。</p>
      <form id="onb-form" class="field" novalidate>
        <label for="onb-name">課程名稱</label>
        <div style="display:flex;gap:8px"><input id="onb-name" class="input" maxlength="30" placeholder="例如：微積分" autocomplete="off" autofocus>
        <button class="btn btn-primary" type="submit">加入</button></div>
        ${paletteHtml(color)}
        <div class="err" id="onb-err" role="alert"></div>
      </form>
      ${courses.length ? `<div><div class="label" style="margin-bottom:6px">已加入（${courses.length}）</div><div class="onb-list">${courses.map((c) => `<span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')}</div></div>` : ''}`);
    m.setFoot(`
      <button class="btn btn-ghost" data-act="skip">稍後再說</button>
      <button class="btn btn-teal" data-act="done" ${courses.length ? '' : 'disabled'}>完成，開始使用</button>`);
    $('#onb-name', m.el).focus();
  };

  m.el.onsubmit = async (e) => {
    e.preventDefault();
    const input = $('#onb-name', m.el);
    const msg = validateCourseName(input.value, ctx.getCourses());
    if (msg) { $('#onb-err', m.el).textContent = msg; return; }
    try {
      await ctx.repo.addCourse({ name: input.value, color });
    } catch (err) {
      $('#onb-err', m.el).textContent = `新增失敗：${err.message}`;
      return;
    }
    color = nextColor(ctx.getCourses());
    render();
  };
  m.el.onclick = async (e) => {
    const sw = e.target.closest('[data-color]');
    if (sw) { color = sw.dataset.color; m.el.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b === sw)); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'skip' || act === 'done') { m.close(); onDone(); }
  };
  render();
}

/** 課程編輯（名稱＋顏色） */
export function openCourseEditor(ctx, course) {
  let color = course.color;
  const m = openModal({
    title: '編輯課程',
    size: 'sm',
    body: `
      <form id="ce-form" class="field" novalidate>
        <label for="ce-name">課程名稱</label>
        <input id="ce-name" class="input" maxlength="30" value="${esc(course.name)}" autocomplete="off" autofocus>
        <div class="label" style="margin-top:6px">顏色</div>
        ${paletteHtml(color)}
        <div class="err" id="ce-err" role="alert"></div>
      </form>`,
    foot: `<button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" data-act="save">儲存</button>`,
  });
  const save = async () => {
    const name = $('#ce-name', m.el).value;
    const msg = validateCourseName(name, ctx.getCourses(), course.id);
    if (msg) { $('#ce-err', m.el).textContent = msg; return; }
    try {
      await ctx.repo.updateCourse(course.id, { name, color });
    } catch (err) {
      $('#ce-err', m.el).textContent = `儲存失敗：${err.message}`;
      return;
    }
    toast('課程已更新');
    m.close();
  };
  m.el.onsubmit = (e) => { e.preventDefault(); save(); };
  m.el.onclick = (e) => {
    const sw = e.target.closest('[data-color]');
    if (sw) { color = sw.dataset.color; m.el.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b === sw)); }
    if (e.target.closest('[data-act="save"]')) save();
  };
}

/** P10：AI 本週摘要（F9） */
export function openSummary(ctx) {
  const m = openModal({ title: '✦ AI 本週摘要' });
  const run = async () => {
    m.setBody(`
      <div class="bubbles">
        <div class="bubble me">幫我整理這週的作業，我該先做哪一份？</div>
        <div class="bubble ai" id="sum-out"><span class="typing"><i></i><i></i><i></i></span></div>
      </div>
      <div class="privacy">AI 只根據你自己的未完成作業回答，不會新增或修改任何作業。</div>`);
    m.setFoot(`<button class="btn btn-ghost" data-close>關閉</button><button class="btn btn-teal" data-act="again" disabled>↻ 重新產生</button>`);
    try {
      const text = await ctx.ai.weeklySummary(ctx.getGroups(), ctx.getCourses(), new Date());
      const out = $('#sum-out', m.el);
      if (out) out.textContent = text;
    } catch (err) {
      const out = $('#sum-out', m.el);
      if (out) out.textContent = `AI 暫時無法回應：${err.message}`;
    }
    const again = $('[data-act="again"]', m.el);
    if (again) again.disabled = false;
  };
  m.el.onclick = (e) => { if (e.target.closest('[data-act="again"]')) run(); };
  run();
}

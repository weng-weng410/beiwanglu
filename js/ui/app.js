// 介面層：主控制器（狀態、畫面切換、事件處理），透過服務層與資料層介面存取資料
import * as auth from '../services/auth.js';
import * as ai from '../services/ai.js';
import { createLocalRepository } from '../data/repository.js';
import { buildSeed } from '../data/seed.js';
import { partition, countByLevel, toggleItem, nextColor, validateCourseName } from '../logic/assignments.js';
import { startOfDay, startOfMonth } from '../logic/dates.js';
import { $, esc, toast, confirmDialog, setBusy } from './dom.js';
import * as V from './views.js';
import { openAddFlow, openEditAssignment } from './editor.js';
import { openOnboarding, openCourseEditor, openSummary } from './modals.js';

const VIEWS = { todo: V.todoHtml, overdue: V.overdueHtml, calendar: V.calendarHtml, done: V.doneHtml, courses: V.coursesHtml };

const initialState = () => ({
  user: null, repo: null, unsub: null, loaded: false,
  courses: [], assignments: [],
  view: 'todo', filterCourse: '', selectedId: null, sourceOpen: false,
  calMonth: startOfMonth(new Date()), calSelected: startOfDay(new Date()),
  newCourseColor: null, busy: false,
});
let state = initialState();

/** 傳給各視窗的共用介面 */
const ctx = {
  get repo() { return state.repo; },
  ai,
  mock: auth.MOCK_MODE,
  getCourses: () => state.courses,
  getGroups: () => partition(state.assignments, new Date()),
  onSaved: (id) => selectAssignment(id),
};

const appEl = () => $('#app-view');
const onboardKey = () => `beiwanglu:onboarded:${state.user?.uid}`;

export function start() {
  const loginBtn = $('#login-btn');
  loginBtn.addEventListener('click', async () => {
    $('#login-error').textContent = '';
    setBusy(loginBtn, true, ' 登入中…');
    try {
      await auth.signIn();
    } catch (err) {
      $('#login-error').textContent = `登入失敗：${err.message}`;
    } finally {
      setBusy(loginBtn, false);
    }
  });

  auth.onAuthChange((user) => (user ? enter(user) : leave()));
  appEl().addEventListener('click', onClick);
  $('#main').addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#modal-root').children.length) appEl().classList.remove('detail-open', 'side-open');
  });
  setInterval(render, 60_000); // 每分鐘更新倒數與逾期狀態
}

// ---------- 登入／登出 ----------
function enter(user) {
  if (state.user?.uid === user.uid) return;
  state.user = user;
  state.repo = createLocalRepository(user.uid);
  state.unsub = state.repo.subscribe((snap) => {
    state.courses = [...snap.courses].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    state.assignments = snap.assignments;
    if (state.selectedId && !state.assignments.some((a) => a.id === state.selectedId)) state.selectedId = null;
    if (state.filterCourse && !state.courses.some((c) => c.id === state.filterCourse)) state.filterCourse = '';
    const first = !state.loaded;
    state.loaded = true;
    render();
    if (first) maybeOnboard();
  });
  $('#login-view').hidden = true;
  appEl().hidden = false;
}

function leave() {
  state.unsub?.();
  state = initialState();
  $('#modal-root').innerHTML = '';
  appEl().hidden = true;
  appEl().classList.remove('detail-open', 'side-open');
  $('#login-view').hidden = false;
}

function maybeOnboard() {
  if (state.courses.length || localStorage.getItem(onboardKey())) return;
  openOnboarding(ctx, {
    onDone: () => localStorage.setItem(onboardKey(), '1'),
    onSeed: () => state.repo.replaceAll(buildSeed(new Date())),
  });
}

// ---------- 繪製 ----------
function render() {
  if (!state.user || !state.loaded) return;
  const now = new Date();
  const groups = partition(state.assignments, now);
  const courseOf = (id) => state.courses.find((c) => c.id === id);
  if (!state.newCourseColor || state.courses.some((c) => c.color === state.newCourseColor)) state.newCourseColor = nextColor(state.courses);

  $('#side').innerHTML = V.sideHtml({ ...state, groups, mock: auth.MOCK_MODE });

  // 保留課程管理輸入框中尚未送出的文字
  const pending = $('#new-course-name');
  const pendingValue = pending?.value || '';
  const pendingFocus = document.activeElement === pending;

  $('#main').innerHTML = VIEWS[state.view]({
    ...state, now, groups, counts: countByLevel(groups.todo, now), courseOf,
  });

  const input = $('#new-course-name');
  if (input && pendingValue) input.value = pendingValue;
  if (input && pendingFocus) input.focus();

  const a = state.assignments.find((x) => x.id === state.selectedId);
  $('#detail').innerHTML = V.detailHtml(a, a && courseOf(a.courseId), now, state.sourceOpen);
  if (!a) appEl().classList.remove('detail-open');
}

function selectAssignment(id) {
  state.selectedId = id;
  state.sourceOpen = false;
  render();
  if (id) appEl().classList.add('detail-open');
}

function go(view) {
  state.view = view;
  appEl().classList.remove('side-open');
  render();
  $('#main').scrollTop = 0;
}

// ---------- 事件 ----------
async function onClick(e) {
  const sw = e.target.closest('[data-new-color]');
  if (sw) {
    state.newCourseColor = sw.dataset.newColor;
    document.querySelectorAll('[data-new-color]').forEach((b) => b.classList.toggle('on', b === sw));
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, id } = el.dataset;
  const current = state.assignments.find((a) => a.id === state.selectedId);

  switch (action) {
    case 'nav':
      if (el.dataset.view === 'todo') state.filterCourse = '';
      go(el.dataset.view);
      break;
    case 'filter-course':
      state.filterCourse = id || '';
      go('todo');
      break;
    case 'toggle-side':
      appEl().classList.toggle('side-open');
      break;
    case 'close-overlays':
      appEl().classList.remove('side-open', 'detail-open');
      break;
    case 'close-detail':
      appEl().classList.remove('detail-open');
      break;
    case 'open-add':
      appEl().classList.remove('side-open');
      if (!state.courses.length) toast('提示：可以在確認卡片直接新增課程');
      openAddFlow(ctx);
      break;
    case 'open-summary':
      openSummary(ctx);
      break;
    case 'select':
      selectAssignment(id);
      break;
    case 'toggle-source':
      state.sourceOpen = !state.sourceOpen;
      render();
      break;
    case 'toggle-item': {
      if (!current || state.busy) return;
      state.busy = true;
      try {
        const next = toggleItem(current, el.dataset.item, new Date());
        await state.repo.updateAssignment(current.id, next);
        if (current.status !== 'done' && next.status === 'done') toast('交完了！🎉 已移到「已完成」');
        if (current.status === 'done' && next.status !== 'done') toast('已移回未完成');
      } catch (err) {
        toast(`更新失敗：${err.message}`, 'error');
      } finally {
        state.busy = false;
      }
      break;
    }
    case 'edit-assignment':
      if (current) openEditAssignment(ctx, current);
      break;
    case 'delete-assignment': {
      if (!current) return;
      const ok = await confirmDialog({ title: '刪除作業', message: `確定要刪除「${esc(current.title)}」嗎？刪除後無法復原。`, okText: '刪除', danger: true });
      if (!ok) return;
      await state.repo.deleteAssignment(current.id);
      state.selectedId = null;
      appEl().classList.remove('detail-open');
      render();
      toast('已刪除作業');
      break;
    }
    case 'cal-pick': {
      const [y, m, d] = el.dataset.date.split('-').map(Number);
      state.calSelected = new Date(y, m - 1, d);
      state.calMonth = startOfMonth(state.calSelected);
      render();
      break;
    }
    case 'cal-move': {
      const d = new Date(state.calMonth);
      d.setMonth(d.getMonth() + Number(el.dataset.step));
      state.calMonth = startOfMonth(d);
      render();
      break;
    }
    case 'cal-today':
      state.calMonth = startOfMonth(new Date());
      state.calSelected = startOfDay(new Date());
      render();
      break;
    case 'edit-course': {
      const c = state.courses.find((x) => x.id === id);
      if (c) openCourseEditor(ctx, c);
      break;
    }
    case 'delete-course': {
      const c = state.courses.find((x) => x.id === id);
      if (!c) return;
      const n = state.assignments.filter((a) => a.courseId === id).length;
      const ok = await confirmDialog({
        title: '刪除課程',
        message: n
          ? `確定要刪除「${esc(c.name)}」嗎？<br>將<b>一併刪除這門課的 ${n} 份作業</b>，刪除後無法復原。`
          : `確定要刪除「${esc(c.name)}」嗎？`,
        okText: n ? `刪除課程與 ${n} 份作業` : '刪除',
        danger: true,
      });
      if (!ok) return;
      await state.repo.deleteCourse(id);
      toast(n ? `已刪除課程與 ${n} 份作業` : '已刪除課程');
      break;
    }
    case 'logout':
      await auth.signOut();
      break;
    case 'mock-seed': {
      const ok = await confirmDialog({ title: '載入示範資料', message: '會用 12 門課與數份示範作業<b>取代目前所有資料</b>，確定嗎？', okText: '載入' });
      if (!ok) return;
      await state.repo.replaceAll(buildSeed(new Date()));
      state.selectedId = null;
      localStorage.setItem(onboardKey(), '1');
      render();
      toast('已載入示範資料');
      break;
    }
    case 'mock-clear': {
      const ok = await confirmDialog({ title: '清空資料', message: '會刪除這個瀏覽器中的所有課程與作業，用來體驗首次使用流程。確定嗎？', okText: '清空', danger: true });
      if (!ok) return;
      await state.repo.replaceAll({ courses: [], assignments: [] });
      localStorage.removeItem(onboardKey());
      state.selectedId = null;
      state.view = 'todo';
      render();
      maybeOnboard();
      break;
    }
  }
}

async function onSubmit(e) {
  if (e.target.id !== 'add-course-form') return;
  e.preventDefault();
  const input = $('#new-course-name');
  const msg = validateCourseName(input.value, state.courses);
  $('#new-course-err').textContent = msg;
  if (msg) { input.focus(); return; }
  const name = input.value.trim();
  input.value = '';
  await state.repo.addCourse({ name, color: state.newCourseColor });
  toast(`已新增課程「${name}」`);
  $('#new-course-name')?.focus();
}

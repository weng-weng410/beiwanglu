// 資料層：課程與作業的讀寫與即時訂閱
// W13：用 localStorage 模擬 Firestore（規格 5a）
// W14：新增 createFirestoreRepository(uid)，保持相同的方法與回傳格式，介面層不需修改
import { newId } from '../logic/assignments.js';

const storageKey = (uid) => `beiwanglu:v1:${uid}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const emptyDb = () => ({ courses: [], assignments: [] });
const networkDelay = () => new Promise((r) => setTimeout(r, 120)); // 模擬網路延遲

/**
 * @param {string} uid 使用者 id（對應 Firestore 的 users/{uid}）
 * 方法：
 *  subscribe(cb)                 → 取消訂閱函式；cb({courses, assignments}) 在每次變更時呼叫（對應 onSnapshot）
 *  addCourse / updateCourse / deleteCourse（連同作業刪除，規格 2b）
 *  addAssignment / updateAssignment / deleteAssignment
 */
export function createLocalRepository(uid) {
  const key = storageKey(uid);
  const listeners = new Set();

  const load = () => {
    try {
      return { ...emptyDb(), ...JSON.parse(localStorage.getItem(key) || 'null') };
    } catch {
      return emptyDb();
    }
  };
  let db = load();

  const emit = () => {
    const snap = clone(db);
    listeners.forEach((fn) => fn(snap));
  };
  const commit = () => {
    localStorage.setItem(key, JSON.stringify(db));
    emit();
  };
  const nowIso = () => new Date().toISOString();

  return {
    subscribe(cb) {
      listeners.add(cb);
      queueMicrotask(() => cb(clone(db)));
      return () => listeners.delete(cb);
    },

    async addCourse({ name, color }) {
      await networkDelay();
      const course = { id: newId(), name: name.trim(), color, createdAt: nowIso() };
      db.courses.push(course);
      commit();
      return clone(course);
    },

    async updateCourse(id, patch) {
      await networkDelay();
      const c = db.courses.find((x) => x.id === id);
      if (!c) throw new Error('找不到這門課程');
      Object.assign(c, { name: patch.name?.trim() ?? c.name, color: patch.color ?? c.color });
      commit();
    },

    /** 規格 2b：刪除課程時連同該課程的作業一起刪除（Firestore 版用 writeBatch） */
    async deleteCourse(id) {
      await networkDelay();
      db.courses = db.courses.filter((c) => c.id !== id);
      db.assignments = db.assignments.filter((a) => a.courseId !== id);
      commit();
    },

    async addAssignment(data) {
      await networkDelay();
      const t = nowIso();
      const a = { ...clone(data), id: newId(), createdAt: t, updatedAt: t };
      db.assignments.push(a);
      commit();
      return clone(a);
    },

    async updateAssignment(id, data) {
      await networkDelay();
      const i = db.assignments.findIndex((a) => a.id === id);
      if (i < 0) throw new Error('找不到這份作業');
      const { id: _ignored, createdAt, ...rest } = clone(data);
      db.assignments[i] = { ...db.assignments[i], ...rest, updatedAt: nowIso() };
      commit();
    },

    async deleteAssignment(id) {
      await networkDelay();
      db.assignments = db.assignments.filter((a) => a.id !== id);
      commit();
    },

    // ---- 以下僅供 W13 模擬模式測試（D8），串接 Firebase 後移除 ----
    async replaceAll(data) {
      await networkDelay();
      db = { ...emptyDb(), ...clone(data) };
      commit();
    },
  };
}

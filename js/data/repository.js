// 資料層：課程與作業的讀寫與即時訂閱（Cloud Firestore）
// 路徑：users/{uid}/courses、users/{uid}/assignments，安全規則限本人讀寫（規格 B-6）
// 介面層一律使用 ISO 字串，Timestamp 的轉換只在這個檔案處理
import { app } from '../services/firebase.js';
import {
  getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, getDocs, onSnapshot,
  query, where, writeBatch, serverTimestamp, Timestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const db = getFirestore(app);

const toTs = (iso) => (iso ? Timestamp.fromDate(new Date(iso)) : null);
const toIso = (ts) => (ts ? ts.toDate().toISOString() : '');

/** Firestore 文件 → 介面層物件 */
function readCourse(d) {
  const x = d.data({ serverTimestamps: 'estimate' });
  return { id: d.id, name: x.name, color: x.color, createdAt: toIso(x.createdAt) };
}

function readAssignment(d) {
  const x = d.data({ serverTimestamps: 'estimate' });
  return {
    ...x,
    id: d.id,
    items: (x.items || []).map((i) => ({ ...i, dueAt: toIso(i.dueAt) })),
    dueAt: toIso(x.dueAt),
    completedAt: toIso(x.completedAt) || null,
    createdAt: toIso(x.createdAt),
    updatedAt: toIso(x.updatedAt),
  };
}

/** 介面層物件 → Firestore 欄位（只寫入規格定義的欄位） */
function writeAssignment(a) {
  return {
    courseId: a.courseId,
    title: a.title,
    items: a.items.map((i) => ({
      id: i.id, name: i.name, method: i.method || '', link: i.link || '', dueAt: toTs(i.dueAt), done: !!i.done,
    })),
    dueAt: toTs(a.dueAt),
    status: a.status,
    completedAt: toTs(a.completedAt),
    sourceText: a.sourceText || '',
    createdBy: a.createdBy,
    needsReview: a.needsReview || [],
    updatedAt: serverTimestamp(),
  };
}

/** 寫入前檢查網路，並把 Firebase 錯誤碼轉成看得懂的訊息 */
async function write(fn) {
  if (!navigator.onLine) throw new Error('目前沒有網路連線');
  try {
    return await fn();
  } catch (err) {
    throw new Error(describe(err));
  }
}

function describe(err) {
  if (err.code === 'permission-denied') return '沒有權限，請重新登入';
  if (err.code === 'unavailable') return '連不上資料庫，請檢查網路';
  return err.code || err.message;
}

export function createRepository(uid) {
  const courses = collection(db, 'users', uid, 'courses');
  const assignments = collection(db, 'users', uid, 'assignments');

  return {
    /** 兩個集合都從伺服器讀到後才第一次呼叫 cb，避免離線時誤判成「沒有資料」 */
    subscribe(cb, onError) {
      const snap = { courses: null, assignments: null };
      const listen = (key, ref, read) => onSnapshot(ref, { includeMetadataChanges: true }, (s) => {
        if (!snap[key] && s.metadata.fromCache) return;
        snap[key] = s.docs.map(read);
        if (snap.courses && snap.assignments) cb({ ...snap });
      }, (err) => onError?.(new Error(describe(err))));
      const stops = [listen('courses', courses, readCourse), listen('assignments', assignments, readAssignment)];
      return () => stops.forEach((stop) => stop());
    },

    addCourse: ({ name, color }) => write(async () => {
      const ref = await addDoc(courses, { name: name.trim(), color, createdAt: serverTimestamp() });
      return { id: ref.id, name: name.trim(), color };
    }),

    updateCourse: (id, { name, color }) => write(() => updateDoc(doc(courses, id), { name: name.trim(), color })),

    /** 規格 2b：課程與它的作業在同一個批次刪除，不會只刪一半 */
    deleteCourse: (id) => write(async () => {
      const batch = writeBatch(db);
      const owned = await getDocs(query(assignments, where('courseId', '==', id)));
      owned.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(courses, id));
      await batch.commit();
    }),

    addAssignment: (data) => write(async () => {
      const ref = await addDoc(assignments, { ...writeAssignment(data), createdAt: serverTimestamp() });
      return { id: ref.id };
    }),

    updateAssignment: (id, data) => write(() => updateDoc(doc(assignments, id), writeAssignment(data))),

    deleteAssignment: (id) => write(() => deleteDoc(doc(assignments, id))),
  };
}

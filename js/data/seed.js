// 模擬資料（D8：僅 W13 測試用）。期限以「現在」為基準產生，任何時候載入都會有逾期／今天／3 天內／之後的作業
import { newId, normalize, PALETTE } from '../logic/assignments.js';
import { addDays } from '../logic/dates.js';

const COURSE_NAMES = [
  '設計思考與行動APP', '微積分', '計算機概論', '大學英文', '資料結構', '普通物理',
  '線性代數', '經濟學原理', '中文閱讀與寫作', '心理學概論', '程式設計實習', '藝術欣賞',
];

function at(now, dayOffset, h, m) {
  const d = addDays(now, dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export function buildSeed(now = new Date()) {
  const courses = COURSE_NAMES.map((name, i) => ({
    id: newId(), name, color: PALETTE[i], createdAt: at(now, -60, 9, 0),
  }));
  const cid = (name) => courses.find((c) => c.name === name).id;
  const item = (name, method, dueAt, done = false, link = '') => ({ id: newId(), name, method, link, dueAt, done });

  const raw = [
    {
      courseId: cid('計算機概論'), title: 'Lab 6 程式上傳',
      items: [item('Lab6.zip 原始碼', 'eeclass 上傳', at(now, -1, 23, 59))],
      sourceText: 'Lab 6 請把程式碼壓縮成 Lab6.zip 上傳到 eeclass，期限昨天 23:59。', createdBy: 'ai',
    },
    {
      courseId: cid('中文閱讀與寫作'), title: '讀書心得（一）',
      items: [item('心得 1500 字', 'eeclass 上傳', at(now, -3, 23, 59))],
      sourceText: '', createdBy: 'manual',
    },
    {
      courseId: cid('微積分'), title: '習題 5（3.1–3.4）',
      items: [
        item('3.1–3.2 習題', '紙本繳交', at(now, 0, 23, 59), true),
        item('3.3–3.4 習題', '紙本繳交', at(now, 0, 23, 59)),
      ],
      sourceText: '微積分習題 5：課本 3.1 到 3.4，今天交紙本。', createdBy: 'ai',
    },
    {
      courseId: cid('普通物理'), title: '實驗報告 4',
      items: [item('實驗報告 PDF', 'Email', at(now, 1, 8, 0))],
      sourceText: '', createdBy: 'manual',
    },
    {
      courseId: cid('設計思考與行動APP'), title: 'W13 Project B 專案前端開發',
      items: [
        item('最終系統規格書', 'Google 表單', at(now, 2, 23, 59), true),
        item('GitHub Pages 網址', 'Google 表單', at(now, 2, 23, 59)),
      ],
      sourceText: '本週作業：01 最終系統規格書 02 GitHub Pages 網址，請上傳至 W13 Project B 專案前端開發作業表單。',
      createdBy: 'ai',
    },
    {
      courseId: cid('資料結構'), title: '作業三：Linked List',
      items: [
        item('程式碼', 'eeclass 上傳', at(now, 5, 23, 59)),
        item('書面報告', '紙本繳交', at(now, 6, 10, 0)),
      ],
      sourceText: '作業三實作 Linked List，程式碼上傳 eeclass，書面報告下週上課交。', createdBy: 'ai',
    },
    {
      courseId: cid('大學英文'), title: 'Essay 2 初稿',
      items: [item('Essay draft', '紙本繳交', at(now, 9, 10, 0))],
      sourceText: '', createdBy: 'manual',
    },
    {
      courseId: cid('線性代數'), title: 'HW4',
      items: [item('HW4 手寫掃描檔', 'eeclass 上傳', at(now, 12, 23, 59))],
      sourceText: '', createdBy: 'manual',
    },
    {
      courseId: cid('設計思考與行動APP'), title: 'W12 Project B 專案規劃',
      items: [
        item('系統開發需求定義書', 'Google 表單', at(now, -1, 8, 0), true),
        item('系統規劃書', 'Google 表單', at(now, -1, 8, 0), true),
        item('系統模擬 UI 圖', 'Google 表單', at(now, -1, 8, 0), true),
      ],
      sourceText: '', createdBy: 'manual', status: 'done', completedAt: at(now, -2, 21, 30),
    },
    {
      courseId: cid('經濟學原理'), title: '期中報告',
      items: [item('報告 PDF', 'eeclass 上傳', at(now, -6, 23, 59), true)],
      sourceText: '', createdBy: 'manual', status: 'done', completedAt: at(now, -7, 20, 10),
    },
  ];

  const assignments = raw.map((a, i) => {
    const t = at(now, -10 + i, 12, 0);
    return normalize({ id: newId(), needsReview: [], status: 'todo', completedAt: null, createdAt: t, updatedAt: t, ...a }, now);
  });
  return { courses, assignments };
}

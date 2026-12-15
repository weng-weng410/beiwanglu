// Firebase 初始化（登入、資料庫、AI 共用同一個 app）
// 這裡的 config 與 App Check 網站金鑰是「公開識別碼」，可以放在前端；
// 真正的保護來自 Firestore 安全規則（只有本人能讀寫）與 App Check。
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js';

export const app = initializeApp({
  apiKey: 'AIzaSyCEjSn11AOGyNznrOZ-zzH5RJ41nVRS7R4',
  authDomain: 'project1-d46f3.firebaseapp.com',
  projectId: 'project1-d46f3',
  storageBucket: 'project1-d46f3.firebasestorage.app',
  messagingSenderId: '20724119889',
  appId: '1:20724119889:web:918530b0b12eac073d7b70',
});

// 必須在使用其他 Firebase 服務之前啟動
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider('6LeoBzwuAAAAAMUe7Tccf9cJNTOQIBSDjqPIFb_t'),
  isTokenAutoRefreshEnabled: true,
});

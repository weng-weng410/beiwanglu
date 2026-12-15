// 服務層：Google 登入（Firebase Authentication）
import { app } from './firebase.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const auth = getAuth(app);

const MESSAGES = {
  'auth/popup-closed-by-user': '登入視窗被關閉了，請再試一次',
  'auth/cancelled-popup-request': '登入視窗被關閉了，請再試一次',
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許這個網站開啟彈出式視窗',
  'auth/network-request-failed': '網路連線有問題，請檢查網路後再試',
  'auth/unauthorized-domain': '這個網址還沒加入 Firebase 的授權網域',
};

/** 登入狀態改變時呼叫 fn(user | null)；重新整理後 Firebase 會自動恢復登入 */
export function onAuthChange(fn) {
  return onAuthStateChanged(auth, (u) =>
    fn(u && { uid: u.uid, displayName: u.displayName || '', email: u.email || '', photoURL: u.photoURL || '' }));
}

export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    throw new Error(MESSAGES[err.code] || err.code || err.message);
  }
}

export const signOut = () => fbSignOut(auth);

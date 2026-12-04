// 服務層：登入
// W13：模擬 Google 登入（規格 5a），登入狀態存在 localStorage，重新整理仍維持登入
// W14：改用 Firebase Authentication（GoogleAuthProvider + signInWithPopup + onAuthStateChanged），匯出的函式名稱不變

export const MOCK_MODE = true;

const KEY = 'beiwanglu:mockUser';
const listeners = new Set();
let current = read();

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((fn) => fn(current));
}

export function onAuthChange(fn) {
  listeners.add(fn);
  setTimeout(() => fn(current), 0);
  return () => listeners.delete(fn);
}

export async function signIn() {
  await new Promise((r) => setTimeout(r, 600));
  current = { uid: 'demo-user', displayName: '示範同學', email: 'demo@example.com', photoURL: '' };
  localStorage.setItem(KEY, JSON.stringify(current));
  emit();
  return current;
}

export async function signOut() {
  current = null;
  localStorage.removeItem(KEY);
  emit();
}

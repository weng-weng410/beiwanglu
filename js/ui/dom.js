// 介面層：共用 DOM 工具（跳脫、提示訊息、視窗、確認對話框）

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

/** 只允許 http/https 連結，避免 javascript: 等危險網址 */
export function safeUrl(u) {
  try {
    const x = new URL(String(u).trim());
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch {
    return '';
  }
}

export function toast(message, type = '') {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

/**
 * 開啟視窗
 * @returns {{ el: HTMLElement, close: Function, setBody: Function, setFoot: Function, setTitle: Function }}
 */
export function openModal({ title = '', body = '', foot = '', size = '', dismissible = true, onClose } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-head"><h2 id="modal-title"></h2>${dismissible ? '<button class="icon-btn" data-close aria-label="關閉">✕</button>' : ''}</div>
      <div class="modal-body"></div>
      <div class="modal-foot"></div>
    </div>`;
  const el = $('.modal', backdrop);
  const lastFocus = document.activeElement;
  let closed = false;

  const api = {
    el,
    setTitle: (t) => { $('#modal-title', el).textContent = t; },
    setBody: (html) => { $('.modal-body', el).innerHTML = html; },
    setFoot: (html) => {
      const f = $('.modal-foot', el);
      f.innerHTML = html;
      f.hidden = !html;
    },
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      lastFocus?.focus?.();
      onClose?.();
    },
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && dismissible && backdrop === $('#modal-root').lastElementChild) api.close();
  };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop && dismissible) api.close();
  });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) api.close();
  });

  api.setTitle(title);
  api.setBody(body);
  api.setFoot(foot);
  $('#modal-root').appendChild(backdrop);
  setTimeout(() => ($('[autofocus]', el) || $('input, textarea, select', el))?.focus(), 30);
  return api;
}

/** 二次確認（刪除等不可復原操作） */
export function confirmDialog({ title, message, okText = '確定', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const m = openModal({
      title,
      size: 'sm',
      body: `<p style="margin:0">${message}</p>`,
      foot: `<button class="btn btn-ghost" data-close>取消</button>
             <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okText)}</button>`,
      onClose: () => resolve(result),
    });
    m.el.querySelector('[data-ok]').addEventListener('click', () => {
      result = true;
      m.close();
    });
  });
}

export function setBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) {
    btn.dataset.label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${esc(busyText || '')}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }
}

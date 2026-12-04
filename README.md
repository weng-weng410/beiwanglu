# 被忘錄：AI 作業死線管家

設計思考與行動 APP 程式設計應用｜Project B

把 eeclass 公告或上課筆記貼進來，AI 整理出課程、繳交項目與期限，確認後存成待辦，依期限提醒、逐項打勾，讓作業不再被忘記。

## 目前進度（W13）

- 前端完成 F1–F11，資料與服務都是模擬的：
  - 登入是假的。
  - 資料存在瀏覽器的 localStorage。
  - AI 用規則比對模擬。
- W14 會改接 Firebase Authentication、Cloud Firestore 和 Firebase AI Logic。

## 架構

```
index.html / css/style.css
js/
  main.js              進入點
  ui/                  介面層：畫面與事件
    app.js  views.js  editor.js  modals.js  dom.js
  logic/               邏輯層：期限、狀態、排序、驗證（純函式）
    assignments.js  dates.js
  services/            服務層：auth.js（登入）、ai.js（AI 解析與本週摘要）
  data/                資料層：repository.js（資料讀寫）、seed.js（示範資料）
```

介面層只透過 `services/` 和 `data/` 的介面存取資料。串接 Firebase 時只需要換掉這兩層的實作。

## 本機執行

```powershell
cd C:\claude\beiwanglu; npx serve .
```

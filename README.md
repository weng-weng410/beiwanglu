# 被忘錄：AI 作業死線管家

設計思考與行動 APP 程式設計應用｜Project B

把 eeclass 公告或上課筆記貼進來，AI 整理出課程、繳交項目與期限，確認後存成待辦，依期限提醒、逐項打勾，讓作業不再被忘記。

線上版：https://weng-weng410.github.io/beiwanglu/

## 使用技術

- 登入：Firebase Authentication（Google）
- 資料庫：Cloud Firestore，安全規則限本人讀寫
- AI：Firebase AI Logic（Gemini），以 App Check 保護
- 部署：GitHub Pages

## 架構

```
index.html / css/style.css
js/
  main.js              進入點
  ui/                  介面層：畫面與事件
    app.js  views.js  editor.js  modals.js  dom.js
  logic/               邏輯層：期限、狀態、排序、驗證（純函式）
    assignments.js  dates.js
  services/            服務層：auth.js（登入）、ai.js（AI 解析與本週摘要）、firebase.js（初始化）
  data/                資料層：repository.js（Firestore 讀寫與即時同步）
```

介面層只透過 `services/` 和 `data/` 的介面存取資料。

## 本機執行

```powershell
cd C:\claude\beiwanglu; npx serve .
```

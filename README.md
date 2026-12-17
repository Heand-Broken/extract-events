# Extract Events / 拾程

把活动网页变成本地日历文件的浏览器扩展。**Extract 系列第四款**（与 Shelf、拾图、拾单、拾聘同框架，完全本地、零后端、零依赖）。

**一句话**：打开任意活动页，一键抓取活动信息，多个活动累积成清单，导出标准 `.ics` 日历文件——Google Calendar、Apple 日历、Outlook 通通可导入，全程在你的浏览器里完成。

---

## 功能

- **结构化读取**：读取页面里的 `schema.org/Event` JSON-LD（覆盖 `@graph` 嵌套、多段 script、`@type` 数组、`subEvent` 等变体），微数据、OpenGraph、DOM 启发式逐级回退
- **时间解析**：ISO8601（含 `+08:00` / `Z` 时区）、中文/英文/斜杠日期、全天事件（仅日期）；带时区的活动换算成 UTC，无时区的按浮动时间导出
- **活动清单**：从多个活动页累积，按归一化 URL 去重（剥离 utm 等追踪参数）；按开始时间排序，每项可编辑、可备注、可移除
- **ICS 导出**：符合 RFC 5545 的单文件日历（UID / DTSTAMP / DTSTART / DTEND / SUMMARY / LOCATION / DESCRIPTION / URL / ORGANIZER），UTF-8 折行与文本转义；导出选中活动或全部活动
- **隐私**：无账号、无遥测、无上传；活动只存在本机 `chrome.storage.local`

## 权限设计（审核友好）

| 权限 | 类型 | 用途 |
|---|---|---|
| `activeTab` `scripting` | 安装即声明 | 点击时注入只读读取器，抓页面里的 JSON-LD / 元信息原文 |
| `tabs` `storage` `downloads` `sidePanel` | 安装即声明 | 读取标签信息、存清单与设置、保存 .ics、侧边栏 |

**零 host 权限、零可选权限**：全程只读页面已有的结构化数据，不 fetch、不跨域、不上传。安装时无任何敏感权限警告。

## 快捷键与 ID

- 快捷键：**Alt+Shift+E**（与 Shelf 系列 Alt+S / Shift+S/C/F/M、拾图 Alt+Shift+I、拾单 Alt+Shift+R、拾聘 Alt+Shift+J 均不冲突）
- 扩展 ID：`extract-events@localfirst.dev`

## 开发

```bash
npm install
npm run typecheck        # tsc 严格模式
npm run build:all        # Chrome + Firefox 双产物
node build.mjs --out=dist-opera --no-minify   # Opera 未压缩产物
npm run pack             # 四渠道 zip
node scripts/make-icons.mjs                    # 纯代码重绘图标（无需图像库）
node scripts/make-store-shots.mjs              # 四张商店宣传图
```

预览：`python -m http.server 9361` 后访问 `preview/index.html`；`?view=export` 跑抓取→入库→导出 ICS 全链路并把结果写到 `window.__PREVIEW_ICS__`；`?view=settings` 看设置、`?theme=dark&lang=zh` 切换主题语言。mock 了两份示例活动，无需安装扩展。

## 目录

- `src/reader.ts` — 注入脚本，只读抓取 JSON-LD / 微数据 / OpenGraph / DOM 候选原文
- `src/lib/event-parser.ts` — Event 结构化数据解析与时间归一化（零依赖）
- `src/lib/ics.ts` — RFC 5545 日历生成、时区换算、文本转义与折行（零依赖）
- `src/lib/store.ts` — 活动清单本地持久化、URL 去重
- `src/views/list.ts` — 主界面：抓取 / 清单 / 编辑 / 导出
- `src/views/settings.ts` — 主题 / 语言 / 手动输入 / 广告

## 为什么不做账号同步 / 日历 API 直写

- **账号同步 / 直写 Google Calendar**：需要 OAuth 与后端，违背本地优先；且会把活动数据交给第三方。
- **导出 .ics 而非私有格式**：ICS 是通用开放标准，任何日历软件都能导入，用户对自己的数据保有完全控制。

## 发布状态

四渠道包已就绪（`release/`），尚未上传商店——上传需账号持有人登录。Chrome 另需一次性 $5 注册费。

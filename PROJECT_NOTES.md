# 项目交接笔记（PROJECT_NOTES.md）

> 本文件供新开对话窗口时快速了解 **三理Mit3uri · 私藏歌单** 的当前状态、架构约定与已解决的问题。

## 1. 项目基本信息
- **路径**：`D:\Antigravity_code\my-song-list`（**不要占用 C 盘**；`npm` 缓存位于 `D:\soft\node_cache`，旧的 `C:\Users\admin\.gemini\antigravity\scratch\my-song-list` 已彻底删除）
- **技术栈**：Vite 6 + React 18 + TypeScript + Tailwind CSS 3 + `lucide-react`
- **本地启动**：`npm run dev`（默认 `http://localhost:5173/`）；构建：`npm run build`（`tsc --noEmit && vite build`，产物 `dist/`）
- **定位**：**个人向的三理Mit3uri B站歌切/翻唱私藏站**，不追求搬运全部 947 首歌，只收用户自己喜欢的曲目。
- **视觉灵感与素材来源**：开源仓库 `mit3urifans/mit3uri-song-list`（`https://mit3uri.live/`）

## 2. 当前数据与偏好约定
- **当前曲库**（`src/data/defaultSongs.json`）：仅收录 1 条合集 **`BV1hwQwBnEHr`**（`2026.04.09 千禧歌回纯享版合集（56首连唱）`），包含完整 P1–P56 分P名称及 B站接口拉取的精确时长（单位：秒，零缺失）。
  - *注*：用户提到以后可能会继续调整或增删曲目。
- **站点文案**（`src/hooks/useSongStore.ts`）：
  - 标题：`三理Mit3uri · 私藏歌单`
  - 副标题：`只收藏三理的B站歌切与翻唱 · 6 套专属主题随心切换`
  - 徽章：`三理Mit3uri 精选集`
- **不要再加回**：
  - `提问箱` 按钮与 `public/assets/icons/pome.png`（已按要求删除，头部仅保留 `B站个人空间` 与 `直播间`）。
  - 封面右下角的 `56P / 版本` 角标（已按要求去掉）。
  - 播放器底部提示里的 `听/看/小窗切换零卡顿且音量同步` 文案（已精简）。
  - 添加新歌表单里「翻唱者 / UP 主」默认预填 `三理Mit3uri`。
- **绝对不要在前端/仓库中写入任何 B站 Cookie（如 `SESSDATA`）**。

## 3. 核心目录结构
- `vite.config.ts`：内置 `/api/bili-audio` 本地代理插件（同时挂在 `configureServer` 与 `configurePreviewServer`）
- `functions/api/bili-audio.ts`：Cloudflare Pages Function 版 `/api/bili-audio`
- `api/bili-audio.ts`：Vercel Edge Function 版 `/api/bili-audio`
- `src/data/themes.ts` + `src/index.css`：6 套三理官方主题（`shining` 星光舞台、`meteor` 夜空流星、`lab` 梦境实验、`cyber` 赛博梦核、`camera` 时间定格、`sakura` 春日物语）+ 对应 `public/assets/theme/header_*.webp`
- `src/data/defaultSongs.json`：默认歌单 JSON（本地编辑后可在网页「数据管理 → 导出 `songs.json`」覆盖此文件）
- `src/hooks/useSongStore.ts`：`localStorage` 持久化（`songs:v2`、`profile:v1`）+ 默认时长回填 + 旧默认标题/副标题迁移
- `src/utils/bili.ts`：BV 号/链接解析、嵌入 URL、代理 URL、时长格式化
- `src/components/Header.tsx`：三理主题头图 Hero、头像、B站空间/直播间链接、6 主题切换器（`<header>` 必须保留 `z-30`）、随便听听、数据管理、添加歌曲
- `src/components/StatsOverview.tsx`：语种分布条、常听原唱、热门标签、「你知道吗？」（配 `emoticon_glasses.webp`）
- `src/components/FilterBar.tsx`：即时搜索、5★/置顶筛选、语种/标签筛选、5 种排序
- `src/components/SongList.tsx`：16:10 真实 B站封面预览图（默认点击进入后台听歌）、`听歌中/已暂停` 与 `看视频` 按钮、星级评分、心得备注（配 `emoticon_surprise.webp` / `emoticon_oops.webp`）
- `src/components/BiliPlayerDock.tsx`：三态统一播放器（`audio` 底部听歌条 / `mini` 右下角小窗 / `modal` 大窗视频）
- `src/components/SongFormModal.tsx` / `DataManagerModal.tsx` / `Toast.tsx`

## 4. `/api/bili-audio` 三端代理接口约定
修改代理逻辑时请**同时同步** `vite.config.ts`、`functions/api/bili-audio.ts`、`api/bili-audio.ts`：
- `?bvid=BV...&type=cover`：代理 B站官方封面图（`image/webp`，12h 内存缓存），失败时前端自动兜底 `./mit3uri.webp`。
- `?bvid=BV...&page=N&type=video&qn=64|16`：代理 B站未登录公开 MP4 直链（`720P` / `360P`，`video/mp4`，支持 `Range` 206 拖拽，20m 内存缓存 + 备用地址重试）。
- `?bvid=BV...&page=N`：代理 B站 DASH 音频流（`audio/mp4`，`Range` 206，保留备用）。
- **部署注意**：Cloudflare Pages / Vercel 支持上述代理，可直接启用原生播放；纯静态 GitHub Pages 无云函数，播放器会自动无感回退到 B站 `iframe`。

## 5. 关键实现细节与已解决的坑
1. **统一单一原生 `<video>` 实例 + 移动端纯 `<audio>` 优化**：桌面端 `audio` / `mini` / `modal` 全程复用同一个 `<video>`（仅切换 CSS，在 `audio` 模式下用 `fixed -left-[9999px] opacity-0` 而不是 `display:none`），确保切换零卡顿、音量/静音/进度/暂停 100% 同步，且支持站内 `720P / 360P` 切换和 Media Session 媒体键；移动端 `audio` 模式改用纯 `<audio>` 元素拉取 `/api/bili-audio`（DASH 音频流约 2 MB），彻底避免 vivo/夸克/UC 等国产手机浏览器劫持 `<video>` 弹出黑框视频浮窗并大幅加快加载，切换到视频视图（移动端默认 `360P` 且大窗默认收起队列）时自动续接 `currentTime`。
2. **自定义向上气泡 `<Tip>`**：替换了播放器按钮的原生 `title` 属性（避免被可爱的自定义鼠标指针遮挡）。外层卡片使用 `overflow-visible` 防止裁剪；`<Tip>` 使用受控悬停 + 点击立即收起 + 2.2s 自动隐藏（**不要再加回 `group-focus-within`**，否则点击按钮后会一直卡在屏幕上）。
3. **默认点击为「仅听歌」**：点击封面、歌名、「听歌」或「随便听听」默认进入底部 `audio` 模式；点击「看视频」切到 `modal`。`isPaused` 状态已提升至 `App.tsx`，卡片封面均衡器、右侧按钮、底部头像、分P列表动效全部同步暂停；点击已激活歌曲的封面/按钮直接切换暂停/续播，不重置分P。
4. **快捷键**：
   - `空格`：暂停 / 继续（仅原生模式）
   - `←` / `→`：**快退 / 快进 5 秒**（不切歌）
   - `Esc`：从大窗收起到底部听歌条（全屏状态下先退出全屏）
   - 双击视频画面：单击做了 **220ms 防抖延迟**（避免暂停遮罩吞掉第二下点击），再触发全屏。
5. **大窗排版**：右侧 `合集分P列表` 使用 `lg:absolute lg:inset-0` 贴合左侧视频列自然高度滚动；左侧列背景为 `bg-surface-elevated`（**不要设 `bg-black`**，否则会出现底部黑边）；展开右侧队列且分P > 6 时隐藏视频下方重复的分P标签条。
6. **分P弹窗交互**：底部 `分P` 上拉列表支持点击页面其他位置（`mousedown`）和 `Esc` 自动收起。
7. **主题层叠与对比度**：`<header>` 必须保留 `z-30`（防止毛玻璃 `backdrop-filter` 遮挡主题下拉菜单）；`Header.tsx` 社交按钮不使用受系统深色模式影响的 `dark:text-*` 类。
8. **自定义鼠标白底已清理**：`public/assets/cursor/normal.png` 原图四角是纯白不透明底，已做外边界泛洪抠图变透明，CSS 中带 `?v=2` 破缓存；另外两张（`pointer_new.png`、`text_new.png`）本身是透明底。指针路径通过 `import.meta.env.BASE_URL` 注入，兼容子路径部署。
9. **底部音乐条按钮尺寸**：`上一P` / `暂停` / `下一P` / `循环·随机` 统一为 `32×32`（`w-8 h-8`）。

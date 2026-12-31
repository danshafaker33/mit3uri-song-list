# 三理Mit3uri · 私藏精选歌单

一个轻量级、零服务器、可免费部署的 **三理Mit3uri** 个人 B站歌切/翻唱收藏站。灵感与视觉素材源自开源项目 [`mit3urifans/mit3uri-song-list`](https://github.com/mit3urifans/mit3uri-song-list)（[mit3uri.live](https://mit3uri.live/)）。

## 主要功能

- **统一原生 `<video>` 播放器（听 / 小窗 / 大窗切换零卡顿）**（零 Cookie、零服务器费用）：
  - **原生直链模式**（本机 `npm run dev`、Cloudflare Pages、Vercel 自动启用）：通过 `/api/bili-audio?type=video` 中转 B站公开 **`720P / 360P` MP4** 直链。音频、小窗、大窗共用同一个 `<video>` 实例，切换**零卡顿、零重新缓冲**，且 **0%–100% 音量滑块、静音、进度条、暂停/续播、自动连播下一P 100% 同步**；支持站内 `720P / 360P` 清晰度切换、双击全屏及系统媒体键（Media Session）。
  - **外链 `iframe` 自动兜底**（纯静态 GitHub Pages 或上游偶发拉流失败时自动切换）：无需配置任何后端即可正常收听与切 P。
- **默认后台听歌**：点击封面、歌名、「听歌」或「随便听听」直接打开底部听歌条，点击「看视频」一键展开大窗。
- **6 套三理官方主题皮肤**：星光舞台、夜空流星、梦境实验、赛博梦核、时间定格、春日物语（含对应头图、配色、表情包与去白底自定义鼠标指针）。
- **个人收藏管理**：1–5 星喜爱度、推荐语/心情备注、语种/标签/置顶筛选、随便听听、网页端可视化添加/编辑歌曲，以及一键导入/导出 `songs.json`。

## 本地运行

```bash
npm install
npm run dev
```

打开 `http://localhost:5173` 即可使用（`vite.config.ts` 已内置 `/api/bili-audio` 本地代理，无需额外启动任何服务）。

## 更新公开歌单

1. 在网页里添加/编辑歌曲，整理好你的歌单。
2. 点击顶部「数据管理」→「导出 songs.json」。
3. 用导出的文件覆盖项目中的 `src/data/defaultSongs.json` 并重新提交部署。

## 免费部署说明

项目已同时准备好三端 `/api/bili-audio` 适配：

### 1. Cloudflare Pages（推荐，国内访问较友好 & 支持原生听歌）
- 推送到 GitHub 后在 Cloudflare **Workers & Pages** 导入仓库。
- 构建命令：`npm run build`，输出目录：`dist`。
- 项目里的 `functions/api/bili-audio.ts` 会自动作为免费云函数部署。

### 2. Vercel（支持原生听歌）
- 在 Vercel 导入 GitHub 仓库，自动识别 `Vite`（`npm run build` / `dist`）。
- 项目里的 `api/bili-audio.ts` 会自动作为 Edge Function 部署。

### 3. GitHub Pages（纯静态）
- 直接部署 `dist/` 目录即可上线；无云函数时播放器会自动回退到 B站官方 `iframe` 兼容模式。

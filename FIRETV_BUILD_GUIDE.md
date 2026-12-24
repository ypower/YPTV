# OrionTV Fire TV 定制版构建说明

已基于 `orion-lib/OrionTV` 完成精简与定制，对接自建 MoonTVPlus (`https://tv.tbzc.org`)：

## 本次改动清单
- **手机扫码登录（原生适配 MoonTVPlus）**：改造 `components/LoginModal.tsx` 并新增 `/api/auth/qr/create`、`status`、`cancel` 接口封装；未预置账号密码时自动弹出登录二维码，手机扫码确认后自动获取并持久化 `auth` Cookie，无需把密码写死在 APK 里。
- **固定后端与静默登录**：新增 `constants/AppConfig.ts` 与 `.env.example`，启动自动连接 `https://tv.tbzc.org` 并使用预置账号密码登录；遇到 401 自动静默续期并重试。
- **修复鉴权与同步 Bug**：重写 `services/api.ts`，从 MoonTVPlus `/api/login` 响应体中提取 `token` 并在每次 `_fetch()` 显式附带 `Cookie: auth=<token>`，同时修复 `deleteSearchHistory` URL 编码。
- **Fire TV 中文搜索方案（扫码 + 同步历史）**：
  - 重构 `app/search.tsx`：进入搜索页即**内联展示局域网二维码**并自动启动本地 HTTP 服务，手机扫码用自带中文/语音输入法发送关键词即可搜索（彻底绕开 Fire TV 系统键盘）。
  - 实时拉取并展示 MoonTVPlus 同步的 `/api/searchhistory`（带「刷新」按钮），手机/电脑网页端搜过的内容在电视上遥控器一键点选。
  - 修复 `services/remoteControlService.ts` 手机网页内 `logger.info` 报错，并增加回车发送与成功提示。
  - 修复 `stores/remoteControlStore.ts` 丢弃消息及 `split("_")` 截断关键词的问题。
- **移除直播功能**：删除 `app/live.tsx`、`components/LivePlayer.tsx`、`components/settings/LiveStreamSection.tsx`、`services/m3u.ts` 及所有导航/设置入口；精简 `app/settings.tsx` 展示连接与登录状态。

## 打包方式一：GitHub Actions（推荐，无需本地 Android 环境）
1. 将本项目推送到你的**私有** GitHub 仓库。
2. 打开仓库 `Settings -> Secrets and variables -> Actions`：
   - **Secrets** 添加：`TV_USERNAME`、`TV_PASSWORD`
   - （可选）**Variables** 添加：`API_BASE_URL`（默认已是 `https://tv.tbzc.org`）
3. 在 `Actions` 页面选择 **Build Android TV APK (Fire TV)** -> **Run workflow**。
4. 构建完成后到 `Releases` 下载 `orionTV-firetv.<version>.apk` 并安装到 Fire TV。

## 打包方式二：本地构建
1. 复制 `.env.example` 为 `.env` 并填入你的用户名和密码。
2. 执行 `yarn install --frozen-lockfile && yarn build`。
3. 产物位于 `android/app/build/outputs/apk/release/app-release.apk`。

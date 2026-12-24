# YPTV (Fire TV / Android TV) 构建说明

基于 `orion-lib/OrionTV` 精简定制，专为 **MoonTVPlus (`https://tv.tbzc.org`)** 与 **Fire TV** 优化，视觉主题为 **大鹏金翅鸟**。

## 一、核心功能
- **固定连接自建 `https://tv.tbzc.org`**：跳过服务器地址配置弹窗。
- **手机扫码登录 + 可选预置账密**：直接适配 MoonTVPlus 原生 `/api/auth/qr/create` 与 `/api/auth/qr/status`，扫码确认即登录并同步；若配置了 `EXPO_PUBLIC_USERNAME` / `EXPO_PUBLIC_PASSWORD` 则优先静默自动登录。
- **Fire TV 中文搜索（方案一）**：进入搜索页自动启动局域网扫码输入服务并**内联展示二维码**，手机扫码即可用中文/语音输入法推送搜索；同时实时同步 MoonTVPlus `/api/searchhistory`，网页端搜过的内容在电视上一键点选。
- **修复已知 Bug**：修复 `_fetch()` 未携带 Cookie、手机扫码网页 `logger.info` 报错、`remoteControlStore` 丢消息与 `split("_")` 截断关键词、`deleteSearchHistory` URL 编码问题。
- **彻底移除直播功能**：已删除直播页面、播放器、设置项与所有导航入口。
- **品牌与图标**：全套应用图标与 TV Leanback 横幅已替换为大鹏金翅鸟定制视觉（包名 `com.yptv.app`）。

## 二、创建私有仓库 YPTV 并云端打包 APK（推荐）
1. 在 GitHub 新建一个 **Private** 仓库，命名为 `YPTV`。
2. 解压本工程后在目录内执行：
   ```bash
   git init
   git add .
   git commit -m "feat: init YPTV v1.0.0"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/YPTV.git
   git push -u origin main
   ```
3. 打开仓库 `Actions` -> 选择 **Build Android TV APK (Fire TV)** -> 点击 **Run workflow**。
   - 若使用纯手机扫码登录，无需配置任何 Secret；
   - 若想开机免扫码静默登录，在 `Settings -> Secrets and variables -> Actions` 添加 `TV_USERNAME` 和 `TV_PASSWORD`（可选 Variable `API_BASE_URL`，默认为 `https://tv.tbzc.org`）。
4. 构建完成后在 `Releases` 下载 `YPTV.1.0.0.apk` 安装到 Fire TV。

## 三、本地构建 APK
```bash
cp .env.example .env   # 可选：不填则默认走手机扫码登录
yarn install --frozen-lockfile
yarn build
```
输出路径：`android/app/build/outputs/apk/release/app-release.apk`

/**
 * 固定后端与自动登录配置（优先从 EXPO_PUBLIC_* 环境变量读取）。
 * 本地构建：复制 .env.example 为 .env 并填入账号密码。
 * GitHub Actions 构建：在仓库 Secrets 中配置 TV_USERNAME / TV_PASSWORD。
 */
export const APP_CONFIG = {
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL || "https://tv.tbzc.org").replace(/\/+$/, ""),
  username: process.env.EXPO_PUBLIC_USERNAME || "",
  password: process.env.EXPO_PUBLIC_PASSWORD || "",
  /** 锁定后端地址为自建 tv.tbzc.org，启动不弹窗要求输入 */
  lockServerUrl: true,
  /** TV 端默认开启局域网扫码输入服务 */
  remoteInputEnabled: true,
  /** 是否允许在启动时自动静默登录 */
  autoLogin: true,
} as const;

export function hasPresetCredentials(): boolean {
  return Boolean(APP_CONFIG.username && APP_CONFIG.password);
}

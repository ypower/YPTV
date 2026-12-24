/**
 * 后端地址与可选自动登录配置（全部通过 EXPO_PUBLIC_* 环境变量注入）。
 * 本地构建：复制 .env.example 为 .env 并填写（切勿提交 .env）。
 * GitHub Actions 构建：在仓库 Secrets 中配置 API_BASE_URL（必填）、TV_USERNAME/TV_PASSWORD（可选）。
 */
export const APP_CONFIG = {
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL || "").replace(/\/+$/, ""),
  username: process.env.EXPO_PUBLIC_USERNAME || "",
  password: process.env.EXPO_PUBLIC_PASSWORD || "",
  /** 若环境变量已注入地址，则锁定该地址且启动不弹手动输入窗 */
  lockServerUrl: Boolean(process.env.EXPO_PUBLIC_API_BASE_URL),
  /** TV 端默认开启局域网扫码输入服务 */
  remoteInputEnabled: true,
  /** 若配置了预置账密则在启动时自动静默登录，否则走手机扫码登录 */
  autoLogin: true,
} as const;

export function hasPresetCredentials(): boolean {
  return Boolean(APP_CONFIG.username && APP_CONFIG.password);
}

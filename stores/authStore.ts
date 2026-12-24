import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "@/services/api";
import { LoginCredentialsManager } from "@/services/storage";
import { APP_CONFIG, hasPresetCredentials } from "@/constants/AppConfig";
import { useSettingsStore, getServerConfigPromise } from "./settingsStore";
import Toast from "react-native-toast-message";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("AuthStore");

interface AuthState {
  isLoggedIn: boolean;
  isLoginModalVisible: boolean;
  showLoginModal: () => void;
  hideLoginModal: () => void;
  checkLoginStatus: (apiBaseUrl?: string) => Promise<void>;
  restoreSession: () => Promise<void>;
  logout: () => Promise<void>;
}

// 并发去重：多个请求同时 401 时只触发一次自动登录
let restorePromise: Promise<void> | null = null;

const useAuthStore = create<AuthState>((set, get) => ({
  isLoggedIn: false,
  isLoginModalVisible: false,
  showLoginModal: () => set({ isLoginModalVisible: true }),
  hideLoginModal: () => set({ isLoginModalVisible: false }),
  checkLoginStatus: async (apiBaseUrl?: string) => {
    const targetUrl = apiBaseUrl || APP_CONFIG.apiBaseUrl;
    if (!targetUrl) {
      set({ isLoggedIn: false, isLoginModalVisible: false });
      return;
    }
    try {
      let serverConfig = useSettingsStore.getState().serverConfig;
      const maxAttempts = 3;
      for (let attempt = 0; attempt < maxAttempts && !serverConfig?.StorageType; attempt++) {
        if (attempt > 0) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        if (useSettingsStore.getState().isLoadingServerConfig) {
          const pending = getServerConfigPromise();
          if (pending) {
            await pending;
          }
        } else {
          await useSettingsStore.getState().fetchServerConfig();
        }
        serverConfig = useSettingsStore.getState().serverConfig;
      }

      if (!serverConfig?.StorageType) {
        Toast.show({ type: "error", text1: "无法连接 tv.tbzc.org，请检查网络" });
        return;
      }

      const [authToken, authCookie] = await Promise.all([
        AsyncStorage.getItem("authToken"),
        AsyncStorage.getItem("authCookies"),
      ]);
      const hasSession = Boolean((authToken && authToken.trim()) || (authCookie && authCookie.trim()));

      if (!hasSession) {
        if (serverConfig.StorageType === "localstorage") {
          const loginResult = await api.login(APP_CONFIG.username || undefined, APP_CONFIG.password || undefined).catch(() => {
            set({ isLoggedIn: false, isLoginModalVisible: !hasPresetCredentials() });
            return null;
          });
          if (loginResult && loginResult.ok) {
            set({ isLoggedIn: true, isLoginModalVisible: false });
          }
        } else {
          await get().restoreSession();
        }
      } else {
        set({ isLoggedIn: true, isLoginModalVisible: false });
      }
    } catch (error) {
      logger.error("Failed to check login status:", error);
      if (error instanceof Error && error.message === "UNAUTHORIZED") {
        await get().restoreSession();
      } else {
        set({ isLoggedIn: false });
      }
    }
  },
  restoreSession: async () => {
    if (!restorePromise) {
      restorePromise = (async () => {
        const storedCreds = await LoginCredentialsManager.get();
        const creds =
          storedCreds && storedCreds.username
            ? storedCreds
            : hasPresetCredentials()
            ? { username: APP_CONFIG.username, password: APP_CONFIG.password }
            : null;

        if (!creds || !creds.username) {
          set({ isLoggedIn: false, isLoginModalVisible: true });
          return;
        }
        try {
          const result = await api.login(creds.username, creds.password);
          if (result && result.ok) {
            await LoginCredentialsManager.save(creds);
            set({ isLoggedIn: true, isLoginModalVisible: false });
          } else {
            throw new Error("UNAUTHORIZED");
          }
        } catch (error) {
          logger.warn("restoreSession auto-login failed.", error);
          await AsyncStorage.multiRemove(["authCookies", "authToken"]);
          // 若配置了固定凭据则不弹出难以输入的 TV 登录框，仅提示错误
          set({
            isLoggedIn: false,
            isLoginModalVisible: !hasPresetCredentials(),
          });
          Toast.show({
            type: "error",
            text1: "自动登录失败，请检查预置账号密码",
          });
        }
      })().finally(() => {
        restorePromise = null;
      });
    }
    return restorePromise;
  },
  logout: async () => {
    try {
      await api.logout();
      set({ isLoggedIn: false, isLoginModalVisible: !hasPresetCredentials() });
    } catch (error) {
      logger.error("Failed to logout:", error);
    }
  },
}));

// 注册会话恢复回调：API 层遇到 401 时自动重登并重试
api.setSessionRestorer(async () => {
  await useAuthStore.getState().restoreSession();
  return useAuthStore.getState().isLoggedIn;
});

export default useAuthStore;

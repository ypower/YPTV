import { create } from "zustand";
import { SettingsManager } from "@/services/storage";
import { api, ServerConfig } from "@/services/api";
import { storageConfig } from "@/services/storageConfig";
import { APP_CONFIG } from "@/constants/AppConfig";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("SettingsStore");

let serverConfigPromise: Promise<void> | null = null;

export function getServerConfigPromise(): Promise<void> | null {
  return serverConfigPromise;
}

interface SettingsState {
  apiBaseUrl: string;
  m3uUrl: string;
  remoteInputEnabled: boolean;
  videoSource: {
    enabledAll: boolean;
    sources: {
      [key: string]: boolean;
    };
  };
  isModalVisible: boolean;
  serverConfig: ServerConfig | null;
  isLoadingServerConfig: boolean;
  loadSettings: () => Promise<void>;
  fetchServerConfig: () => Promise<void>;
  setApiBaseUrl: (url: string) => void;
  setM3uUrl: (url: string) => void;
  setRemoteInputEnabled: (enabled: boolean) => void;
  saveSettings: () => Promise<void>;
  setVideoSource: (config: { enabledAll: boolean; sources: { [key: string]: boolean } }) => void;
  showModal: () => void;
  hideModal: () => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  apiBaseUrl: APP_CONFIG.apiBaseUrl,
  m3uUrl: "",
  remoteInputEnabled: APP_CONFIG.remoteInputEnabled,
  isModalVisible: false,
  serverConfig: null,
  isLoadingServerConfig: false,
  videoSource: {
    enabledAll: true,
    sources: {},
  },
  loadSettings: async () => {
    const settings = await SettingsManager.get();
    const resolvedBaseUrl = APP_CONFIG.lockServerUrl
      ? APP_CONFIG.apiBaseUrl
      : settings.apiBaseUrl || APP_CONFIG.apiBaseUrl;

    set({
      apiBaseUrl: resolvedBaseUrl,
      m3uUrl: "",
      remoteInputEnabled: settings.remoteInputEnabled ?? APP_CONFIG.remoteInputEnabled,
      videoSource: settings.videoSource || {
        enabledAll: true,
        sources: {},
      },
    });
    api.setBaseUrl(resolvedBaseUrl);
    await get().fetchServerConfig();
  },
  fetchServerConfig: () => {
    const p = (async () => {
      set({ isLoadingServerConfig: true });
      try {
        const config = await api.getServerConfig();
        if (config) {
          storageConfig.setStorageType(config.StorageType);
          set({ serverConfig: config });
        }
      } catch (error) {
        set({ serverConfig: null });
        logger.error("Failed to fetch server config:", error);
      } finally {
        set({ isLoadingServerConfig: false });
      }
    })();
    serverConfigPromise = p;
    return p;
  },
  setApiBaseUrl: (url) => set({ apiBaseUrl: APP_CONFIG.lockServerUrl ? APP_CONFIG.apiBaseUrl : url }),
  setM3uUrl: (_url) => set({ m3uUrl: "" }),
  setRemoteInputEnabled: (enabled) => set({ remoteInputEnabled: enabled }),
  setVideoSource: (config) => set({ videoSource: config }),
  saveSettings: async () => {
    const { apiBaseUrl, remoteInputEnabled, videoSource } = get();
    const currentSettings = await SettingsManager.get();
    const currentApiBaseUrl = currentSettings.apiBaseUrl;
    const processedApiBaseUrl = APP_CONFIG.lockServerUrl
      ? APP_CONFIG.apiBaseUrl
      : apiBaseUrl.trim().replace(/\/+$/, "");

    await SettingsManager.save({
      apiBaseUrl: processedApiBaseUrl,
      m3uUrl: "",
      remoteInputEnabled,
      videoSource,
    });
    if (currentApiBaseUrl !== processedApiBaseUrl) {
      await AsyncStorage.multiRemove(["authCookies", "authToken"]);
    }
    api.setBaseUrl(processedApiBaseUrl);
    set({ isModalVisible: false, apiBaseUrl: processedApiBaseUrl });
    await get().fetchServerConfig();
  },
  showModal: () => set({ isModalVisible: true }),
  hideModal: () => set({ isModalVisible: false }),
}));

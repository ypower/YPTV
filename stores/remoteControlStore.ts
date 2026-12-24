import { create } from 'zustand';
import { remoteControlService } from '@/services/remoteControlService';
import Logger from '@/utils/Logger';

const logger = Logger.withTag('RemoteControlStore');

interface RemoteControlState {
  isServerRunning: boolean;
  serverUrl: string | null;
  error: string | null;
  startServer: () => Promise<void>;
  stopServer: () => void;
  isModalVisible: boolean;
  showModal: (targetPage?: string) => void;
  hideModal: () => void;
  lastMessage: string | null;
  lastMessageId: number;
  targetPage: string | null;
  setMessage: (message: string, targetPage?: string) => void;
  clearMessage: () => void;
}

export const useRemoteControlStore = create<RemoteControlState>((set, get) => ({
  isServerRunning: false,
  serverUrl: null,
  error: null,
  isModalVisible: false,
  lastMessage: null,
  lastMessageId: 0,
  targetPage: null,

  startServer: async () => {
    if (get().isServerRunning) {
      return;
    }
    remoteControlService.init({
      onMessage: (message: string) => {
        logger.debug('Received message:', message);
        set({
          lastMessage: message,
          lastMessageId: Date.now(),
        });
      },
      onHandshake: () => {
        logger.debug('Handshake successful');
        // 保留 targetPage，仅关闭可能打开的弹窗，避免消息被丢弃
        set({ isModalVisible: false });
      },
    });
    try {
      const url = await remoteControlService.startServer();
      logger.info('Server started, URL:', url);
      set({ isServerRunning: true, serverUrl: url, error: null });
    } catch {
      const errorMessage = '扫码服务启动失败，请确认电视已连接 Wi-Fi 后重试。';
      logger.error('Failed to start server:', errorMessage);
      set({ error: errorMessage });
    }
  },

  stopServer: () => {
    if (get().isServerRunning) {
      remoteControlService.stopServer();
      set({ isServerRunning: false, serverUrl: null });
    }
  },

  showModal: (targetPage?: string) => set({ isModalVisible: true, targetPage: targetPage ?? 'search' }),
  hideModal: () => set({ isModalVisible: false }),

  setMessage: (message: string, targetPage?: string) => {
    set({
      lastMessage: message,
      lastMessageId: Date.now(),
      targetPage: targetPage ?? get().targetPage,
    });
  },

  clearMessage: () => {
    set({ lastMessage: null });
  },
}));
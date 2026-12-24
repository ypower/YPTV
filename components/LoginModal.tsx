import React, { useState, useEffect, useRef, useCallback } from "react";
import { Modal, View, StyleSheet, ActivityIndicator } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { usePathname } from "expo-router";
import Toast from "react-native-toast-message";
import { RefreshCw, Smartphone, Server } from "lucide-react-native";
import useAuthStore from "@/stores/authStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useRemoteControlStore } from "@/stores/remoteControlStore";
import useHomeStore from "@/stores/homeStore";
import { api, QrLoginSession } from "@/services/api";
import { ThemedView } from "./ThemedView";
import { ThemedText } from "./ThemedText";
import { StyledButton } from "./StyledButton";
import { Colors } from "@/constants/Colors";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("LoginModal");

const POLL_INTERVAL_MS = 2500;

function normalizeServerUrl(raw: string): string | null {
  let cleaned = raw.trim().replace(/\/+$/, "");
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) {
    const hostPart = cleaned.split("/")[0];
    const isIpOrPort = /^((\d{1,3}\.){3}\d{1,3})(:\d+)?$/.test(hostPart) || /:\d+/.test(hostPart);
    cleaned = (isIpOrPort ? "http://" : "https://") + cleaned;
  }
  if (!/^https?:\/\/[^\s/]+/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

const LoginModal = () => {
  const { isLoginModalVisible, hideLoginModal, checkLoginStatus } = useAuthStore();
  const { apiBaseUrl, setApiBaseUrl, saveSettings } = useSettingsStore();
  const {
    serverUrl: lanServerUrl,
    isServerRunning,
    startServer,
    lastMessage,
    lastMessageId,
    clearMessage,
    error: lanError,
  } = useRemoteControlStore();
  const { refreshPlayRecords } = useHomeStore();
  const pathname = usePathname();
  const isSettingsPage = pathname.includes("settings");

  const [session, setSession] = useState<QrLoginSession | null>(null);
  const [status, setStatus] = useState<string>("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const needsServerConfig = !apiBaseUrl || !apiBaseUrl.trim();

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // 第一步：如果未提供服务器地址，自动启动局域网扫码服务等待手机推送地址
  useEffect(() => {
    if (isLoginModalVisible && !isSettingsPage && needsServerConfig) {
      stopPolling();
      if (!isServerRunning) {
        startServer();
      }
    }
  }, [isLoginModalVisible, isSettingsPage, needsServerConfig, isServerRunning, startServer, stopPolling]);

  // 监听手机扫码推送的服务器地址
  useEffect(() => {
    if (!isLoginModalVisible || !needsServerConfig || !lastMessage || lastMessageId <= 0) {
      return;
    }
    const normalized = normalizeServerUrl(lastMessage);
    clearMessage();
    if (!normalized) {
      Toast.show({ type: "error", text1: "地址格式无效，请输入有效域名或 IP" });
      return;
    }
    (async () => {
      try {
        setApiBaseUrl(normalized);
        await saveSettings();
        Toast.show({ type: "success", text1: "服务器地址已保存，正在连接..." });
        await checkLoginStatus(normalized);
      } catch (err) {
        logger.error("Failed to save scanned server URL:", err);
        Toast.show({ type: "error", text1: "保存服务器地址失败" });
      }
    })();
  }, [
    isLoginModalVisible,
    needsServerConfig,
    lastMessage,
    lastMessageId,
    clearMessage,
    setApiBaseUrl,
    saveSettings,
    checkLoginStatus,
  ]);

  // 第二步：服务器地址就绪后，生成 MoonTVPlus 登录二维码并轮询
  const startQrLogin = useCallback(async () => {
    if (!apiBaseUrl) return;
    stopPolling();
    setStatus("loading");
    setErrorText(null);
    setSession(null);

    try {
      const created = await api.createQrLoginSession();
      setSession(created);
      setStatus("pending");

      pollTimerRef.current = setInterval(async () => {
        try {
          const res = await api.checkQrLoginStatus(created.token);
          if (res.status === "confirmed") {
            stopPolling();
            setStatus("confirmed");
            await checkLoginStatus(apiBaseUrl);
            await refreshPlayRecords();
            Toast.show({ type: "success", text1: "扫码登录成功，已同步播放记录" });
            hideLoginModal();
          } else if (res.status === "expired" || res.status === "cancelled") {
            stopPolling();
            setStatus(res.status);
          } else if (res.status === "scanned") {
            setStatus("scanned");
          }
        } catch (pollErr) {
          logger.warn("QR login status poll error:", pollErr);
        }
      }, POLL_INTERVAL_MS);
    } catch (err) {
      logger.error("Failed to create QR login session:", err);
      setStatus("error");
      setErrorText("无法生成登录二维码，请确认服务端地址可用且已开启扫码登录。");
    }
  }, [apiBaseUrl, stopPolling, checkLoginStatus, refreshPlayRecords, hideLoginModal]);

  useEffect(() => {
    if (isLoginModalVisible && !isSettingsPage && !needsServerConfig) {
      startQrLogin();
    } else {
      stopPolling();
    }
    return () => stopPolling();
  }, [isLoginModalVisible, isSettingsPage, needsServerConfig, startQrLogin, stopPolling]);

  const statusLabel = (() => {
    switch (status) {
      case "loading":
        return "正在生成二维码...";
      case "pending":
        return "请用手机扫码并在浏览器中确认登录";
      case "scanned":
        return "已扫码，请在手机上点击确认登录";
      case "confirmed":
        return "登录成功！正在同步...";
      case "expired":
        return "二维码已过期，请点击刷新";
      case "cancelled":
        return "已取消登录，请点击刷新重试";
      case "error":
        return errorText || "生成二维码失败";
      default:
        return "等待扫码...";
    }
  })();

  return (
    <Modal
      transparent={true}
      visible={isLoginModalVisible && !isSettingsPage}
      animationType="fade"
      onRequestClose={hideLoginModal}
    >
      <View style={styles.overlay}>
        <ThemedView style={styles.container}>
          {needsServerConfig ? (
            <>
              <View style={styles.headerRow}>
                <Server size={24} color={Colors.dark.primary} />
                <ThemedText style={styles.title}>手机扫码配置服务器</ThemedText>
              </View>
              <ThemedText style={styles.subtitle}>
                当前未预置服务端地址，请在同一 Wi-Fi 下扫码输入并发送你的自建地址
              </ThemedText>
              <View style={styles.qrBox}>
                {lanServerUrl ? (
                  <QRCode value={lanServerUrl} size={180} backgroundColor="white" color="#111" />
                ) : (
                  <View style={styles.qrPlaceholder}>
                    <ActivityIndicator size="large" color={Colors.dark.primary} />
                  </View>
                )}
              </View>
              <ThemedText style={styles.statusText}>
                {lanServerUrl ? `或手机浏览器打开：${lanServerUrl}` : lanError || "正在启动局域网扫码服务..."}
              </ThemedText>
            </>
          ) : (
            <>
              <View style={styles.headerRow}>
                <Smartphone size={24} color={Colors.dark.primary} />
                <ThemedText style={styles.title}>手机扫码登录</ThemedText>
              </View>
              <ThemedText style={styles.subtitle}>
                无需在 Fire TV 输入账号密码，登录后自动同步多端播放记录
              </ThemedText>

              <View style={styles.qrBox}>
                {session?.qrUrl && status !== "expired" && status !== "cancelled" ? (
                  <QRCode value={session.qrUrl} size={180} backgroundColor="white" color="#111" />
                ) : (
                  <View style={styles.qrPlaceholder}>
                    {status === "loading" ? (
                      <ActivityIndicator size="large" color={Colors.dark.primary} />
                    ) : (
                      <ThemedText style={styles.qrExpiredText}>
                        {status === "error" ? "生成失败" : "已失效"}
                      </ThemedText>
                    )}
                  </View>
                )}
              </View>

              <ThemedText
                style={[
                  styles.statusText,
                  status === "error" || status === "expired" ? styles.statusError : undefined,
                  status === "scanned" || status === "confirmed" ? styles.statusSuccess : undefined,
                ]}
              >
                {statusLabel}
              </ThemedText>

              <View style={styles.actions}>
                <StyledButton
                  onPress={startQrLogin}
                  style={styles.refreshButton}
                  hasTVPreferredFocus={true}
                >
                  <RefreshCw size={18} color="white" />
                  <ThemedText style={styles.buttonText}>刷新二维码</ThemedText>
                </StyledButton>
              </View>
            </>
          )}
        </ThemedView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    width: "82%",
    maxWidth: 460,
    padding: 28,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: "#1c1c1e",
    borderWidth: 1,
    borderColor: "#2c2c2e",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "white",
  },
  subtitle: {
    fontSize: 14,
    color: "#a1a1aa",
    marginBottom: 20,
    textAlign: "center",
    lineHeight: 20,
  },
  qrBox: {
    backgroundColor: "white",
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
  },
  qrPlaceholder: {
    width: 180,
    height: 180,
    justifyContent: "center",
    alignItems: "center",
  },
  qrExpiredText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "600",
  },
  statusText: {
    fontSize: 15,
    color: "#d4d4d8",
    marginBottom: 20,
    textAlign: "center",
  },
  statusError: {
    color: "#ff6b6b",
  },
  statusSuccess: {
    color: "#30d158",
  },
  actions: {
    width: "100%",
  },
  refreshButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    height: 48,
    width: "100%",
    borderRadius: 10,
  },
  buttonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
});

export default LoginModal;

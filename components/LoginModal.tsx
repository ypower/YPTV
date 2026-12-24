import React, { useState, useEffect, useRef, useCallback } from "react";
import { Modal, View, StyleSheet, ActivityIndicator } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { usePathname } from "expo-router";
import Toast from "react-native-toast-message";
import { RefreshCw, Smartphone } from "lucide-react-native";
import useAuthStore from "@/stores/authStore";
import { useSettingsStore } from "@/stores/settingsStore";
import useHomeStore from "@/stores/homeStore";
import { api, QrLoginSession } from "@/services/api";
import { ThemedView } from "./ThemedView";
import { ThemedText } from "./ThemedText";
import { StyledButton } from "./StyledButton";
import { Colors } from "@/constants/Colors";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("LoginModal");

const POLL_INTERVAL_MS = 2500;

const LoginModal = () => {
  const { isLoginModalVisible, hideLoginModal, checkLoginStatus } = useAuthStore();
  const { apiBaseUrl } = useSettingsStore();
  const { refreshPlayRecords } = useHomeStore();
  const pathname = usePathname();
  const isSettingsPage = pathname.includes("settings");

  const [session, setSession] = useState<QrLoginSession | null>(null);
  const [status, setStatus] = useState<string>("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startQrLogin = useCallback(async () => {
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
      setErrorText("无法生成登录二维码，请确认 tv.tbzc.org 服务正常且已开启扫码登录。");
    }
  }, [stopPolling, checkLoginStatus, apiBaseUrl, refreshPlayRecords, hideLoginModal]);

  useEffect(() => {
    if (isLoginModalVisible && !isSettingsPage) {
      startQrLogin();
    } else {
      stopPolling();
    }
    return () => stopPolling();
  }, [isLoginModalVisible, isSettingsPage, startQrLogin, stopPolling]);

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
          <View style={styles.headerRow}>
            <Smartphone size={24} color={Colors.dark.primary} />
            <ThemedText style={styles.title}>手机扫码登录 tv.tbzc.org</ThemedText>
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

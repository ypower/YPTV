import React, { useState, useEffect } from "react";
import { View, StyleSheet, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { StyledButton } from "@/components/StyledButton";
import { useThemeColor } from "@/hooks/useThemeColor";
import { useSettingsStore } from "@/stores/settingsStore";
import useAuthStore from "@/stores/authStore";
import { RemoteInputSection } from "@/components/settings/RemoteInputSection";
import { UpdateSection } from "@/components/settings/UpdateSection";
import { APP_CONFIG } from "@/constants/AppConfig";
import Toast from "react-native-toast-message";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { getCommonResponsiveStyles } from "@/utils/ResponsiveStyles";
import ResponsiveNavigation from "@/components/navigation/ResponsiveNavigation";
import ResponsiveHeader from "@/components/navigation/ResponsiveHeader";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

export default function SettingsScreen() {
  const { loadSettings, saveSettings, serverConfig, apiBaseUrl } = useSettingsStore();
  const { isLoggedIn, restoreSession } = useAuthStore();
  const backgroundColor = useThemeColor({}, "background");
  const insets = useSafeAreaInsets();

  const responsiveConfig = useResponsiveLayout();
  const commonStyles = getCommonResponsiveStyles(responsiveConfig);
  const { deviceType, spacing } = responsiveConfig;
  const isTV = deviceType === "tv";

  const [hasChanges, setHasChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await saveSettings();
      setHasChanges(false);
      Toast.show({ type: "success", text1: "保存成功" });
    } catch {
      Alert.alert("错误", "保存设置失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReconnect = async () => {
    setIsLoading(true);
    try {
      await loadSettings();
      await restoreSession();
      Toast.show({ type: "success", text1: "已重新同步连接状态" });
    } catch {
      Toast.show({ type: "error", text1: "重连失败，请检查网络" });
    } finally {
      setIsLoading(false);
    }
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      padding: spacing,
      paddingTop: isTV ? spacing * 2 : insets.top + spacing,
    },
    header: {
      marginBottom: spacing,
    },
    title: {
      fontSize: isTV ? 32 : 24,
      fontWeight: "bold",
      color: "white",
    },
    statusCard: {
      backgroundColor: "#1c1c1e",
      borderRadius: 12,
      padding: spacing,
      marginBottom: spacing,
      borderWidth: 1,
      borderColor: "#2c2c2e",
      gap: 8,
    },
    statusTitle: {
      fontSize: isTV ? 18 : 16,
      fontWeight: "600",
      color: "white",
      marginBottom: 4,
    },
    statusRow: {
      fontSize: isTV ? 15 : 14,
      color: "#a1a1aa",
    },
    itemWrapper: {
      marginBottom: spacing,
    },
    footer: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 12,
      paddingTop: spacing,
    },
    actionBtn: {
      minHeight: 46,
      paddingHorizontal: 20,
    },
  });

  const renderContent = () => (
    <KeyboardAwareScrollView style={{ flex: 1, backgroundColor }}>
      <ThemedView style={[commonStyles.container, styles.container]}>
        {isTV && (
          <View style={styles.header}>
            <ThemedText style={styles.title}>设置</ThemedText>
          </View>
        )}

        <View style={styles.statusCard}>
          <ThemedText style={styles.statusTitle}>自建后端连接（已锁定）</ThemedText>
          <ThemedText style={styles.statusRow}>服务器地址：{APP_CONFIG.apiBaseUrl ? "已通过环境变量配置" : apiBaseUrl ? "已通过扫码配置" : "未配置"}</ThemedText>
          <ThemedText style={styles.statusRow}>
            存储模式：{serverConfig?.StorageType || "连接中..."}
          </ThemedText>
          <ThemedText style={styles.statusRow}>
            登录状态：{isLoggedIn ? "已自动登录" : "未登录"}
          </ThemedText>
        </View>

        {deviceType !== "mobile" && (
          <View style={styles.itemWrapper}>
            <RemoteInputSection onChanged={() => setHasChanges(true)} onFocus={() => {}} />
          </View>
        )}

        {Platform.OS === "android" && (
          <View style={styles.itemWrapper}>
            <UpdateSection />
          </View>
        )}

        <View style={styles.footer}>
          <StyledButton
            text="重新连接并同步"
            onPress={handleReconnect}
            variant="default"
            disabled={isLoading}
            style={styles.actionBtn}
          />
          <StyledButton
            text={isLoading ? "保存中..." : "保存设置"}
            onPress={handleSave}
            variant="primary"
            disabled={!hasChanges || isLoading}
            style={styles.actionBtn}
          />
        </View>
      </ThemedView>
    </KeyboardAwareScrollView>
  );

  if (isTV) {
    return renderContent();
  }

  return (
    <ResponsiveNavigation>
      <ResponsiveHeader title="设置" showBackButton />
      {renderContent()}
    </ResponsiveNavigation>
  );
}

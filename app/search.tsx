import React, { useState, useEffect, useCallback } from "react";
import { View, StyleSheet, ActivityIndicator, ScrollView } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useFocusEffect } from "expo-router";
import { RefreshCw, Smartphone, Search as SearchIcon } from "lucide-react-native";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import VideoCard from "@/components/VideoCard";
import VideoLoadingAnimation from "@/components/VideoLoadingAnimation";
import { api, SearchResult } from "@/services/api";
import { SearchHistoryManager } from "@/services/storage";
import { StyledButton } from "@/components/StyledButton";
import { useRemoteControlStore } from "@/stores/remoteControlStore";
import { Colors } from "@/constants/Colors";
import CustomScrollView from "@/components/CustomScrollView";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { getCommonResponsiveStyles } from "@/utils/ResponsiveStyles";
import ResponsiveNavigation from "@/components/navigation/ResponsiveNavigation";
import ResponsiveHeader from "@/components/navigation/ResponsiveHeader";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("SearchScreen");

export default function SearchScreen() {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    isServerRunning,
    serverUrl,
    error: serverError,
    startServer,
    lastMessage,
    lastMessageId,
    clearMessage,
  } = useRemoteControlStore();

  const responsiveConfig = useResponsiveLayout();
  const commonStyles = getCommonResponsiveStyles(responsiveConfig);
  const { deviceType, spacing } = responsiveConfig;
  const isTV = deviceType === "tv";

  const loadSearchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const list = await SearchHistoryManager.get();
      setHistory(Array.isArray(list) ? list : []);
    } catch (err) {
      logger.warn("Failed to load search history:", err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // 进入搜索页时自动拉取同步的搜索历史，并自动启动局域网扫码输入服务
  useFocusEffect(
    useCallback(() => {
      loadSearchHistory();
      if (deviceType !== "mobile" && !isServerRunning) {
        startServer();
      }
    }, [loadSearchHistory, deviceType, isServerRunning, startServer])
  );

  const handleSearch = useCallback(
    async (searchText: string) => {
      const term = searchText.trim();
      if (!term) return;

      setKeyword(term);
      setLoading(true);
      setError(null);
      setResults([]);

      try {
        const response = await api.searchVideos(term);
        const list = response?.results || [];
        if (list.length > 0) {
          setResults(list);
        } else {
          setError(`没有找到「${term}」相关内容`);
        }
        // 同步写入 MoonTVPlus 搜索历史（不阻塞主流程）
        SearchHistoryManager.add(term)
          .then(() => loadSearchHistory())
          .catch((e) => logger.warn("Failed to save search history:", e));
      } catch (err) {
        setError("搜索失败，请稍后重试。");
        logger.info("Search failed:", err);
      } finally {
        setLoading(false);
      }
    },
    [loadSearchHistory]
  );

  // 监听手机扫码推送的中文关键词（无需依赖 targetPage 弹窗）
  useEffect(() => {
    if (lastMessage && lastMessageId > 0) {
      logger.debug("Received remote search keyword:", lastMessage);
      handleSearch(lastMessage);
      clearMessage();
    }
  }, [lastMessage, lastMessageId, handleSearch, clearMessage]);

  const renderItem = ({ item }: { item: SearchResult; index: number }) => (
    <VideoCard
      id={item.id.toString()}
      source={item.source}
      title={item.title}
      poster={item.poster}
      year={item.year}
      sourceName={item.source_name}
      api={api}
    />
  );

  const styles = createStyles(isTV, spacing);

  const renderSearchPanel = () => (
    <View style={styles.topPanel}>
      {/* 左侧：局域网扫码输入卡片（绕开 Fire TV 系统键盘） */}
      {deviceType !== "mobile" && (
        <View style={styles.qrCard}>
          <View style={styles.qrBox}>
            {serverUrl ? (
              <QRCode value={serverUrl} size={isTV ? 116 : 96} backgroundColor="white" color="#111" />
            ) : (
              <View style={styles.qrPlaceholder}>
                <ActivityIndicator color={Colors.dark.primary} />
              </View>
            )}
          </View>
          <View style={styles.qrInfo}>
            <View style={styles.qrTitleRow}>
              <Smartphone size={18} color={Colors.dark.primary} />
              <ThemedText style={styles.qrTitle}>手机扫码输入中文</ThemedText>
            </View>
            <ThemedText style={styles.qrDesc}>
              {serverUrl
                ? `同一 Wi-Fi 下扫码或打开：\n${serverUrl}`
                : serverError || "正在启动局域网扫码服务..."}
            </ThemedText>
            {keyword ? (
              <View style={styles.currentKeywordBadge}>
                <SearchIcon size={14} color="#fff" />
                <ThemedText style={styles.currentKeywordText} numberOfLines={1}>
                  当前搜索：{keyword}
                </ThemedText>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* 右侧：跨端同步的网页搜索历史 */}
      <View style={styles.historyCard}>
        <View style={styles.historyHeader}>
          <ThemedText style={styles.historyTitle}>同步搜索历史（网页端直达）</ThemedText>
          <StyledButton style={styles.refreshBtn} onPress={loadSearchHistory} variant="ghost">
            <RefreshCw size={16} color="white" />
            <ThemedText style={styles.refreshBtnText}>
              {loadingHistory ? "同步中" : "刷新"}
            </ThemedText>
          </StyledButton>
        </View>

        {history.length === 0 ? (
          <ThemedText style={styles.emptyHistoryText}>
            在手机或电脑打开 tv.tbzc.org 搜索后，点「刷新」即可在这里直接点击。
          </ThemedText>
        ) : (
          <ScrollView
            horizontal={false}
            contentContainerStyle={styles.historyChips}
            showsVerticalScrollIndicator={false}
          >
            {history.slice(0, 14).map((term) => (
              <StyledButton
                key={term}
                text={term}
                isSelected={keyword === term}
                onPress={() => handleSearch(term)}
                style={styles.chipButton}
                textStyle={styles.chipText}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );

  const renderContent = () => (
    <ThemedView style={[commonStyles.container, styles.container]}>
      {renderSearchPanel()}

      <View style={styles.resultsArea}>
        {loading ? (
          <VideoLoadingAnimation showProgressBar={false} />
        ) : error ? (
          <View style={[commonStyles.center, { flex: 1 }]}>
            <ThemedText style={styles.errorText}>{error}</ThemedText>
          </View>
        ) : (
          <CustomScrollView
            data={results}
            renderItem={renderItem}
            loading={loading}
            error={error}
            emptyMessage="用手机扫码发送影片名，或点击上方同步历史开始搜索"
          />
        )}
      </View>
    </ThemedView>
  );

  if (isTV) {
    return renderContent();
  }

  return (
    <ResponsiveNavigation>
      <ResponsiveHeader title="搜索" showBackButton />
      {renderContent()}
    </ResponsiveNavigation>
  );
}

const createStyles = (isTV: boolean, spacing: number) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingTop: isTV ? 32 : 12,
    },
    topPanel: {
      flexDirection: isTV ? "row" : "column",
      paddingHorizontal: spacing * 1.2,
      marginBottom: spacing,
      gap: spacing,
    },
    qrCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "#1c1c1e",
      borderRadius: 14,
      padding: spacing,
      borderWidth: 1,
      borderColor: "#2c2c2e",
      flex: isTV ? 0.44 : undefined,
    },
    qrBox: {
      backgroundColor: "white",
      padding: 8,
      borderRadius: 10,
      marginRight: spacing,
    },
    qrPlaceholder: {
      width: isTV ? 116 : 96,
      height: isTV ? 116 : 96,
      justifyContent: "center",
      alignItems: "center",
    },
    qrInfo: {
      flex: 1,
      justifyContent: "center",
    },
    qrTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 6,
    },
    qrTitle: {
      fontSize: isTV ? 20 : 16,
      fontWeight: "bold",
      color: "white",
    },
    qrDesc: {
      fontSize: isTV ? 14 : 13,
      color: "#a1a1aa",
      lineHeight: 20,
    },
    currentKeywordBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 10,
      backgroundColor: "#0a84ff",
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      alignSelf: "flex-start",
    },
    currentKeywordText: {
      fontSize: 13,
      color: "white",
      fontWeight: "600",
    },
    historyCard: {
      flex: isTV ? 0.56 : undefined,
      backgroundColor: "#1c1c1e",
      borderRadius: 14,
      padding: spacing,
      borderWidth: 1,
      borderColor: "#2c2c2e",
      maxHeight: isTV ? 170 : 160,
    },
    historyHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    historyTitle: {
      fontSize: isTV ? 18 : 15,
      fontWeight: "600",
      color: "white",
    },
    refreshBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    refreshBtnText: {
      fontSize: 13,
      color: "white",
    },
    emptyHistoryText: {
      fontSize: 13,
      color: "#8e8e93",
      lineHeight: 20,
    },
    historyChips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    chipButton: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 20,
      minHeight: 34,
    },
    chipText: {
      fontSize: isTV ? 14 : 13,
    },
    resultsArea: {
      flex: 1,
    },
    errorText: {
      color: "#ff6b6b",
      fontSize: isTV ? 18 : 15,
      textAlign: "center",
    },
  });

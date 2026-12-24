import AsyncStorage from "@react-native-async-storage/async-storage";
import { APP_CONFIG } from "@/constants/AppConfig";

const AUTH_COOKIES_KEY = "authCookies";
const AUTH_TOKEN_KEY = "authToken";

// region: --- Interface Definitions ---
export interface DoubanItem {
  title: string;
  poster: string;
  rate?: string;
}

export interface DoubanResponse {
  code: number;
  message: string;
  list: DoubanItem[];
}

export interface VideoDetail {
  id: string;
  title: string;
  poster: string;
  source: string;
  source_name: string;
  desc?: string;
  type?: string;
  year?: string;
  area?: string;
  director?: string;
  actor?: string;
  remarks?: string;
}

export interface SearchResult {
  id: number;
  title: string;
  poster: string;
  episodes: string[];
  source: string;
  source_name: string;
  class?: string;
  year: string;
  desc?: string;
  type_name?: string;
}

export interface Favorite {
  cover: string;
  title: string;
  source_name: string;
  total_episodes: number;
  search_title: string;
  year: string;
  save_time?: number;
}

export interface PlayRecord {
  title: string;
  source_name: string;
  cover: string;
  index: number;
  total_episodes: number;
  play_time: number;
  total_time: number;
  save_time: number;
  year: string;
}

export interface ApiSite {
  key: string;
  api: string;
  name: string;
  detail?: string;
}

export interface ServerConfig {
  SiteName: string;
  StorageType: "localstorage" | "redis" | string;
}

function extractAuthCookieHeader(rawCookie?: string | null, rawToken?: string | null): string | null {
  if (rawToken && rawToken.trim()) {
    return `auth=${rawToken.trim()}`;
  }
  if (!rawCookie || !rawCookie.trim()) {
    return null;
  }
  const match = rawCookie.match(/(?:^|[;,\s])auth=([^;,\s]+)/);
  if (match?.[1]) {
    return `auth=${match[1]}`;
  }
  return rawCookie.split(";")[0]?.trim() || null;
}


export interface QrLoginSession {
  token: string;
  qrUrl: string;
  expiresAt: number;
  ttl: number;
}

export interface QrLoginStatus {
  status: "pending" | "scanned" | "confirmed" | "expired" | "cancelled" | "used" | string;
  expiresAt?: number;
  cookieSaved?: boolean;
}

export class API {
  public baseURL: string = APP_CONFIG.apiBaseUrl;

  // 会话恢复回调（由 authStore 注册），401 时自动重登并重试一次
  private sessionRestorer: (() => Promise<boolean>) | null = null;

  constructor(baseURL?: string) {
    if (baseURL) {
      this.baseURL = baseURL.replace(/\/+$/, "");
    }
  }

  public setBaseUrl(url: string) {
    this.baseURL = url.replace(/\/+$/, "");
  }

  public setSessionRestorer(restorer: (() => Promise<boolean>) | null) {
    this.sessionRestorer = restorer;
  }

  private async buildHeaders(extraHeaders?: HeadersInit): Promise<Headers> {
    const headers = new Headers(extraHeaders);
    if (!headers.has("User-Agent")) {
      headers.set("User-Agent", "OrionTV-FireTV/1.0");
    }
    const [storedToken, storedCookie] = await Promise.all([
      AsyncStorage.getItem(AUTH_TOKEN_KEY),
      AsyncStorage.getItem(AUTH_COOKIES_KEY),
    ]);
    const cookieHeader = extractAuthCookieHeader(storedCookie, storedToken);
    if (cookieHeader && !headers.has("Cookie")) {
      headers.set("Cookie", cookieHeader);
    }
    return headers;
  }

  private async _fetch(url: string, options: RequestInit = {}): Promise<Response> {
    if (!this.baseURL) {
      throw new Error("API_URL_NOT_SET");
    }

    const headers = await this.buildHeaders(options.headers);
    const requestOptions: RequestInit = {
      ...options,
      headers,
      credentials: "include",
    };

    const response = await fetch(`${this.baseURL}${url}`, requestOptions);

    if (response.status === 401) {
      // 会话过期：自动重登后重新读取最新 Cookie 并重试一次（登录接口本身除外）
      if (this.sessionRestorer && !url.startsWith("/api/login")) {
        const restored = await this.sessionRestorer();
        if (restored) {
          const retryHeaders = await this.buildHeaders(options.headers);
          const retryResponse = await fetch(`${this.baseURL}${url}`, {
            ...options,
            headers: retryHeaders,
            credentials: "include",
          });
          if (retryResponse.status === 401) {
            throw new Error("UNAUTHORIZED");
          }
          if (!retryResponse.ok) {
            throw new Error(`HTTP error! status: ${retryResponse.status}`);
          }
          return retryResponse;
        }
      }
      throw new Error("UNAUTHORIZED");
    }

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response;
  }

  async login(
    username?: string | undefined,
    password?: string
  ): Promise<{ ok: boolean; token?: string }> {
    const response = await this._fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data: { ok: boolean; token?: string } = await response.json();

    // MoonTVPlus /api/login 会在 JSON 中直接返回 token，同时设置 Set-Cookie
    if (data?.token) {
      await AsyncStorage.setItem(AUTH_TOKEN_KEY, data.token);
      await AsyncStorage.setItem(AUTH_COOKIES_KEY, `auth=${data.token}`);
    } else {
      const cookies = response.headers.get("Set-Cookie");
      if (cookies) {
        await AsyncStorage.setItem(AUTH_COOKIES_KEY, cookies);
        const match = cookies.match(/(?:^|[;,\s])auth=([^;,\s]+)/);
        if (match?.[1]) {
          await AsyncStorage.setItem(AUTH_TOKEN_KEY, match[1]);
        }
      }
    }

    return data;
  }


  async createQrLoginSession(): Promise<QrLoginSession> {
    const response = await this._fetch("/api/auth/qr/create", {
      method: "POST",
    });
    return response.json();
  }

  async checkQrLoginStatus(token: string): Promise<QrLoginStatus> {
    const url = `/api/auth/qr/status?token=${encodeURIComponent(token)}`;
    const response = await this._fetch(url);
    const data: QrLoginStatus = await response.json();

    if (data?.status === "confirmed") {
      const cookies = response.headers.get("Set-Cookie");
      let saved = false;
      if (cookies) {
        await AsyncStorage.setItem(AUTH_COOKIES_KEY, cookies);
        const match = cookies.match(/(?:^|[;,\s])auth=([^;,\s]+)/);
        if (match?.[1]) {
          await AsyncStorage.setItem(AUTH_TOKEN_KEY, match[1]);
          saved = true;
        }
      }
      data.cookieSaved = saved;
    }

    return data;
  }

  async cancelQrLoginSession(token: string): Promise<void> {
    await this._fetch("/api/auth/qr/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => {});
  }

  async logout(): Promise<{ ok: boolean }> {
    const response = await this._fetch("/api/logout", {
      method: "POST",
    });
    await AsyncStorage.multiRemove([AUTH_COOKIES_KEY, AUTH_TOKEN_KEY]);
    return response.json();
  }

  async getServerConfig(): Promise<ServerConfig> {
    const response = await this._fetch("/api/server-config");
    return response.json();
  }

  async getFavorites(key?: string): Promise<Record<string, Favorite> | Favorite | null> {
    const url = key ? `/api/favorites?key=${encodeURIComponent(key)}` : "/api/favorites";
    const response = await this._fetch(url);
    return response.json();
  }

  async addFavorite(key: string, favorite: Omit<Favorite, "save_time">): Promise<{ success: boolean }> {
    const response = await this._fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, favorite }),
    });
    return response.json();
  }

  async deleteFavorite(key?: string): Promise<{ success: boolean }> {
    const url = key ? `/api/favorites?key=${encodeURIComponent(key)}` : "/api/favorites";
    const response = await this._fetch(url, { method: "DELETE" });
    return response.json();
  }

  async getPlayRecords(): Promise<Record<string, PlayRecord>> {
    const response = await this._fetch("/api/playrecords");
    return response.json();
  }

  async savePlayRecord(key: string, record: Omit<PlayRecord, "save_time">): Promise<{ success: boolean }> {
    const response = await this._fetch("/api/playrecords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, record }),
    });
    return response.json();
  }

  async deletePlayRecord(key?: string): Promise<{ success: boolean }> {
    const url = key ? `/api/playrecords?key=${encodeURIComponent(key)}` : "/api/playrecords";
    const response = await this._fetch(url, { method: "DELETE" });
    return response.json();
  }

  async getSearchHistory(): Promise<string[]> {
    const response = await this._fetch("/api/searchhistory");
    return response.json();
  }

  async addSearchHistory(keyword: string): Promise<string[]> {
    const response = await this._fetch("/api/searchhistory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword }),
    });
    return response.json();
  }

  async deleteSearchHistory(keyword?: string): Promise<{ success: boolean }> {
    const url = keyword
      ? `/api/searchhistory?keyword=${encodeURIComponent(keyword)}`
      : "/api/searchhistory";
    const response = await this._fetch(url, { method: "DELETE" });
    return response.json();
  }

  getImageProxyUrl(imageUrl: string): string {
    return `${this.baseURL}/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  }

  async getDoubanData(
    type: "movie" | "tv",
    tag: string,
    pageSize: number = 16,
    pageStart: number = 0
  ): Promise<DoubanResponse> {
    const url = `/api/douban?type=${type}&tag=${encodeURIComponent(tag)}&pageSize=${pageSize}&pageStart=${pageStart}`;
    const response = await this._fetch(url);
    return response.json();
  }

  async searchVideos(query: string): Promise<{ results: SearchResult[] }> {
    const url = `/api/search?q=${encodeURIComponent(query)}`;
    const response = await this._fetch(url);
    return response.json();
  }

  async searchVideo(query: string, resourceId: string, signal?: AbortSignal): Promise<{ results: SearchResult[] }> {
    const url = `/api/search/one?q=${encodeURIComponent(query)}&resourceId=${encodeURIComponent(resourceId)}`;
    const response = await this._fetch(url, { signal });
    const { results } = await response.json();
    return { results: results.filter((item: any) => item.title === query) };
  }

  async getResources(signal?: AbortSignal): Promise<ApiSite[]> {
    const url = `/api/search/resources`;
    const response = await this._fetch(url, { signal });
    return response.json();
  }

  async getVideoDetail(source: string, id: string): Promise<VideoDetail> {
    const url = `/api/detail?source=${source}&id=${id}`;
    const response = await this._fetch(url);
    return response.json();
  }
}

// 默认实例直接指向 APP_CONFIG.apiBaseUrl (https://tv.tbzc.org)
export let api = new API(APP_CONFIG.apiBaseUrl);

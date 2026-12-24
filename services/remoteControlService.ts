import TCPHttpServer from "./tcpHttpServer";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("RemoteControl");

const getRemotePageHTML = () => {
  return `
  <!DOCTYPE html>
  <html lang="zh-CN">
  <head>
    <title>FireTV 扫码搜索</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background-color: #121212; color: white; padding: 20px; box-sizing: border-box; }
      #container { display: flex; flex-direction: column; align-items: stretch; width: 100%; max-width: 420px; background: #1e1e20; border-radius: 16px; padding: 24px; box-shadow: 0 8px 32px rgba(0,0,0,0.4); }
      h2 { margin: 0 0 8px 0; font-size: 22px; text-align: center; color: #fff; }
      p.desc { margin: 0 0 20px 0; font-size: 14px; color: #aaa; text-align: center; }
      #text { width: 100%; padding: 14px 16px; font-size: 18px; border-radius: 10px; border: 1px solid #3a3a3c; background-color: #2c2c2e; color: white; margin-bottom: 14px; box-sizing: border-box; outline: none; }
      #text:focus { border-color: #0a84ff; }
      button { width: 100%; padding: 14px; font-size: 17px; font-weight: 600; border: none; border-radius: 10px; background-color: #0a84ff; color: white; cursor: pointer; }
      button:active { background-color: #0066cc; }
      #status { margin-top: 14px; font-size: 14px; text-align: center; min-height: 20px; color: #30d158; }
      #status.err { color: #ff453a; }
    </style>
  </head>
  <body>
    <div id="container">
      <h2>发送到电视搜索</h2>
      <p class="desc">直接用手机中文输入法或语音输入影片名</p>
      <input id="text" type="search" enterkeyhint="search" placeholder="输入影片名（或首次配置服务器地址）..." autofocus />
      <button onclick="send()">发送到电视</button>
      <div id="status"></div>
    </div>
    <script>
      const statusEl = document.getElementById("status");
      const inputEl = document.getElementById("text");

      window.addEventListener("DOMContentLoaded", () => {
        fetch("/handshake", { method: "POST" })
          .then(() => {
            statusEl.className = "";
            statusEl.textContent = "已连接电视，输入后点击发送";
          })
          .catch((err) => {
            console.error("Handshake failed:", err);
          });
      });

      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          send();
        }
      });

      function send() {
        const value = inputEl.value.trim();
        if (!value) return;
        statusEl.className = "";
        statusEl.textContent = "发送中...";
        fetch("/message", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: value, action: "search" })
        })
          .then((res) => {
            if (!res.ok) throw new Error("HTTP " + res.status);
            statusEl.className = "";
            statusEl.textContent = "已发送到电视搜索：「" + value + "」";
            inputEl.value = "";
          })
          .catch((err) => {
            console.error("Message send failed:", err);
            statusEl.className = "err";
            statusEl.textContent = "发送失败，请确认手机和电视在同一 Wi-Fi";
          });
      }
    </script>
  </body>
  </html>
  `;
};

class RemoteControlService {
  private httpServer: TCPHttpServer;
  private onMessage: (message: string) => void = () => {};
  private onHandshake: () => void = () => {};

  constructor() {
    this.httpServer = new TCPHttpServer();
    this.setupRequestHandler();
  }

  private setupRequestHandler() {
    this.httpServer.setRequestHandler((request) => {
      logger.debug("[RemoteControl] Received request:", request.method, request.url);

      try {
        if (request.method === "GET" && request.url === "/") {
          return {
            statusCode: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
            body: getRemotePageHTML(),
          };
        } else if (request.method === "POST" && request.url === "/message") {
          try {
            const parsedBody = JSON.parse(request.body || "{}");
            const message = typeof parsedBody.message === "string" ? parsedBody.message.trim() : "";
            if (message) {
              this.onMessage(message);
            }
            return {
              statusCode: 200,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "ok" }),
            };
          } catch (parseError) {
            logger.info("[RemoteControl] Failed to parse message body:", parseError);
            return {
              statusCode: 400,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ error: "Invalid JSON" }),
            };
          }
        } else if (request.method === "POST" && request.url === "/handshake") {
          this.onHandshake();
          return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "ok" }),
          };
        } else {
          return {
            statusCode: 404,
            headers: { "Content-Type": "text/plain" },
            body: "Not Found",
          };
        }
      } catch (error) {
        logger.info("[RemoteControl] Request handler error:", error);
        return {
          statusCode: 500,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ error: "Internal Server Error" }),
        };
      }
    });
  }

  public init(actions: { onMessage: (message: string) => void; onHandshake: () => void }) {
    this.onMessage = actions.onMessage;
    this.onHandshake = actions.onHandshake;
  }

  public async startServer(): Promise<string> {
    logger.debug("[RemoteControl] Attempting to start server...");

    try {
      const url = await this.httpServer.start();
      logger.debug(`[RemoteControl] Server started successfully at: ${url}`);
      return url;
    } catch (error) {
      logger.info("[RemoteControl] Failed to start server:", error);
      throw new Error(error instanceof Error ? error.message : "Failed to start server");
    }
  }

  public stopServer() {
    logger.debug("[RemoteControl] Stopping server...");
    this.httpServer.stop();
  }

  public isRunning(): boolean {
    return this.httpServer.getIsRunning();
  }
}

export const remoteControlService = new RemoteControlService();

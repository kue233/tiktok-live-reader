import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { TableRow, WsEnvelope } from "./tktypes";

function formatTime(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const App: React.FC = () => {
  const [wsStatus, setWsStatus] = useState<
    "idle" | "open" | "closed" | "error"
  >("idle");
  const [statusText, setStatusText] = useState("未连接");
  const [username, setUsername] = useState("popmart.usshop");
  const [connectedRoom, setConnectedRoom] = useState<string | null>(null);
  const [rows, setRows] = useState<TableRow[]>([]);
  const rowsRef = useRef<HTMLDivElement>(null);

  const wsRef = useRef<WebSocket | null>(null);

  const wsUrl = useMemo(() => {
    // 开发：由 Vite 代理 /ws 到 http://localhost:3000/ws
    // 生产：同域 /ws 即可
    const proto = location.protocol === "https:" ? "wss" : "ws";
    return `${proto}://${location.host}/ws`;
  }, []);

  const ensureWs = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return wsRef.current;
    }
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsStatus("open");
      setStatusText("已连接到后端（WS）");
    };

    ws.onmessage = (e) => {
      let data: WsEnvelope | null = null;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!data) return;

      if (data.type === "hello") return;

      if (data.type === "status") {
        const { phase, username, roomId, error, ts } = data;
        if (phase === "connecting") {
          setConnectedRoom(username ?? null);
          setStatusText(`正在连接直播间：${username ?? ""} ...`);
          setRows([]); // 清空旧记录
        } else if (phase === "connected") {
          setConnectedRoom(username ?? null);
          setStatusText(
            `已连接直播间：${username ?? ""}（roomId: ${roomId ?? ""}）`
          );
        } else if (phase === "disconnected") {
          setStatusText(`已断开：${connectedRoom ?? ""}`);
        } else if (phase === "error") {
          setStatusText(`连接错误：${error ?? "unknown"} @ ${formatTime(ts)}`);
        }
        return;
      }

      if (data.type === "chat") {
        const { payload, ts } = data;
        setRows((prev) => [
          ...prev,
          {
            time: formatTime(ts),
            kind: "CHAT",
            user: payload.nickname || payload.uniqueId,
            avatar: payload.avatar,
            detail: payload.comment,
          },
        ]);
      } else if (data.type === "gift") {
        const { payload, ts } = data;
        setRows((prev) => [
          ...prev,
          {
            time: formatTime(ts),
            kind: "GIFT",
            user: payload.nickname || payload.uniqueId,
            detail: `giftId=${payload.giftId}, repeat=${
              payload.repeatCount ?? 1
            }, dia=${payload.diamondCount ?? 0}`,
          },
        ]);
      } else if (data.type === "like") {
        const { payload, ts } = data;
        setRows((prev) => [
          ...prev,
          {
            time: formatTime(ts),
            kind: "LIKE",
            user: payload.nickname || payload.uniqueId,
            detail: `likeCount=${payload.likeCount}, total=${payload.totalLikeCount}`,
          },
        ]);
      } else if (data.type === "error") {
        setStatusText(`错误：${data.error}`);
      }

      // 自动滚动到底部
      const sc = rowsRef.current;
      if (sc) sc.scrollTop = sc.scrollHeight;
    };

    ws.onclose = () => {
      setWsStatus("closed");
      setStatusText("WS 断开");
    };
    ws.onerror = () => {
      setWsStatus("error");
      setStatusText("WS 出错");
    };

    return ws;
  }, [wsUrl, connectedRoom]);

  const handleConnect = useCallback(() => {
    const name = username.trim();
    if (!name) return alert("请输入直播间用户名");
    const ws = ensureWs();
    const sendConnect = () =>
      ws?.send(JSON.stringify({ action: "connect", username: name }));
    if (ws?.readyState === WebSocket.OPEN) {
      sendConnect();
    } else {
      // 简单等待 OPEN 再发送
      const timer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          clearInterval(timer);
          sendConnect();
        }
      }, 200);
      setTimeout(() => clearInterval(timer), 5000);
    }
  }, [username, ensureWs]);

  const handleDisconnect = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: "disconnect" }));
    }
  }, []);

  useEffect(() => {
    // 页面打开时建立 ws（不主动连接直播间）
    ensureWs();
    return () => {
      wsRef.current?.close();
    };
  }, [ensureWs]);

  return (
    <div className="app">
      <h1>TikTok Live WebSocket — React + TypeScript</h1>

      <div className="toolbar">
        <label htmlFor="username">直播间用户名</label>
        <input
          id="username"
          placeholder="如：popmart.usshop"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <button onClick={handleConnect}>连接 / 刷新</button>
        <button onClick={handleDisconnect}>断开</button>
        <span style={{ opacity: 0.6 }}>WS: {wsStatus}</span>
      </div>

      <div className="status">{statusText}</div>

      <div className="tableWrap">
        <div className="rows" ref={rowsRef}>
          <table>
            <thead>
              <tr>
                <th className="timeCol">时间</th>
                <th className="typeCol">类型</th>
                <th className="userCol">用户</th>
                <th>内容 / 详情</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.time}</td>
                  <td>{r.kind}</td>
                  <td>
                    {r.avatar ? (
                      <img className="avatar" src={r.avatar} alt="" />
                    ) : null}
                    {r.user}
                  </td>
                  <td>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default App;

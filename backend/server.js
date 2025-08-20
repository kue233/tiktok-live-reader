// Username of someone who is currently live
import { TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tiktokUsername = "popmart.usshop";
const PORT = 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public")); // 提供前端静态页

// 生产环境静态托管（开发阶段不需要）：
app.use(express.static(path.join(__dirname, "client", "dist")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "client", "dist", "index.html"));
});

const server = app.listen(PORT, () => {
  console.log(`HTTP server listening on http://localhost:${PORT}`);
});
const wss = new WebSocketServer({ server, path: "/ws" });

function safeSend(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

wss.on("connection", (ws) => {
  console.log("Client connected");
  clientState.set(ws, {});

  safeSend(ws, { type: "hello", msg: "connected", ts: Date.now() });

  ws.on("message", async (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
      console.log("Received data:", data);
    } catch {
      return safeSend(ws, { type: "error", error: "Invalid JSON" });
    }

    // 协议：
    // { action: "connect", username: "popmart.usshop" }
    // { action: "disconnect" }
    if (data.action === "connect") {
      const username = (data.username || "").trim();
      if (!username) {
        return safeSend(ws, { type: "error", error: "username required" });
      }
      await connectToRoom(ws, username);
    } else if (data.action === "disconnect") {
      await disconnectRoom(ws, "client-request");
    } else {
      safeSend(ws, { type: "error", error: "unknown action" });
    }
  });

  ws.on("close", async () => {
    console.log("Client disconnected");
    await disconnectRoom(ws, "ws-closed");
    clientState.delete(ws);
  });
});

async function disconnectRoom(ws, reason = "switch") {
  const state = clientState.get(ws);
  if (state?.tiktok) {
    try {
      state.tiktok.disconnect();
    } catch (e) {
      // ignore
    }
    state.tiktok = undefined;
    safeSend(ws, {
      type: "status",
      phase: "disconnected",
      reason,
      ts: Date.now(),
    });
  }
}

async function connectToRoom(ws, username) {
  // 若已有连接，先断开
  await disconnectRoom(ws, "reconnect");

  const conn = new TikTokLiveConnection(username, {
    // 可选配置示例（视网络环境而定）
    // requestOptions: { timeout: 10000 },
    // enableExtendedGiftInfo: true,
  });

  clientState.set(ws, { tiktok: conn, username });

  safeSend(ws, {
    type: "status",
    phase: "connecting",
    username,
    ts: Date.now(),
  });

  // 绑定事件
  conn.on("connected", (state) => {
    safeSend(ws, {
      type: "status",
      phase: "connected",
      username,
      roomId: state.roomId,
      ts: Date.now(),
    });
  });

  conn.on("disconnected", () => {
    safeSend(ws, {
      type: "status",
      phase: "disconnected",
      username,
      ts: Date.now(),
    });
  });

  // 聊天事件
  conn.on(WebcastEvent.CHAT, (e) => {
    safeSend(ws, {
      type: "chat",
      ts: Date.now(),
      username,
      payload: {
        userId: String(e.user?.userId ?? ""),
        uniqueId: e.user?.uniqueId ?? "",
        nickname: e.user?.nickname ?? "",
        comment: e.comment ?? "",
        avatar: e.user?.profilePictureUrl ?? "",
      },
    });
  });

  // 礼物事件
  conn.on(WebcastEvent.GIFT, (e) => {
    safeSend(ws, {
      type: "gift",
      ts: Date.now(),
      username,
      payload: {
        userId: String(e.user?.userId ?? ""),
        uniqueId: e.user?.uniqueId ?? "",
        nickname: e.user?.nickname ?? "",
        giftId: e.giftId,
        repeatCount: e.repeatCount,
        giftType: e.giftType,
        diamondCount: e.diamondCount,
      },
    });
  });

  // 点赞事件（可选）
  conn.on(WebcastEvent.LIKE, (e) => {
    safeSend(ws, {
      type: "like",
      ts: Date.now(),
      username,
      payload: {
        uniqueId: e.user?.uniqueId ?? "",
        nickname: e.user?.nickname ?? "",
        likeCount: e.likeCount,
        totalLikeCount: e.totalLikeCount,
      },
    });
  });

  // 其他有用事件可按需添加:
  // MEMBER, ROOM_USER, SOCIAL, INTRO, EMOTE, QUESTION_NEW, SUBSCRIBE, JOIN...

  try {
    const state = await conn.connect();
    // connected 事件也会触发，这里可选发一次
    safeSend(ws, {
      type: "status",
      phase: "connected",
      username,
      roomId: state.roomId,
      ts: Date.now(),
    });
  } catch (err) {
    console.error("Failed to connect:", err?.message || err);
    safeSend(ws, {
      type: "status",
      phase: "error",
      username,
      error: String(err?.message || err),
      ts: Date.now(),
    });
    await disconnectRoom(ws, "connect-error");
  }
}

// // Create a new wrapper object and pass the username
// const connection = new TikTokLiveConnection(tiktokUsername);

// // Connect to the chat (await can be used as well)
// connection
//   .connect()
//   .then((state) => {
//     console.info(`Connected to roomId ${state.roomId}`);
//   })
//   .catch((err) => {
//     console.error("Failed to connect", err);
//   });

// // Define the events that you want to handle
// // In this case we listen to chat messages (comments)
// connection.on(WebcastEvent.CHAT, (data) => {
//   console.log(
//     `${data.user.uniqueId} (userId:${data.user.uniqueId}) writes: ${data.comment}`
//   );
// });

// // And here we receive gifts sent to the streamer
// connection.on(WebcastEvent.GIFT, (data) => {
//   console.log(
//     `${data.user.uniqueId} (userId:${data.user.userId}) sends ${data.giftId}`
//   );
// });

// ...and more events described in the documentation below

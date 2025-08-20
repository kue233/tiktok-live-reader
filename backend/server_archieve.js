// const tiktokUsername = "popmart.usshop"; // 不加 @
const { WebcastPushConnection } = require("tiktok-live-connector");
const WebSocket = require("ws");
const fs = require("fs");
const path = require("path");

// ✅ 修改为你的 TikTok 用户名（不带 @）
const tiktokUsername = "1994.garden";
const tiktokLive = new WebcastPushConnection(tiktokUsername, {
  enableExtendedGiftInfo: false,
});
// ✅ 时间戳（yyyy-mm-dd_HH-MM）
const timestamp = new Date()
  .toISOString()
  .replace(/T/, "_")
  .replace(/:/g, "-")
  .split(".")[0];

// ✅ 文件名（含用户名）
const baseFilename = `chat_log_${tiktokUsername}_${timestamp}`;
const logsDir = path.join(__dirname, "logs");

// ✅ 确保 logs 目录存在
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir);
}

const csvPath = path.join(logsDir, `${baseFilename}.csv`);
const txtPath = path.join(logsDir, `${baseFilename}.txt`);

// ✅ 初始化文件
fs.writeFileSync(csvPath, "Time,Display Name,Username,Comment\n");
fs.writeFileSync(txtPath, "");

// ✅ WebSocket server
const wss = new WebSocket.Server({ port: 8081, host: "0.0.0.0" });
let sockets = [];

wss.on("connection", (ws) => {
  sockets.push(ws);
  ws.on("close", () => {
    sockets = sockets.filter((s) => s !== ws);
  });
});

tiktokLive
  .connect()
  .then((state) => {
    console.log("✅ 成功连接到直播间！Room ID:", state.roomId);
  })
  .catch((err) => {
    console.error("❌ 无法连接:", err);
  });

// ✅ 监听聊天事件
tiktokLive.on("chat", (data) => {
  const displayName = data.nickname || "";
  const userName = data.uniqueId || "";
  const comment = data.comment || "";
  const time = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const message = {
    type: "chat",
    time,
    displayName,
    userName,
    comment,
  };

  // 发送到前端
  sockets.forEach((ws) => ws.send(JSON.stringify(message)));

  // 写入 CSV 和 TXT
  const csvLine = `"${time}","${displayName}","${userName}","${comment.replace(
    /"/g,
    '""'
  )}"\n`;
  const txtLine = `[${time}] ${displayName}/${userName}: ${comment}\n`;

  fs.appendFileSync(csvPath, csvLine);
  fs.appendFileSync(txtPath, txtLine);

  console.log(txtLine.trim());
});

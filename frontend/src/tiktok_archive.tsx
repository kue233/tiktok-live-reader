import React, { useEffect, useState } from "react";
import DataTable from "react-data-table-component";

// 类型定义
type ChatItem = {
  time: string;
  displayName: string;
  userName: string;
  comment: string;
};

export default function ChatViewer() {
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [filterText, setFilterText] = useState("");
  const [blacklist, setBlacklist] = useState<string[]>([]);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [checkedRows, setCheckedRows] = useState<Set<number>>(new Set());
  const [tasks, setTasks] = useState<ChatItem[]>([]);
  const [taskIndexes, setTaskIndexes] = useState<Set<number>>(new Set());
  const [liveRoom, setLiveRoom] = useState("");

  const wsUrl = `ws://${window.location.hostname}:8081`;

  // 初始化 WebSocket
  useEffect(() => {
    const socket = new WebSocket(wsUrl);
    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "chat") {
        setChats((prev) => [...prev.slice(-200), data]);
      }
    };
    return () => socket.close();
  }, []);

  // ✅ 发送直播间用户名
  const sendLiveRoom = () => {
    if (!liveRoom.trim()) return;
    const socket = new WebSocket(wsUrl);
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "start", username: liveRoom }));
      socket.close();
    };
  };

  // ✅ 过滤 displayName 和 userName
  const filteredChats = chats.filter((c) =>
    (c.displayName + c.userName)
      .toLowerCase()
      .includes(filterText.toLowerCase())
  );

  const isBlacklisted = (comment: string) => {
    if (blacklist.length === 0 || blacklist.every((b) => b === ""))
      return false;
    return blacklist.every((b) =>
      comment.toLowerCase().includes(b.toLowerCase())
    );
  };

  const columns = [
    { name: "Time", selector: (row: ChatItem) => row.time, width: "80px" },
    {
      name: "User",
      cell: (row: ChatItem) => (
        <div>
          <div style={{ fontWeight: "bold", fontSize: "14px" }}>
            {row.displayName}
          </div>
          <div style={{ fontSize: "12px", color: "#888" }}>{row.userName}</div>
        </div>
      ),
      sortable: true,
      grow: 1.2,
    },
    {
      name: "Comment",
      cell: (row: ChatItem, index: number) => (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            width: "100%",
          }}
        >
          <button
            onClick={() => addToTasks(row, index)}
            style={{ fontSize: 12 }}
            disabled={taskIndexes.has(index)}
          >
            ➕
          </button>
          <span>{row.comment}</span>
        </div>
      ),
      grow: 2,
      wrap: true,
    },
  ];

  const addToTasks = (row: ChatItem, index: number) => {
    if (!taskIndexes.has(index)) {
      setTasks((prev) => [...prev, row]);
      setTaskIndexes((prev) => new Set(prev).add(index));
    }
  };

  const relatedChats = chats.filter((row) =>
    keywords.some((keyword) =>
      row.comment.toLowerCase().includes(keyword.toLowerCase())
    )
  );

  const handleCheck = (index: number) => {
    setCheckedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(index)) newSet.delete(index);
      else newSet.add(index);
      return newSet;
    });
  };

  return (
    <div style={{ display: "flex", padding: 20, gap: 20 }}>
      {/* ✅ 左边聊天列表 */}
      <div style={{ flex: 2 }}>
        <h2>📺 TikTok 直播聊天</h2>

        {/* 直播间输入 */}
        <div style={{ marginBottom: 10 }}>
          <input
            placeholder="输入直播间用户名"
            value={liveRoom}
            onChange={(e) => setLiveRoom(e.target.value)}
            style={{ padding: 6, width: 220 }}
          />
          <button onClick={sendLiveRoom} style={{ marginLeft: 8, padding: 6 }}>
            连接直播间
          </button>
        </div>

        {/* 过滤器 */}
        <input
          type="text"
          placeholder="筛选 Display Name 或 Username..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          style={{ marginBottom: 10, padding: 6, width: "300px" }}
        />
        <br />
        <input
          type="text"
          placeholder="Blacklist (逗号分隔)"
          onChange={(e) =>
            setBlacklist(e.target.value.split(",").map((s) => s.trim()))
          }
          style={{ marginBottom: 10, padding: 6, width: "300px" }}
        />

        <DataTable
          columns={columns}
          data={filteredChats}
          dense
          pagination
          highlightOnHover
          persistTableHead
          customStyles={{
            rows: {
              style: (row: ChatItem, index: number) => ({
                minHeight: "36px",
                backgroundColor: isBlacklisted(row.comment)
                  ? "#eee"
                  : taskIndexes.has(index)
                  ? "#fffae6"
                  : "white",
              }),
            },
            headCells: { style: { fontWeight: "bold", fontSize: "14px" } },
          }}
        />
      </div>

      {/* ✅ 右边任务表 */}
      <div style={{ flex: 1 }}>
        <h3>📋 Keyword Tasks</h3>
        <input
          type="text"
          placeholder="Keyword List (逗号分隔)"
          onChange={(e) =>
            setKeywords(e.target.value.split(",").map((s) => s.trim()))
          }
          style={{ marginBottom: 10, padding: 6, width: "300px" }}
        />
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Comment</th>
            </tr>
          </thead>
          <tbody>
            {relatedChats.map((row, idx) => (
              <tr
                key={idx}
                style={{
                  backgroundColor: checkedRows.has(idx) ? "#e0ffe0" : "white",
                }}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={checkedRows.has(idx)}
                    onChange={() => handleCheck(idx)}
                  />
                </td>
                <td>
                  <div style={{ fontWeight: "bold" }}>{row.displayName}</div>
                </td>
                <td>{row.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ✅ 手动加入的任务列表 */}
        {tasks.length > 0 && (
          <>
            <h4 style={{ marginTop: 20 }}>📝 自定义任务列表</h4>
            <ul style={{ paddingLeft: 20 }}>
              {tasks.map((item, i) => (
                <li key={i}>
                  <strong>{item.displayName}</strong>: {item.comment}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

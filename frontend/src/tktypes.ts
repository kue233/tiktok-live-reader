export type WsStatusPhase =
  | "connecting"
  | "connected"
  | "disconnected"
  | "error";

export type WsEnvelope =
  | { type: "hello"; msg: string; ts: number }
  | {
      type: "status";
      phase: WsStatusPhase;
      username?: string;
      roomId?: string;
      error?: string;
      ts: number;
    }
  | {
      type: "chat";
      ts: number;
      username: string;
      payload: {
        userId: string;
        uniqueId: string;
        nickname: string;
        comment: string;
        avatar?: string;
      };
    }
  | {
      type: "gift";
      ts: number;
      username: string;
      payload: {
        userId: string;
        uniqueId: string;
        nickname: string;
        giftId: number;
        repeatCount?: number;
        giftType?: number;
        diamondCount?: number;
      };
    }
  | {
      type: "like";
      ts: number;
      username: string;
      payload: {
        uniqueId: string;
        nickname: string;
        likeCount: number;
        totalLikeCount: number;
      };
    }
  | { type: "error"; error: string };

export type TableRow = {
  time: string;
  kind: "CHAT" | "GIFT" | "LIKE";
  user: string;
  avatar?: string;
  detail: string;
};

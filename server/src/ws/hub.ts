import type { Server as HttpServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { verifyToken } from "../auth";
import type { WsEvent } from "../../../shared/types";

interface AuthedSocket extends WebSocket {
  organizationId?: string;
  userId?: string;
  userName?: string;
  isAlive?: boolean;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;

  public attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (ws: AuthedSocket, req) => {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const token = url.searchParams.get("token");
      const auth = token ? verifyToken(token) : null;

      ws.organizationId = auth?.organizationId || "org-nexora-in";
      ws.userId = auth?.userId || "anon";
      ws.userName = auth?.name || "Guest";
      ws.isAlive = true;

      ws.on("pong", () => {
        ws.isAlive = true;
      });

      ws.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as { type?: string };
          if (msg.type === "PING") {
            ws.send(
              JSON.stringify({
                type: "HEARTBEAT_ACK",
                organizationId: ws.organizationId || "org-nexora-in",
                timestamp: new Date().toISOString(),
              } satisfies WsEvent)
            );
          }
        } catch {
          // ignore malformed messages
        }
      });

      this.broadcastPresence(ws.organizationId);

      ws.on("close", () => {
        if (ws.organizationId) this.broadcastPresence(ws.organizationId);
      });
    });

    // Heartbeat sweep every 30s
    setInterval(() => {
      if (!this.wss) return;
      this.wss.clients.forEach((client) => {
        const sock = client as AuthedSocket;
        if (sock.isAlive === false) {
          sock.terminate();
          return;
        }
        sock.isAlive = false;
        sock.ping();
      });
    }, 30000);
  }

  public broadcast(event: WsEvent): void {
    if (!this.wss) return;
    const payload = JSON.stringify(event);
    this.wss.clients.forEach((client) => {
      const sock = client as AuthedSocket;
      if (sock.readyState === WebSocket.OPEN && sock.organizationId === event.organizationId) {
        sock.send(payload);
      }
    });
  }

  public getOnlineUsers(organizationId: string): string[] {
    if (!this.wss) return [];
    const names = new Set<string>();
    this.wss.clients.forEach((client) => {
      const sock = client as AuthedSocket;
      if (sock.readyState === WebSocket.OPEN && sock.organizationId === organizationId && sock.userName) {
        names.add(sock.userName);
      }
    });
    return Array.from(names);
  }

  private broadcastPresence(organizationId: string): void {
    const users = this.getOnlineUsers(organizationId);
    this.broadcast({
      type: "PRESENCE",
      organizationId,
      data: { users, count: users.length },
      timestamp: new Date().toISOString(),
    });
  }
}

export const hub = new RealtimeHub();

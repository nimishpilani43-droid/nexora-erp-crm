import http from "node:http";
import express from "express";
import cors from "cors";
import { config } from "./config";
import { hub } from "./ws/hub";
import authRoutes from "./routes/auth";
import entityRoutes from "./routes/entities";
import workflowRoutes from "./routes/workflows";
import analyticsRoutes from "./routes/analytics";
import syncRoutes from "./routes/sync";
import governanceRoutes from "./routes/governance";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "5mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "nexora-erp-crm-api",
    dbMode: config.usePostgres ? "postgresql-prisma" : "local-persistent-json",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/sync", syncRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/workflows", workflowRoutes);
app.use("/api/governance", governanceRoutes);
app.use("/api/entities", entityRoutes);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[api] Unhandled error:", err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

const server = http.createServer(app);
hub.attach(server);

server.listen(config.port, () => {
  console.log(`Nexora ERP & CRM API running on http://localhost:${config.port} (WS: /ws)`);
});

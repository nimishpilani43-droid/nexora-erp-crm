import path from "node:path";

export const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
  jwtSecret: process.env.JWT_SECRET || "nexora-dev-secret-change-in-production-9f8e7d6c5b4a",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  usePostgres: process.env.USE_POSTGRES === "true",
  dataFile: path.resolve(process.env.DATA_FILE || path.join(__dirname, "..", "..", "data", "nexora-db.json")),
};

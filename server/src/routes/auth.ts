import { Router } from "express";
import { db } from "../db/store";
import { hashPassword, requireAuth, requirePermission, signToken, toPublicUser, verifyPassword, verifyTotp } from "../auth";
import { logAudit } from "../services/auditService";
import { v4 as uuid } from "uuid";
import type { Role, User } from "../../../shared/types";

const router = Router();

router.post("/login", (req, res) => {
  const { email, password, totpCode } = req.body as {
    email?: string;
    password?: string;
    totpCode?: string;
  };
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  const user = db.raw.users.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.active);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  if (user.mfaEnabled) {
    if (!totpCode) {
      res.status(200).json({ mfaRequired: true, email: user.email });
      return;
    }
    if (!verifyTotp(user.mfaSecret || "NEXORA", totpCode)) {
      res.status(401).json({ error: "Invalid MFA verification code (demo code: 123456)" });
      return;
    }
  }

  user.lastLoginAt = new Date().toISOString();
  db.schedulePersist();
  const org = db.raw.organizations.find((o) => o.id === user.organizationId);
  const token = signToken(user);

  logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "LOGIN",
    entityType: "users",
    entityId: user.id,
    summary: `${user.name} (${user.role}) signed in`,
  });

  res.json({ token, user: toPublicUser(user), organization: org });
});

router.get("/me", requireAuth, (req, res) => {
  const user = db.raw.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const org = db.raw.organizations.find((o) => o.id === user.organizationId);
  res.json({ user: toPublicUser(user), organization: org });
});

router.post("/mfa/toggle", requireAuth, (req, res) => {
  const user = db.raw.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  user.mfaEnabled = !user.mfaEnabled;
  if (user.mfaEnabled && !user.mfaSecret) {
    user.mfaSecret = `NEXORA-TOTP-${uuid().slice(0, 8).toUpperCase()}`;
  }
  db.schedulePersist();
  res.json({ mfaEnabled: user.mfaEnabled, user: toPublicUser(user) });
});

router.get("/users", requireAuth, (req, res) => {
  const users = db.raw.users
    .filter((u) => u.organizationId === req.auth!.organizationId)
    .map(toPublicUser);
  res.json({ items: users });
});

router.post("/users", requireAuth, requirePermission("users", "create"), (req, res) => {
  const { name, email, role, department, title, password } = req.body as {
    name?: string;
    email?: string;
    role?: Role;
    department?: string;
    title?: string;
    password?: string;
  };
  if (!name || !email || !role) {
    res.status(400).json({ error: "name, email, and role are required" });
    return;
  }
  if (db.raw.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    res.status(409).json({ error: "Email already exists" });
    return;
  }
  const colors = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6"];
  const user: User = {
    id: `usr-${uuid().slice(0, 8)}`,
    organizationId: req.auth!.organizationId,
    name,
    email,
    role,
    department: department || "General",
    title: title || role,
    avatarColor: colors[Math.floor(Math.random() * colors.length)],
    mfaEnabled: false,
    passwordHash: hashPassword(password || "password123"),
    active: true,
    createdAt: new Date().toISOString(),
  };
  db.raw.users.push(user);
  db.schedulePersist();
  logAudit({
    organizationId: req.auth!.organizationId,
    actorId: req.auth!.userId,
    actorName: req.auth!.name,
    actorRole: req.auth!.role,
    action: "CREATE",
    entityType: "users",
    entityId: user.id,
    summary: `Invited user ${user.name} (${user.role})`,
  });
  res.status(201).json({ user: toPublicUser(user) });
});

router.get("/organizations", requireAuth, (req, res) => {
  res.json({ items: db.raw.organizations });
});

router.get("/demo-accounts", (_req, res) => {
  const items = db.raw.users.map((u) => ({
    email: u.email,
    name: u.name,
    role: u.role,
    title: u.title,
    organizationId: u.organizationId,
    organizationName: db.raw.organizations.find((o) => o.id === u.organizationId)?.name || "",
  }));
  res.json({ items, demoPassword: "password123" });
});

export default router;

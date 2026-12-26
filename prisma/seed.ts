/**
 * Prisma PostgreSQL Seed Script
 * Run with: DATABASE_URL=... npx tsx prisma/seed.ts
 */
import { PrismaClient } from "@prisma/client";
import { createSeedDatabase } from "../server/src/db/seedData";

const prisma = new PrismaClient();

async function main() {
  const seed = createSeedDatabase();
  for (const org of seed.organizations) {
    await prisma.organization.upsert({
      where: { id: org.id },
      update: {},
      create: org,
    });
  }
  for (const user of seed.users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        id: user.id,
        organizationId: user.organizationId,
        email: user.email,
        name: user.name,
        role: user.role,
        department: user.department,
        title: user.title,
        avatarColor: user.avatarColor,
        mfaEnabled: user.mfaEnabled,
        mfaSecret: user.mfaSecret,
        passwordHash: user.passwordHash,
        active: user.active,
      },
    });
  }
  for (const c of seed.companies) {
    await prisma.company.upsert({ where: { id: c.id }, update: {}, create: { ...c, deletedAt: null } });
  }
  for (const ct of seed.contacts) {
    await prisma.contact.upsert({
      where: { id: ct.id },
      update: {},
      create: {
        id: ct.id,
        organizationId: ct.organizationId,
        firstName: ct.firstName,
        lastName: ct.lastName,
        email: ct.email,
        phone: ct.phone,
        title: ct.title,
        companyId: ct.companyId ?? null,
        companyName: ct.companyName,
        lifecycle: ct.lifecycle,
        leadScore: ct.leadScore,
        source: ct.source,
        ownerId: ct.ownerId,
        tags: ct.tags,
        customFields: ct.customFields,
        interactions: ct.interactions as unknown as object,
        attachments: ct.attachments as unknown as object,
        notes: ct.notes ?? null,
        version: ct.version,
      },
    });
  }
  console.log(`Seeded ${seed.organizations.length} organizations, ${seed.users.length} users, ${seed.companies.length} companies, ${seed.contacts.length} contacts.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

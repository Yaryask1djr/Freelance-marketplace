import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { FEE_POLICY_VERSION } from "../src/lib/constants";
import { calculateFeeBreakdown } from "../src/lib/money";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 10);

  // 1. Categories & Skills
  const categoriesData = [
    {
      name: "Web & Software Development",
      slug: "web-software-development",
      description: "Full-stack web applications, APIs, cloud systems, and integrations.",
    },
    {
      name: "UI/UX & Product Design",
      slug: "ui-ux-product-design",
      description: "Design systems, wireframes, interactive prototypes, and SaaS interfaces.",
    },
    {
      name: "Data & Analytics",
      slug: "data-analytics",
      description: "BI dashboards, SQL modeling, ETL pipelines, and reporting.",
    },
    {
      name: "Technical Writing & Documentation",
      slug: "technical-writing-documentation",
      description: "Developer docs, API references, product specifications, and manuals.",
    },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoriesData) {
    const created = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description },
      create: cat,
    });
    categories[cat.slug] = created.id;
  }

  const skillsData = [
    { name: "Next.js", slug: "nextjs", categorySlug: "web-software-development" },
    { name: "TypeScript", slug: "typescript", categorySlug: "web-software-development" },
    { name: "PostgreSQL", slug: "postgresql", categorySlug: "web-software-development" },
    { name: "Prisma", slug: "prisma", categorySlug: "web-software-development" },
    { name: "Node.js", slug: "nodejs", categorySlug: "web-software-development" },
    { name: "Figma", slug: "figma", categorySlug: "ui-ux-product-design" },
    { name: "Design Systems", slug: "design-systems", categorySlug: "ui-ux-product-design" },
    { name: "SQL Analytics", slug: "sql-analytics", categorySlug: "data-analytics" },
    { name: "API Documentation", slug: "api-documentation", categorySlug: "technical-writing-documentation" },
  ];

  const skills: Record<string, string> = {};
  for (const s of skillsData) {
    const created = await prisma.skill.upsert({
      where: { slug: s.slug },
      update: { name: s.name, categoryId: categories[s.categorySlug] },
      create: {
        name: s.name,
        slug: s.slug,
        categoryId: categories[s.categorySlug] ?? null,
      },
    });
    skills[s.slug] = created.id;
  }

  // 2. Users (Client, Freelancer, Dual-Role, Support, Admin)
  async function upsertUser(params: {
    email: string;
    name: string;
    roles: string[];
  }) {
    const user = await prisma.user.upsert({
      where: { email: params.email },
      update: { name: params.name, status: "ACTIVE" },
      create: {
        email: params.email,
        name: params.name,
        passwordHash,
        emailVerifiedAt: new Date(),
        status: "ACTIVE",
      },
    });

    for (const role of params.roles) {
      await prisma.userRole.upsert({
        where: { userId_role: { userId: user.id, role } },
        update: {},
        create: { userId: user.id, role },
      });
    }
    return user;
  }

  const clientUser = await upsertUser({
    email: "client@marketplace.test",
    name: "Amara Okafor",
    roles: ["CLIENT"],
  });
  const freelancerUser = await upsertUser({
    email: "freelancer@marketplace.test",
    name: "Tunde Adeyemi",
    roles: ["FREELANCER"],
  });
  const dualUser = await upsertUser({
    email: "dual@marketplace.test",
    name: "Chidi Nwosu",
    roles: ["CLIENT", "FREELANCER"],
  });
  const dataFreelancerUser = await upsertUser({
    email: "data.freelancer@marketplace.test",
    name: "Zainab Bello",
    roles: ["FREELANCER"],
  });
  const docsFreelancerUser = await upsertUser({
    email: "docs.freelancer@marketplace.test",
    name: "Kelechi Osei",
    roles: ["FREELANCER"],
  });
  const supportUser = await upsertUser({
    email: "support@marketplace.test",
    name: "Ngozi Eze",
    roles: ["SUPPORT"],
  });
  const adminUser = await upsertUser({
    email: "admin@marketplace.test",
    name: "Platform Admin",
    roles: ["ADMIN"],
  });

  // 3. Profiles
  await prisma.clientProfile.upsert({
    where: { userId: clientUser.id },
    update: {},
    create: {
      userId: clientUser.id,
      displayName: "Amara Okafor",
      organization: "Zuri Logistics Ltd",
      industry: "Logistics & Supply Chain",
      location: "Lagos, Nigeria",
      website: "https://zurilogistics.example.com",
      bio: "Hiring senior engineers and product designers for logistics workflow tooling.",
      verified: true,
    },
  });

  await prisma.clientProfile.upsert({
    where: { userId: dualUser.id },
    update: {},
    create: {
      userId: dualUser.id,
      displayName: "Chidi Nwosu Studio",
      organization: "Nwosu Digital",
      industry: "Software Consulting",
      location: "Abuja, Nigeria",
      verified: true,
    },
  });

  const freelancerProfile = await prisma.freelancerProfile.upsert({
    where: { userId: freelancerUser.id },
    update: {},
    create: {
      userId: freelancerUser.id,
      headline: "Senior Full-Stack Engineer (Next.js, TypeScript, PostgreSQL)",
      bio: "8+ years building reliable SaaS platforms, B2B procurement workflows, and payment-integrated web applications with clean architecture and comprehensive automated tests.",
      hourlyRateMinor: 3500000, // ₦35,000/hr
      currency: "NGN",
      experienceLevel: "EXPERT",
      yearsExperience: 8,
      availability: "AVAILABLE",
      location: "Lagos, Nigeria",
      languages: "English, Yoruba",
      education: "B.Sc. Computer Science, University of Lagos",
      experienceSummary: "Previously Lead Engineer at PayRoute; delivered 18+ production web platforms.",
      verified: true,
    },
  });

  const dualFreelancerProfile = await prisma.freelancerProfile.upsert({
    where: { userId: dualUser.id },
    update: {},
    create: {
      userId: dualUser.id,
      headline: "Product Designer & Design Systems Specialist",
      bio: "Designing calm, accessible SaaS interfaces, Figma component libraries, and responsive multi-role dashboards.",
      hourlyRateMinor: 2500000,
      currency: "NGN",
      experienceLevel: "INTERMEDIATE",
      yearsExperience: 5,
      availability: "LIMITED",
      location: "Abuja, Nigeria",
      languages: "English, Igbo",
      verified: true,
    },
  });

  const dataFreelancerProfile = await prisma.freelancerProfile.upsert({
    where: { userId: dataFreelancerUser.id },
    update: {},
    create: {
      userId: dataFreelancerUser.id,
      headline: "Data & Analytics Engineer (SQL, PostgreSQL, BI Dashboards)",
      bio: "Transforming operational and financial datasets into reliable SQL data models, cohort reports, and executive KPI dashboards.",
      hourlyRateMinor: 3000000,
      currency: "NGN",
      experienceLevel: "EXPERT",
      yearsExperience: 6,
      availability: "AVAILABLE",
      location: "Kano, Nigeria",
      languages: "English, Hausa",
      verified: true,
    },
  });

  const docsFreelancerProfile = await prisma.freelancerProfile.upsert({
    where: { userId: docsFreelancerUser.id },
    update: {},
    create: {
      userId: docsFreelancerUser.id,
      headline: "Senior Technical Writer & API Documentation Lead",
      bio: "Authoring developer-ready OpenAPI specs, webhook security guides, SDK tutorials, and enterprise onboarding manuals.",
      hourlyRateMinor: 2200000,
      currency: "NGN",
      experienceLevel: "EXPERT",
      yearsExperience: 7,
      availability: "AVAILABLE",
      location: "Port Harcourt, Nigeria",
      languages: "English",
      verified: true,
    },
  });

  for (const slug of ["nextjs", "typescript", "postgresql", "prisma", "nodejs"]) {
    const skillId = skills[slug];
    if (skillId) {
      await prisma.freelancerSkill.upsert({
        where: {
          freelancerProfileId_skillId: {
            freelancerProfileId: freelancerProfile.id,
            skillId,
          },
        },
        update: {},
        create: {
          freelancerProfileId: freelancerProfile.id,
          skillId,
          proficiency: "EXPERT",
        },
      });
    }
  }

  for (const slug of ["figma", "design-systems"]) {
    const skillId = skills[slug];
    if (skillId) {
      await prisma.freelancerSkill.upsert({
        where: {
          freelancerProfileId_skillId: {
            freelancerProfileId: dualFreelancerProfile.id,
            skillId,
          },
        },
        update: {},
        create: {
          freelancerProfileId: dualFreelancerProfile.id,
          skillId,
          proficiency: "EXPERT",
        },
      });
    }
  }

  for (const slug of ["sql-analytics", "postgresql", "typescript"]) {
    const skillId = skills[slug];
    if (skillId) {
      await prisma.freelancerSkill.upsert({
        where: {
          freelancerProfileId_skillId: {
            freelancerProfileId: dataFreelancerProfile.id,
            skillId,
          },
        },
        update: {},
        create: {
          freelancerProfileId: dataFreelancerProfile.id,
          skillId,
          proficiency: "EXPERT",
        },
      });
    }
  }

  for (const slug of ["api-documentation", "nextjs", "nodejs"]) {
    const skillId = skills[slug];
    if (skillId) {
      await prisma.freelancerSkill.upsert({
        where: {
          freelancerProfileId_skillId: {
            freelancerProfileId: docsFreelancerProfile.id,
            skillId,
          },
        },
        update: {},
        create: {
          freelancerProfileId: docsFreelancerProfile.id,
          skillId,
          proficiency: "EXPERT",
        },
      });
    }
  }

  // Portfolio items
  const existingPortfolio = await prisma.portfolioItem.count({
    where: { freelancerProfileId: freelancerProfile.id },
  });
  if (existingPortfolio === 0) {
    await prisma.portfolioItem.createMany({
      data: [
        {
          freelancerProfileId: freelancerProfile.id,
          title: "B2B Vendor Procurement Portal",
          summary:
            "Designed and built an end-to-end vendor tender, milestone approval, and audit-logged settlement portal handling 1,200+ active suppliers.",
          projectUrl: "https://example.com/procurement-case-study",
          isPublished: true,
        },
        {
          freelancerProfileId: freelancerProfile.id,
          title: "Real-Time Fleet Dispatch Dashboard",
          summary:
            "Built a Next.js + Socket.IO dispatch workspace with role-based permissions and offline message recovery.",
          projectUrl: "https://example.com/fleet-dispatch",
          isPublished: true,
        },
      ],
    });
  }

  // 4. Published Projects for Discovery + One Active Contract Lifecycle
  const existingProjects = await prisma.project.count();
  if (existingProjects === 0) {
    const openProject1 = await prisma.project.create({
      data: {
        clientId: clientUser.id,
        categoryId: categories["web-software-development"],
        title: "Build Fleet Tracking & Driver Settlement Portal",
        description:
          "We need an experienced Next.js and PostgreSQL engineer to build a driver settlement and trip tracking dashboard with role-based access, CSV export, and milestone-based delivery.",
        status: "PUBLISHED",
        budgetType: "FIXED",
        currency: "NGN",
        budgetMin: 120000000, // ₦1,200,000
        budgetMax: 180000000, // ₦1,800,000
        experienceLevel: "EXPERT",
        durationLabel: "1-2 months",
        skills: {
          create: [
            { skillId: skills["nextjs"]! },
            { skillId: skills["typescript"]! },
            { skillId: skills["postgresql"]! },
          ],
        },
      },
    });

    await prisma.project.create({
      data: {
        clientId: dualUser.id,
        categoryId: categories["ui-ux-product-design"],
        title: "SaaS Design System & Onboarding Redesign",
        description:
          "Looking for a detail-oriented product designer to standardize our Figma tokens, empty states, and mobile navigation drawer for our B2B analytics app.",
        status: "PUBLISHED",
        budgetType: "FIXED",
        currency: "NGN",
        budgetMin: 65000000,
        budgetMax: 90000000,
        experienceLevel: "INTERMEDIATE",
        durationLabel: "3-4 weeks",
        skills: {
          create: [
            { skillId: skills["figma"]! },
            { skillId: skills["design-systems"]! },
          ],
        },
      },
    });

    await prisma.project.create({
      data: {
        clientId: clientUser.id,
        categoryId: categories["technical-writing-documentation"],
        title: "Developer API Documentation & Webhook Integration Guide",
        description:
          "Author clear OpenAPI documentation, webhook signature verification examples, and quick-start guides for external logistics partners.",
        status: "PUBLISHED",
        budgetType: "HOURLY",
        currency: "NGN",
        budgetMin: 2000000,
        budgetMax: 3000000,
        experienceLevel: "INTERMEDIATE",
        durationLabel: "2-4 weeks",
        skills: {
          create: [{ skillId: skills["api-documentation"]! }],
        },
      },
    });

    // Seed one active contract + funded milestone + conversation + simulated payment
    const hiredProject = await prisma.project.create({
      data: {
        clientId: clientUser.id,
        categoryId: categories["web-software-development"],
        title: "Warehouse Inventory Sync Micro-Portal",
        description:
          "Synchronize regional warehouse stock counts with a clean Next.js dashboard and auditable stock-adjustment log.",
        status: "IN_PROGRESS",
        budgetType: "FIXED",
        currency: "NGN",
        budgetMin: 80000000,
        budgetMax: 100000000,
        experienceLevel: "EXPERT",
        durationLabel: "1 month",
        skills: {
          create: [
            { skillId: skills["nextjs"]! },
            { skillId: skills["prisma"]! },
          ],
        },
      },
    });

    const acceptedProposal = await prisma.proposal.create({
      data: {
        projectId: hiredProject.id,
        freelancerId: freelancerUser.id,
        coverLetter:
          "I have built two similar warehouse inventory systems using Next.js, Prisma, and PostgreSQL with strict audit trails. Happy to deliver across two clear milestones.",
        amountMinor: 90000000, // ₦900,000
        currency: "NGN",
        estimatedDays: 28,
        status: "ACCEPTED",
      },
    });

    const contract = await prisma.contract.create({
      data: {
        projectId: hiredProject.id,
        proposalId: acceptedProposal.id,
        clientId: clientUser.id,
        freelancerId: freelancerUser.id,
        title: hiredProject.title,
        termsSnapshotJson: JSON.stringify({
          projectTitle: hiredProject.title,
          agreedAmountMinor: 90000000,
          currency: "NGN",
          estimatedDays: 28,
          acceptedAt: new Date().toISOString(),
        }),
        totalAmountMinor: 90000000,
        currency: "NGN",
        status: "ACTIVE",
      },
    });

    const ms1 = await prisma.milestone.create({
      data: {
        contractId: contract.id,
        title: "Database Schema & Stock Sync API",
        description: "Implement inventory ledger tables and REST endpoints.",
        orderIndex: 1,
        amountMinor: 45000000,
        currency: "NGN",
        status: "FUNDED",
      },
    });

    await prisma.milestone.create({
      data: {
        contractId: contract.id,
        title: "Warehouse Dashboard UI & Tests",
        description: "Build responsive stock adjustment interface and integration tests.",
        orderIndex: 2,
        amountMinor: 45000000,
        currency: "NGN",
        status: "PENDING",
      },
    });

    const { platformFeeMinor, netMinor } = calculateFeeBreakdown(45000000);
    await prisma.payment.create({
      data: {
        contractId: contract.id,
        milestoneId: ms1.id,
        payerId: clientUser.id,
        payeeId: freelancerUser.id,
        amountMinor: 45000000,
        platformFeeMinor,
        netAmountMinor: netMinor,
        currency: "NGN",
        feePolicyVersion: FEE_POLICY_VERSION,
        provider: "mock",
        providerRef: "mock_pay_seed_ms1",
        idempotencyKey: "seed_checkout_ms1",
        status: "FUNDS_RECORDED",
      },
    });

    const conv = await prisma.conversation.create({
      data: {
        projectId: hiredProject.id,
        contractId: contract.id,
        title: `Contract: ${hiredProject.title}`,
        members: {
          create: [{ userId: clientUser.id }, { userId: freelancerUser.id }],
        },
      },
    });

    await prisma.message.createMany({
      data: [
        {
          conversationId: conv.id,
          senderId: clientUser.id,
          body: "Welcome aboard Tunde! Milestone 1 is funded and ready when you are.",
        },
        {
          conversationId: conv.id,
          senderId: freelancerUser.id,
          body: "Thank you Amara! I am finalizing the inventory adjustment schema today and will share the first deliverable shortly.",
        },
      ],
    });

    // Also create a sample proposal on openProject1 so client has one to review
    await prisma.proposal.create({
      data: {
        projectId: openProject1.id,
        freelancerId: freelancerUser.id,
        coverLetter:
          "I can architect the driver settlement portal with atomic ledger entries, role-based access control, and full automated test coverage.",
        amountMinor: 150000000,
        currency: "NGN",
        estimatedDays: 35,
        status: "SUBMITTED",
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminUser.id,
        action: "SEED_INITIALIZED",
        targetType: "System",
        targetId: "seed",
        metadataJson: JSON.stringify({ supportUserId: supportUser.id }),
      },
    });
  }

  // Ensure 4th published project exists for balanced 2x2 Featured Open Projects display
  const analyticsProjectTitle = "Executive Revenue & Operations Analytics Dashboard";
  const hasAnalyticsProject = await prisma.project.findFirst({
    where: { title: analyticsProjectTitle },
  });
  if (!hasAnalyticsProject) {
    await prisma.project.create({
      data: {
        clientId: dualUser.id,
        categoryId: categories["data-analytics"],
        title: analyticsProjectTitle,
        description:
          "Build an interactive SQL-backed executive dashboard tracking weekly order throughput, regional fulfillment SLAs, and automated cohort retention reports.",
        status: "PUBLISHED",
        budgetType: "FIXED",
        currency: "NGN",
        budgetMin: 75000000, // ₦750,000
        budgetMax: 110000000, // ₦1,100,000
        experienceLevel: "INTERMEDIATE",
        durationLabel: "3-5 weeks",
        skills: {
          create: [
            { skillId: skills["sql-analytics"]! },
            { skillId: skills["postgresql"]! },
          ],
        },
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

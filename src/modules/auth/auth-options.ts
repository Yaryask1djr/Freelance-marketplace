import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "./passwords";
import { enforceRateLimit } from "@/lib/rate-limit";
import { UserRoleType } from "@/lib/constants";

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        enforceRateLimit(`login:${email}`, 12, 60_000);

        const user = await prisma.user.findUnique({
          where: { email },
          include: { roles: true },
        });
        if (!user || !user.passwordHash) return null;
        if (user.status === "SUSPENDED") return null;

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          roles: user.roles.map((r) => r.role as UserRoleType),
          status: user.status,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.roles = user.roles;
        token.status = user.status;
      }
      if (token.id) {
        const latest = await prisma.user.findUnique({
          where: { id: token.id },
          select: { status: true, name: true, roles: { select: { role: true } } },
        });
        if (latest) {
          token.status = latest.status;
          token.name = latest.name;
          token.roles = latest.roles.map((r) => r.role as UserRoleType);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id;
        session.user.roles = (token.roles ?? []) as UserRoleType[];
        session.user.status = token.status ?? "ACTIVE";
      }
      return session;
    },
  },
};

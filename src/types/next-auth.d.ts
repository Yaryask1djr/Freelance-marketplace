import type { DefaultSession } from "next-auth";
import type { UserRoleType } from "@/lib/constants";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      roles: UserRoleType[];
      status: string;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    roles: UserRoleType[];
    status: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    roles?: UserRoleType[];
    status?: string;
  }
}

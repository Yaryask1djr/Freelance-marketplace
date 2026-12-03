import { getServerSession } from "next-auth";
import { UserRoleType } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import { authOptions } from "./auth-options";

export interface SessionActor {
  id: string;
  email: string;
  name: string | null;
  roles: UserRoleType[];
  status: string;
}

export async function getOptionalActor(): Promise<SessionActor | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? null,
    roles: (session.user.roles ?? []) as UserRoleType[],
    status: session.user.status ?? "ACTIVE",
  };
}

export async function requireAuthActor(): Promise<SessionActor> {
  const actor = await getOptionalActor();
  if (!actor) {
    throw new AppError("UNAUTHENTICATED", "Authentication required.");
  }
  if (actor.status === "SUSPENDED") {
    throw new AppError("FORBIDDEN", "Your account is currently suspended.");
  }
  return actor;
}

export function hasRole(actor: SessionActor, role: UserRoleType): boolean {
  return actor.roles.includes(role);
}

export function hasAnyRole(actor: SessionActor, roles: UserRoleType[]): boolean {
  return roles.some((role) => actor.roles.includes(role));
}

export function requireRole(actor: SessionActor, roles: UserRoleType[]): void {
  if (!hasAnyRole(actor, roles)) {
    throw new AppError(
      "FORBIDDEN",
      `Required role (${roles.join(" or ")}) is missing for this operation.`
    );
  }
}

export function requireStaff(actor: SessionActor): void {
  requireRole(actor, ["ADMIN", "SUPPORT"]);
}

export function requireAdmin(actor: SessionActor): void {
  requireRole(actor, ["ADMIN"]);
}

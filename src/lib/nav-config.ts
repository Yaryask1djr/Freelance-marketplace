import { NavItem } from "@/components/layout/WorkspaceShell";

export const FREELANCER_NAV: NavItem[] = [
  { href: "/freelancer", label: "Overview" },
  { href: "/projects", label: "Find Projects" },
  { href: "/freelancer/saved", label: "Saved Projects" },
  { href: "/freelancer/proposals", label: "My Proposals" },
  { href: "/contracts", label: "Contracts" },
  { href: "/messages", label: "Messages" },
  { href: "/freelancer/earnings", label: "Earnings" },
  { href: "/freelancer/portfolio", label: "Portfolio" },
  { href: "/settings", label: "Settings" },
];

export const CLIENT_NAV: NavItem[] = [
  { href: "/client", label: "Overview" },
  { href: "/client/projects/new", label: "Post a Project" },
  { href: "/contracts", label: "Contracts" },
  { href: "/messages", label: "Messages" },
  { href: "/client/payments", label: "Payments" },
  { href: "/freelancers", label: "Find Talent" },
  { href: "/settings", label: "Settings" },
];

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview & Operations" },
  { href: "/contracts", label: "Contracts" },
  { href: "/notifications", label: "Notifications" },
];

import Link from "next/link";
import { AccountMenu } from "./account-menu";
import { signOut } from "@/auth";
import { TalentLensMark } from "@/components/talentlens-mark";

export function AppHeader({ user }: { user?: { name: string | null; email: string } }) {
  const name = user?.name?.trim() || "Recruiter";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link className="identity" href={user ? "/jobs" : "/"}>
          <TalentLensMark size={28} />
          TalentLens
        </Link>
        {user ? (
          <div className="app-account">
            <AccountMenu name={name} initials={initials} signOutAction={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }} />
          </div>
        ) : (
          <Link className="app-header-link app-account" href="/login" aria-current="page">Sign in</Link>
        )}
      </div>
    </header>
  );
}

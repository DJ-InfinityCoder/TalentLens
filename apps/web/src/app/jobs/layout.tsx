import { AppHeader } from "@/components/app-header";
import { currentUser } from "@/lib/access";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  return (
    <div className="desk">
      <AppHeader user={user} />
      <main className="desk-main">{children}</main>
    </div>
  );
}

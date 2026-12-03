import { redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { getCurrentActor } from "@/lib/auth-guard";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/masuk?next=%2Fadmin%2Fpesanan");
  }
  if (actor.role !== "ADMIN") {
    redirect("/akun/pesanan");
  }

  return (
    <div className="min-h-[80vh] bg-[var(--beige)]/40">
      <AdminNav />
      {children}
    </div>
  );
}

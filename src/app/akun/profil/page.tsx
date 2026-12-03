import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProfileClient } from "@/components/ProfileClient";
import { getCurrentActor } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AkunProfilPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/masuk?next=%2Fakun%2Fprofil");
  }

  const [user, zones] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        defaultFragrance: true,
        defaultCareNote: true,
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          include: { zone: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.serviceZone.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="bg-[var(--beige)]/45 py-10 sm:py-14 min-h-[75vh]">
      <div className="max-w-[920px] mx-auto px-5 space-y-6">
        <Link
          href="/akun/pesanan"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--navy)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Pesanan Saya
        </Link>
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--navy)]">
            Profil & Alamat Pelanggan
          </h1>
          <p className="text-sm text-[var(--navy)] mt-1">{user.email}</p>
        </div>
        <ProfileClient user={user} zones={zones} />
      </div>
    </div>
  );
}

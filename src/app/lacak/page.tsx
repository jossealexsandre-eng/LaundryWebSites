import { PublicTracker } from "@/components/PublicTracker";

export const dynamic = "force-dynamic";

export default async function LacakPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div className="bg-[var(--beige)]/50 py-12 sm:py-16 min-h-[60vh]">
      <div className="max-w-[760px] mx-auto px-5 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            Pelacakan QR Nota
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[var(--navy)]">
            Lacak Status Pesanan
          </h1>
          <p className="text-base text-[var(--navy)]">
            Pindai QR nota atau masukkan token untuk cek status cucian.
          </p>
        </div>

        <PublicTracker initialToken={token} />
      </div>
    </div>
  );
}

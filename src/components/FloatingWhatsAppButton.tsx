"use client";

import { usePathname } from "next/navigation";

interface FloatingWhatsAppButtonProps {
  storeName: string;
  whatsappNumber: string | null;
}

export function FloatingWhatsAppButton({
  storeName,
  whatsappNumber,
}: FloatingWhatsAppButtonProps) {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin") || pathname?.endsWith("/nota") || pathname?.endsWith("/label")) {
    return null;
  }

  const waClean = whatsappNumber?.replaceAll(/[^0-9]/g, "") || "";
  if (!waClean) return null;

  const waHref = `https://wa.me/${waClean}?text=${encodeURIComponent(
    `Halo ${storeName}, saya ingin bertanya mengenai layanan laundry.`
  )}`;

  return (
    <a
      href={waHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Hubungi ${storeName} lewat WhatsApp`}
      title="Hubungi lewat WhatsApp"
      className="no-print fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-40 inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_rgba(37,211,102,0.34)] transition-[transform,box-shadow,background-color] duration-200 ease-out hover:bg-[#20BD5A] hover:-translate-y-1 hover:shadow-[0_14px_34px_rgba(37,211,102,0.42)] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--navy)]"
    >
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className="w-7 h-7 fill-current"
      >
        <path d="M16.002 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.353.615 4.651 1.784 6.678L2.667 29.333l6.835-1.75A13.28 13.28 0 0 0 16.002 29.333c7.36 0 13.331-5.973 13.331-13.333S23.362 2.667 16.002 2.667Zm0 24.333a10.97 10.97 0 0 1-5.596-1.533l-.401-.238-4.057 1.038 1.083-3.956-.261-.416A10.945 10.945 0 0 1 5.002 16c0-6.065 4.935-11 11-11s11 4.935 11 11-4.935 11-11 11Zm6.034-8.243c-.33-.166-1.957-.966-2.26-1.076-.303-.11-.524-.165-.745.166-.22.33-.855 1.076-1.048 1.296-.193.22-.386.248-.717.083-.33-.166-1.396-.515-2.659-1.641-.983-.876-1.647-1.958-1.84-2.288-.193-.331-.021-.51.145-.675.149-.148.331-.386.496-.579.166-.193.22-.331.331-.551.11-.221.055-.414-.028-.579-.082-.166-.745-1.793-1.02-2.455-.269-.646-.542-.559-.745-.569l-.634-.011c-.221 0-.579.083-.883.414-.303.33-1.158 1.131-1.158 2.758 0 1.628 1.186 3.2 1.351 3.421.166.22 2.334 3.565 5.654 4.999.79.341 1.406.545 1.886.697.793.252 1.514.216 2.084.131.636-.095 1.957-.8 2.233-1.573.276-.772.276-1.434.193-1.572-.083-.138-.304-.221-.634-.386Z" />
      </svg>
    </a>
  );
}


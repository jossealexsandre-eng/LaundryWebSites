interface SectionWaveProps {
  /** Warna latar bagian atas (container wave) */
  topBg: string;
  /** Warna isi gelombang yang menyambung mulus ke bagian bawah */
  bottomFill: string;
  /** Variasi kurva editorial asimetris agar ritme tiap bagian tetap natural */
  variant?: "gentle" | "sweeping" | "calm" | "footer";
  /** Membalik arah horizontal kurva */
  flip?: boolean;
  /** Kelas tinggi opsional */
  className?: string;
}

const WAVE_PATHS: Record<
  NonNullable<SectionWaveProps["variant"]>,
  { main: string; ghost?: string }
> = {
  // Kurva lembut organik untuk transisi Hero -> Layanan & Perawatan -> Harga
  gentle: {
    main: "M0,56 C240,104 480,10 760,48 C1040,86 1260,64 1440,34 L1440,120 L0,120 Z",
    ghost:
      "M0,42 C290,94 530,2 810,44 C1090,86 1280,52 1440,24 L1440,120 L0,120 Z",
  },
  // Kurva mengalir tenang seperti kain untuk transisi White -> Sky Blue
  sweeping: {
    main: "M0,74 C210,18 460,8 730,52 C1000,96 1240,88 1440,36 L1440,120 L0,120 Z",
    ghost:
      "M0,60 C250,4 500,12 760,54 C1030,96 1260,72 1440,24 L1440,120 L0,120 Z",
  },
  // Kurva tenang berirama landai untuk transisi Sky Blue -> Beige
  calm: {
    main: "M0,34 C260,88 540,94 840,48 C1100,8 1290,26 1440,62 L1440,120 L0,120 Z",
    ghost:
      "M0,22 C280,78 580,82 880,40 C1120,6 1310,18 1440,52 L1440,120 L0,120 Z",
  },
  // Kurva dangkal berwibawa untuk tepi atas footer Navy
  footer: {
    main: "M0,58 C320,16 640,16 960,48 C1160,68 1320,62 1440,42 L1440,120 L0,120 Z",
  },
};

export function SectionWave({
  topBg,
  bottomFill,
  variant = "gentle",
  flip = false,
  className = "h-12 sm:h-20 lg:h-24",
}: SectionWaveProps) {
  const paths = WAVE_PATHS[variant];

  return (
    <div
      aria-hidden="true"
      className="relative w-full overflow-hidden leading-none select-none pointer-events-none"
      style={{ backgroundColor: topBg }}
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className={`block w-full -mb-px ${className} ${flip ? "-scale-x-100" : ""}`}
      >
        {paths.ghost ? (
          <path
            d={paths.ghost}
            style={{ fill: bottomFill, opacity: 0.32 }}
          />
        ) : null}
        <path d={paths.main} style={{ fill: bottomFill }} />
      </svg>
    </div>
  );
}

import React from 'react';

interface YarisCadSvgProps {
  kodeUnit: string;
  namaUnit: string;
  platNomor: string;
  isFrontWheelHighlight: boolean;
  isRearWheelHighlight: boolean;
  isMesinHighlight: boolean;
  isGardanHighlight: boolean;
}

function renderYarisAlloyWheel(cx: number, cy: number, highlighted: boolean) {
  const outerR = 46;
  const rimR = 31.5;
  const stroke = highlighted ? '#FFFFFF' : '#CBD5E1';
  const subStroke = highlighted ? '#E2E8F0' : '#64748B';
  const sw = highlighted ? 2.6 : 1.55;

  return (
    <g>
      {highlighted && (
        <circle
          cx={cx}
          cy={cy}
          r={outerR + 8}
          fill="#FFFFFF"
          fillOpacity="0.06"
          stroke="#FFFFFF"
          strokeOpacity="0.6"
          strokeWidth="2.2"
          strokeDasharray="6 4"
        />
      )}
      {/* Ban luar */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        fill="#080B11"
        stroke={stroke}
        strokeWidth={sw}
      />
      {/* Profil sidewall */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 4}
        fill="none"
        stroke={subStroke}
        strokeWidth="0.9"
        strokeDasharray="4 3"
      />
      {/* Bibir velg */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR + 2.5}
        fill="#0B0F17"
        stroke={subStroke}
        strokeWidth="1"
      />
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#111622"
        stroke={stroke}
        strokeWidth={highlighted ? 1.9 : 1.35}
      />
      {/* Cakram rem */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR - 11}
        fill="none"
        stroke="#475569"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
      {/* 5 Palang Ganda Sporty khas Yaris */}
      {[0, 72, 144, 216, 288].map((deg) => {
        const radA = ((deg - 11) * Math.PI) / 180;
        const radB = ((deg + 11) * Math.PI) / 180;
        const x1a = cx + Math.cos(radA) * 9;
        const y1a = cy + Math.sin(radA) * 9;
        const x2a = cx + Math.cos(radA - 0.06) * (rimR - 2);
        const y2a = cy + Math.sin(radA - 0.06) * (rimR - 2);

        const x1b = cx + Math.cos(radB) * 9;
        const y1b = cy + Math.sin(radB) * 9;
        const x2b = cx + Math.cos(radB + 0.06) * (rimR - 2);
        const y2b = cy + Math.sin(radB + 0.06) * (rimR - 2);

        return (
          <g key={`y-spoke-${deg}`} stroke={stroke} strokeLinecap="round">
            <line x1={x1a} y1={y1a} x2={x2a} y2={y2a} strokeWidth={highlighted ? 2.5 : 2} />
            <line x1={x1b} y1={y1b} x2={x2b} y2={y2b} strokeWidth={highlighted ? 2.5 : 2} />
            <line
              x1={x2a}
              y1={y2a}
              x2={x2b}
              y2={y2b}
              strokeWidth="0.95"
              strokeOpacity="0.55"
            />
          </g>
        );
      })}
      {/* Center cap & 4 baut roda (hatchback compact) */}
      <circle
        cx={cx}
        cy={cy}
        r="9.2"
        fill="#161D2B"
        stroke={stroke}
        strokeWidth="1.25"
      />
      {[0, 90, 180, 270].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`y-lug-${deg}`}
            cx={cx + Math.cos(rad) * 5.8}
            cy={cy + Math.sin(rad) * 5.8}
            r="1.35"
            fill={highlighted ? '#FFFFFF' : '#CBD5E1'}
          />
        );
      })}
      <circle cx={cx} cy={cy} r="2.8" fill={highlighted ? '#FFFFFF' : '#94A3B8'} />
      {/* Garis sumbu as (CAD Centerline) */}
      <line
        x1={cx}
        y1={cy - outerR - 8}
        x2={cx}
        y2={cy + outerR + 8}
        stroke="#64748B"
        strokeOpacity="0.45"
        strokeWidth="0.7"
        strokeDasharray="8 3 2 3"
      />
    </g>
  );
}

/**
 * Ilustrasi vektor SVG CAD-style: Hatchback Toyota Yaris (Side Profile)
 * 100% SVG + CSS murni — ringan di HP RAM 4GB.
 * viewBox: 0 0 920 426 | Ground: y = 328 | Front Axle: x = 271 | Rear Axle: x = 684
 */
export const YarisCadSvg: React.FC<YarisCadSvgProps> = ({
  kodeUnit,
  namaUnit,
  platNomor,
  isFrontWheelHighlight,
  isRearWheelHighlight,
  isMesinHighlight,
  isGardanHighlight,
}) => {
  const line = '#CBD5E1';
  const dimLine = '#94A3B8';
  const sub = '#64748B';
  const hi = '#FFFFFF';

  const bodyActive = isMesinHighlight || isGardanHighlight;
  const bodyStroke = bodyActive ? hi : '#E2E8F0';
  const bodySw = bodyActive ? 2.1 : 1.55;

  return (
    <g>
      <defs>
        <marker
          id="yaris-arrow-end"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0 1 L 8 4 L 0 7 Z" fill="#94A3B8" />
        </marker>
        <marker
          id="yaris-arrow-start"
          viewBox="0 0 8 8"
          refX="1"
          refY="4"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 8 1 L 0 4 L 8 7 Z" fill="#94A3B8" />
        </marker>
        <pattern
          id="yaris-ground-hatch"
          width="14"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 0 10 L 10 0"
            stroke="#94A3B8"
            strokeOpacity="0.24"
            strokeWidth="0.9"
          />
        </pattern>
      </defs>

      {/* ===== HEADER CAD TITLE BLOCK ===== */}
      <g>
        <rect
          x="18"
          y="14"
          width="318"
          height="38"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.82"
          stroke="#94A3B8"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <text
          x="28"
          y="30"
          fill="#F8FAFC"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.8"
        >
          BLUEPRINT KENDARAAN · {namaUnit.toUpperCase()}
        </text>
        <text
          x="28"
          y="44"
          fill="#94A3B8"
          fontSize="9"
          fontWeight="600"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.6"
        >
          {kodeUnit} · HATCHBACK FWD · {platNomor} · SKALA 1:50
        </text>
      </g>

      {/* Mini Callout Gril Lebar Sporty & Lampu Menyipit (Kanan Atas) */}
      <g transform="translate(744, 14)">
        <rect
          x="0"
          y="0"
          width="158"
          height="52"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.82"
          stroke="#94A3B8"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <text
          x="10"
          y="14"
          fill="#94A3B8"
          fontSize="7.6"
          fontWeight="700"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.7"
        >
          DETAIL GRIL LEBAR YARIS
        </text>
        <g transform="translate(41, 20)" stroke="#CBD5E1" strokeWidth="1" fill="none">
          {/* Wide sporty lower grille trapezoid */}
          <path d="M 16 10 L 60 10 L 68 25 L 8 25 Z" fill="#0F1520" />
          <line x1="12" y1="15" x2="64" y2="15" strokeOpacity="0.55" />
          <line x1="10" y1="20" x2="66" y2="20" strokeOpacity="0.55" />
          {/* Narrow swept headlights */}
          <path d="M -12 3 L 22 8 L 16 12 L -10 8 Z" fill="#1E293B" fillOpacity="0.65" />
          <path d="M 88 3 L 54 8 L 60 12 L 86 8 Z" fill="#1E293B" fillOpacity="0.65" />
          <circle cx="4" cy="7.5" r="1.6" fill="#E2E8F0" fillOpacity="0.7" stroke="none" />
          <circle cx="72" cy="7.5" r="1.6" fill="#E2E8F0" fillOpacity="0.7" stroke="none" />
          {/* Corner fog lamp bezels */}
          <circle cx="-4" cy="21" r="2.1" />
          <circle cx="80" cy="21" r="2.1" />
        </g>
      </g>

      {/* ===== GARIS TANAH & ARSIRAN KONSTRUKSI ===== */}
      <line
        x1="96"
        y1="328"
        x2="854"
        y2="328"
        stroke="#CBD5E1"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <rect
        x="114"
        y="328"
        width="720"
        height="9"
        fill="url(#yaris-ground-hatch)"
      />

      {/* ===== GARIS KOLONG SASIS & PENGGERAK FWD ===== */}
      <g
        stroke={isGardanHighlight ? hi : sub}
        strokeWidth={isGardanHighlight ? 2.2 : 1.3}
      >
        <line x1="210" y1="292" x2="736" y2="292" />
        <line
          x1="271"
          y1="282"
          x2="684"
          y2="282"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.4 : 1.2}
          strokeDasharray="8 4"
        />
        {/* Ujung knalpot sporty belakang */}
        <rect x="782" y="286" width="18" height="7" rx="2.5" fill="#141A26" />
      </g>

      {/* ===== BODI UTAMA TOYOTA YARIS HATCHBACK (SIDE PROFILE) ===== */}
      <g
        stroke={bodyStroke}
        strokeWidth={bodySw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Antena Shark Fin */}
        <path
          d="M 652 104 L 672 86 L 680 105 Z"
          fill="#151C28"
          stroke={bodyStroke}
          strokeWidth="1.3"
        />

        {/* Siluet Utama Hatchback Sporty Yaris */}
        <path
          d="M 132 268
             L 135 232
             Q 142 204 176 190
             Q 234 174 306 164
             Q 376 120 456 108
             Q 548 98 696 108
             L 732 126
             L 794 184
             Q 810 212 813 248
             L 808 276
             L 742 288
             A 58 58 0 0 0 626 288
             L 329 288
             A 58 58 0 0 0 213 288
             L 146 282
             Q 132 278 132 268 Z"
          fill="#0D121B"
        />

        {/* Highlight area Kap Mesin & Ruang Mesin FWD */}
        {isMesinHighlight && (
          <path
            d="M 136 266 L 138 228 Q 148 202 184 188 Q 238 174 308 164 L 322 280 L 146 278 Z"
            fill="#FFFFFF"
            fillOpacity="0.08"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}

        {/* Highlight area Transmisi / Sasis / Bodi */}
        {isGardanHighlight && (
          <rect
            x="336"
            y="192"
            width="366"
            height="92"
            rx="10"
            fill="#FFFFFF"
            fillOpacity="0.07"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}

        {/* Spoiler Belakang Sporty */}
        <path
          d="M 692 108 L 758 112 L 742 126 L 700 124 Z"
          fill="#182131"
          stroke={bodyStroke}
          strokeWidth="1.35"
        />

        {/* Wheel Arch Flare / Lekukan Fender */}
        <path
          d="M 209 288 A 62 62 0 0 1 333 288"
          fill="none"
          stroke={isFrontWheelHighlight ? hi : line}
          strokeWidth={isFrontWheelHighlight ? 3 : 2.1}
        />
        <path
          d="M 622 288 A 62 62 0 0 1 746 288"
          fill="none"
          stroke={isRearWheelHighlight ? hi : line}
          strokeWidth={isRearWheelHighlight ? 3 : 2.1}
        />

        {/* Side Skirt Sporty */}
        <path
          d="M 332 276 L 622 272 L 622 286 L 332 288 Z"
          fill="#151C28"
          stroke={line}
          strokeWidth="1.2"
        />
        <line x1="340" y1="281" x2="614" y2="278" stroke={sub} strokeWidth="0.9" />

        {/* Gril Depan Lebar (Profil Tampak Samping) */}
        <path
          d="M 134 226 L 154 226 L 150 264 L 134 264 Z"
          fill="#121824"
          stroke={isMesinHighlight ? hi : line}
          strokeWidth="1.2"
        />
        <line x1="134" y1="238" x2="152" y2="238" stroke={sub} strokeWidth="0.9" />
        <line x1="134" y1="250" x2="151" y2="250" stroke={sub} strokeWidth="0.9" />

        {/* Lampu Depan Menyipit Sporty */}
        <path
          d="M 144 206 Q 194 186 254 180 L 238 192 Q 190 202 142 214 Z"
          fill="#1C2638"
          stroke={isMesinHighlight ? hi : '#E2E8F0'}
          strokeWidth="1.25"
        />
        <line x1="150" y1="208" x2="228" y2="188" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="1" />

        {/* Intake Fog Lamp Bezel Depan */}
        <path
          d="M 164 236 L 196 232 L 192 260 L 160 262 Z"
          fill="#0A0E15"
          stroke={line}
          strokeWidth="1.05"
        />
        <circle cx="178" cy="248" r="4.8" fill="#182233" stroke={line} strokeWidth="1" />

        {/* Lip Bumper Depan */}
        <path
          d="M 134 270 L 208 272 L 208 282 L 144 280 Z"
          fill="#161D2A"
          stroke={line}
          strokeWidth="1.15"
        />

        {/* Kaca Samping Sporty Melandai (Depan & Belakang) */}
        <path
          d="M 340 166 Q 406 126 488 118 L 488 166 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.3"
        />
        <path
          d="M 502 118 L 626 122 L 664 166 L 502 166 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.3"
        />
        {/* Pilar B & C Hitam (Floating Roof Style) */}
        <rect x="488" y="118" width="14" height="48" fill="#0A0E15" stroke={sub} strokeWidth="0.9" />
        <path d="M 626 122 L 680 124 L 716 166 L 664 166 Z" fill="#0A0E15" stroke={sub} strokeWidth="0.9" />

        {/* Spion Samping Aerodinamis dengan Sein */}
        <path
          d="M 366 162 Q 380 148 402 150 L 404 166 L 370 170 Z"
          fill="#131924"
          stroke={line}
          strokeWidth="1.2"
        />
        <line x1="372" y1="162" x2="396" y2="158" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="0.9" />

        {/* Garis Pintu Aerodinamis & Handle */}
        <path d="M 358 172 L 348 274" fill="none" stroke={sub} strokeWidth="1" />
        <path d="M 498 168 L 498 272" fill="none" stroke={sub} strokeWidth="1" />
        <path d="M 642 168 L 634 216" fill="none" stroke={sub} strokeWidth="1" />

        {/* Garis Karakter Pinggang Naik Sporty */}
        <path
          d="M 254 182 Q 490 174 756 178"
          fill="none"
          stroke="#94A3B8"
          strokeOpacity="0.65"
          strokeWidth="1.1"
        />
        <path
          d="M 352 248 L 620 232"
          fill="none"
          stroke={sub}
          strokeWidth="1.1"
        />

        {/* Handle Pintu */}
        <rect x="456" y="182" width="30" height="7" rx="3" fill="#182131" stroke={line} strokeWidth="1.1" />
        <rect x="596" y="178" width="30" height="7" rx="3" fill="#182131" stroke={line} strokeWidth="1.1" />

        {/* Tutup Tangki BBM */}
        <rect x="696" y="192" width="28" height="20" rx="4" fill="#0B0F17" stroke={sub} strokeWidth="1.1" />

        {/* Lampu Belakang Menyipit (Wrap-around) */}
        <path
          d="M 728 178 L 792 174 L 798 190 L 740 192 Z"
          fill="#1D2638"
          stroke={line}
          strokeWidth="1.15"
        />

        {/* Diffuser Bumper Belakang & Reflektor */}
        <path
          d="M 762 254 L 810 244 L 806 274 L 750 282 Z"
          fill="#151C28"
          stroke={line}
          strokeWidth="1.1"
        />
        <line x1="766" y1="268" x2="800" y2="262" stroke={sub} strokeWidth="1" />
      </g>

      {/* ===== RODA DEPAN & BELAKANG (PELEK PALANG SPORTY) ===== */}
      {renderYarisAlloyWheel(271, 282, isFrontWheelHighlight)}
      {renderYarisAlloyWheel(684, 282, isRearWheelHighlight)}

      {/* ===== GARIS DIMENSI TEKNIK (CAD DIMENSION LINES) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.82"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Total (Kiri): ± 1.500 mm */}
        <line x1="64" y1="88" x2="656" y2="88" strokeOpacity="0.28" strokeDasharray="4 4" />
        <line x1="64" y1="328" x2="108" y2="328" strokeOpacity="0.45" />
        <line
          x1="74"
          y1="92"
          x2="74"
          y2="324"
          markerStart="url(#yaris-arrow-start)"
          markerEnd="url(#yaris-arrow-end)"
        />
        <rect x="34" y="172" width="76" height="72" fill="#06080C" stroke="none" opacity="0.9" />
        <text
          x="64"
          y="208"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 64 208)"
        >
          ± 1.500 mm
        </text>
        <text
          x="78"
          y="208"
          textAnchor="middle"
          fontSize="8.5"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 78 208)"
        >
          (Tinggi Total)
        </text>

        {/* Garis Ekstensi Vertikal Bawah */}
        <line x1="132" y1="274" x2="132" y2="412" strokeOpacity="0.4" />
        <line x1="271" y1="328" x2="271" y2="376" strokeOpacity="0.4" />
        <line x1="684" y1="328" x2="684" y2="376" strokeOpacity="0.4" />
        <line x1="813" y1="274" x2="813" y2="412" strokeOpacity="0.4" />

        {/* 2. Overhang Depan: ± 855 mm */}
        <line
          x1="135"
          y1="362"
          x2="268"
          y2="362"
          markerStart="url(#yaris-arrow-start)"
          markerEnd="url(#yaris-arrow-end)"
        />
        <rect x="155" y="351" width="94" height="24" fill="#06080C" stroke="none" />
        <text x="202" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 855 mm
        </text>
        <text x="202" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Depan)
        </text>

        {/* 3. Wheelbase: ± 2.550 mm */}
        <line
          x1="274"
          y1="362"
          x2="681"
          y2="362"
          markerStart="url(#yaris-arrow-start)"
          markerEnd="url(#yaris-arrow-end)"
        />
        <rect x="428" y="351" width="98" height="24" fill="#06080C" stroke="none" />
        <text x="477" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 2.550 mm
        </text>
        <text x="477" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        {/* 4. Overhang Belakang: ± 795 mm */}
        <line
          x1="687"
          y1="362"
          x2="810"
          y2="362"
          markerStart="url(#yaris-arrow-start)"
          markerEnd="url(#yaris-arrow-end)"
        />
        <rect x="700" y="351" width="98" height="24" fill="#06080C" stroke="none" />
        <text x="749" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 795 mm
        </text>
        <text x="749" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Belakang)
        </text>

        {/* 5. Panjang Total: ± 4.200 mm */}
        <line
          x1="135"
          y1="398"
          x2="810"
          y2="398"
          markerStart="url(#yaris-arrow-start)"
          markerEnd="url(#yaris-arrow-end)"
        />
        <rect x="404" y="388" width="136" height="28" fill="#06080C" stroke="none" />
        <text x="472" y="401" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none">
          ± 4.200 mm
        </text>
        <text x="472" y="413" textAnchor="middle" fontSize="8.5" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

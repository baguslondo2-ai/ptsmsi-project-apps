import React from 'react';

interface GranmaxCadSvgProps {
  kodeUnit: string;
  namaUnit: string;
  platNomor: string;
  isFrontWheelHighlight: boolean;
  isRearWheelHighlight: boolean;
  isMesinHighlight: boolean;
  isGardanHighlight: boolean;
}

function renderGranmaxAlloyWheel(cx: number, cy: number, highlighted: boolean) {
  const outerR = 45;
  const rimR = 29;
  const stroke = highlighted ? '#FFFFFF' : '#E2E8F0';
  const subStroke = highlighted ? '#F8FAFC' : '#64748B';
  const sw = highlighted ? 2.6 : 1.65;

  return (
    <g>
      {highlighted && (
        <circle
          cx={cx}
          cy={cy}
          r={outerR + 8}
          fill="#FFFFFF"
          fillOpacity="0.07"
          stroke="#FFFFFF"
          strokeOpacity="0.68"
          strokeWidth="2.3"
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
      {/* Garis profil sidewall */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 5}
        fill="none"
        stroke={subStroke}
        strokeWidth="0.95"
        strokeDasharray="5 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={rimR + 2.5}
        fill="#0B0F17"
        stroke={subStroke}
        strokeWidth="1"
      />
      {/* Velg alloy 6-spoke khas Gran Max blueprint */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#111622"
        stroke={stroke}
        strokeWidth={highlighted ? 2 : 1.4}
      />
      <circle
        cx={cx}
        cy={cy}
        r={rimR - 9}
        fill="none"
        stroke="#475569"
        strokeOpacity="0.55"
        strokeWidth="1.1"
        strokeDasharray="3 2"
      />
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const radA = ((deg - 8) * Math.PI) / 180;
        const radB = ((deg + 8) * Math.PI) / 180;
        return (
          <g key={`gm-spoke-${deg}`} stroke={stroke} strokeLinecap="round">
            <line
              x1={cx + Math.cos(radA) * 9.5}
              y1={cy + Math.sin(radA) * 9.5}
              x2={cx + Math.cos(radA) * (rimR - 2.5)}
              y2={cy + Math.sin(radA) * (rimR - 2.5)}
              strokeWidth={highlighted ? 2.1 : 1.65}
            />
            <line
              x1={cx + Math.cos(radB) * 9.5}
              y1={cy + Math.sin(radB) * 9.5}
              x2={cx + Math.cos(radB) * (rimR - 2.5)}
              y2={cy + Math.sin(radB) * (rimR - 2.5)}
              strokeWidth={highlighted ? 2.1 : 1.65}
            />
          </g>
        );
      })}
      {/* Center cap & 5 baut roda */}
      <circle
        cx={cx}
        cy={cy}
        r="9.5"
        fill="#161D2B"
        stroke={stroke}
        strokeWidth="1.25"
      />
      {[0, 72, 144, 216, 288].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`gm-lug-${deg}`}
            cx={cx + Math.cos(rad) * 6.2}
            cy={cy + Math.sin(rad) * 6.2}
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
 * Ilustrasi vektor SVG CAD-style: Daihatsu Gran Max Mini Van / Kargo (PKP-03)
 * 100% SVG + CSS murni — ringan di HP RAM 4GB.
 * viewBox: 0 0 920 426 | Ground: y = 326 | Front: x = 160 | Front Axle: x = 283 | Rear Axle: x = 658 | Rear: x = 780
 */
export const GranmaxCadSvg: React.FC<GranmaxCadSvgProps> = ({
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
  const bodySw = bodyActive ? 2.15 : 1.6;

  return (
    <g>
      <defs>
        <marker
          id="granmax-arrow-end"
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
          id="granmax-arrow-start"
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
          id="granmax-ground-hatch"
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
          width="342"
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
          fontSize="10.2"
          fontWeight="800"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.8"
        >
          TECHNICAL BLUEPRINT · {namaUnit.toUpperCase()}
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
          {kodeUnit} · DAIHATSU GRAN MAX MINI VAN · {platNomor} · SKALA 1:50
        </text>
      </g>

      {/* ===== MINI CALLOUT TAMPAK DEPAN & LEBAR BODI (± 1.465 mm) ===== */}
      <g transform="translate(722, 14)">
        <rect
          x="0"
          y="0"
          width="180"
          height="70"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.84"
          stroke="#94A3B8"
          strokeOpacity="0.34"
          strokeWidth="1"
        />
        <text
          x="10"
          y="13"
          fill="#94A3B8"
          fontSize="7.4"
          fontWeight="700"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.7"
        >
          LEBAR BODI (FRONT VIEW)
        </text>
        {/* Siluet mini tampak depan Daihatsu Gran Max */}
        <g transform="translate(46, 17)" stroke="#CBD5E1" strokeWidth="1" fill="none">
          <path d="M 18 2 L 70 2 L 76 19 L 76 33 L 12 33 L 12 19 Z" fill="#0F1520" />
          {/* Kaca depan lebar */}
          <path d="M 20 5 L 68 5 L 72 16 L 16 16 Z" fill="#182234" fillOpacity="0.65" />
          {/* Lampu besar kiri kanan & gril garis tengah */}
          <rect x="15" y="19" width="12" height="6" rx="1.5" fill="#1E293B" />
          <rect x="61" y="19" width="12" height="6" rx="1.5" fill="#1E293B" />
          <line x1="29" y1="21" x2="59" y2="21" strokeOpacity="0.8" />
          <line x1="29" y1="24" x2="59" y2="24" strokeOpacity="0.55" />
          {/* Intake bumper bawah */}
          <rect x="26" y="27" width="36" height="4" rx="1" strokeOpacity="0.7" />
          {/* Spion kiri kanan */}
          <rect x="6" y="10" width="4" height="6" rx="1" />
          <rect x="78" y="10" width="4" height="6" rx="1" />
          {/* Roda mini */}
          <rect x="15" y="33" width="9" height="5" rx="1" fill="#090C12" />
          <rect x="64" y="33" width="9" height="5" rx="1" fill="#090C12" />
          {/* Garis dimensi lebar ± 1.465 mm */}
          <line x1="12" y1="42" x2="76" y2="42" stroke="#94A3B8" strokeWidth="0.9" />
          <line x1="12" y1="36" x2="12" y2="45" stroke="#94A3B8" strokeWidth="0.8" />
          <line x1="76" y1="36" x2="76" y2="45" stroke="#94A3B8" strokeWidth="0.8" />
        </g>
        <text
          x="90"
          y="67"
          textAnchor="middle"
          fill="#E2E8F0"
          fontSize="8.2"
          fontWeight="800"
          fontFamily="Space Grotesk, ui-monospace, monospace"
        >
          ± 1.465 mm
        </text>
      </g>

      {/* ===== GARIS TANAH & ARSIRAN KONSTRUKSI ===== */}
      <line
        x1="96"
        y1="326"
        x2="854"
        y2="326"
        stroke="#CBD5E1"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <rect
        x="114"
        y="326"
        width="720"
        height="9"
        fill="url(#granmax-ground-hatch)"
      />

      {/* ===== KOLONG SASIS, TANGKI & PENGGERAK 4x2 RWD ===== */}
      <g
        stroke={isGardanHighlight ? hi : sub}
        strokeWidth={isGardanHighlight ? 2.1 : 1.3}
      >
        <line x1="210" y1="274" x2="720" y2="274" />
        <line
          x1="283"
          y1="281"
          x2="658"
          y2="281"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.4 : 1.4}
          strokeDasharray="8 4"
        />
        <circle cx="658" cy="281" r="13" fill="#0C111A" stroke={isGardanHighlight ? hi : line} />
        <rect x="462" y="272" width="46" height="12" rx="3" fill="#0D131D" />
        <rect x="742" y="270" width="18" height="6" rx="2" fill="#0F141E" />
      </g>

      {/* ===== BODI UTAMA DAIHATSU GRAN MAX MINI VAN (SIDE PROFILE) ===== */}
      <g
        stroke={bodyStroke}
        strokeWidth={bodySw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Siluet Utama Gran Max (Semi-bonnet + kaca depan lebar + atap datar boxy) */}
        <path
          d="M 160 258
             L 162 214
             Q 166 190 186 172
             L 292 94
             Q 332 86 430 86
             L 752 88
             Q 772 90 775 112
             L 780 246
             L 776 266
             L 712 274
             A 55 55 0 0 0 604 274
             L 337 274
             A 55 55 0 0 0 229 274
             L 172 268
             Q 160 266 160 258 Z"
          fill="#0D121B"
        />

        {/* Highlight area Kabin Mesin & Semi-Bonnet */}
        {isMesinHighlight && (
          <path
            d="M 164 256 L 166 206 Q 178 184 220 176 L 340 176 L 340 266 L 176 264 Z"
            fill="#FFFFFF"
            fillOpacity="0.09"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeDasharray="5 4"
          />
        )}

        {/* Highlight area Ruang Kargo, Sliding Door & Kolong Gardan */}
        {isGardanHighlight && (
          <rect
            x="412"
            y="168"
            width="356"
            height="100"
            rx="8"
            fill="#FFFFFF"
            fillOpacity="0.08"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeDasharray="5 4"
          />
        )}

        {/* Arch Roda Depan & Belakang */}
        <path
          d="M 225 274 A 58 58 0 0 1 341 274"
          fill="none"
          stroke={isFrontWheelHighlight ? hi : line}
          strokeWidth={isFrontWheelHighlight ? 3.2 : 2.5}
        />
        <path
          d="M 600 274 A 58 58 0 0 1 716 274"
          fill="none"
          stroke={isRearWheelHighlight ? hi : line}
          strokeWidth={isRearWheelHighlight ? 3.2 : 2.5}
        />

        {/* Bumper depan & belakang khas Gran Max */}
        <path
          d="M 160 244 L 214 246 L 212 268 L 168 265 Z"
          fill="#151D2B"
          stroke={bodyStroke}
          strokeWidth="1.2"
        />
        <path
          d="M 728 248 L 780 244 L 778 265 L 724 270 Z"
          fill="#151D2B"
          stroke={bodyStroke}
          strokeWidth="1.2"
        />

        {/* Lampu Utama Depan (Swept-up angular headlamp khas Gran Max) */}
        <path
          d="M 165 198 L 222 192 L 214 214 L 163 218 Z"
          fill="#1C2639"
          stroke={isMesinHighlight ? hi : '#E2E8F0'}
          strokeWidth="1.3"
        />
        <circle cx="182" cy="206" r="4" fill="#E2E8F0" fillOpacity="0.4" stroke="none" />
        <line x1="164" y1="226" x2="208" y2="224" stroke={sub} strokeWidth="0.95" />

        {/* Garis atap & talang air memanjang */}
        <path
          d="M 294 96 Q 340 90 432 90 L 750 92"
          fill="none"
          stroke="#94A3B8"
          strokeOpacity="0.68"
          strokeWidth="1.25"
        />

        {/* Kaca Depan (Windshield slope) */}
        <path
          d="M 192 168 L 290 98 L 302 98 L 206 168 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.15"
        />

        {/* 1. Kaca Pintu Depan */}
        <path
          d="M 244 166 L 316 104 L 392 104 L 392 166 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.35"
        />

        {/* 2. Kaca Sliding Door (Pintu Geser Tengah) */}
        <path
          d="M 412 104 L 598 104 L 598 166 L 412 166 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.35"
        />

        {/* 3. Kaca Samping Belakang (Rear Quarter Glass) */}
        <path
          d="M 616 104 L 748 104 Q 758 106 760 120 L 760 166 L 616 166 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.35"
        />

        {/* Pilar B & Pilar C */}
        <rect x="392" y="104" width="20" height="62" fill="#0B0F17" stroke={sub} strokeWidth="0.95" />
        <rect x="598" y="104" width="18" height="62" fill="#0B0F17" stroke={sub} strokeWidth="0.95" />

        {/* Spion Samping */}
        <path
          d="M 264 152 Q 272 138 292 140 L 294 160 L 264 162 Z"
          fill="#161E2E"
          stroke={bodyStroke}
          strokeWidth="1.25"
        />

        {/* Garis Pintu Depan & Pintu Geser (Sliding Door) */}
        <path d="M 232 172 L 222 216 L 224 270" fill="none" stroke={sub} strokeWidth="1.05" />
        <line x1="402" y1="104" x2="402" y2="272" stroke={line} strokeWidth="1.15" />
        <line x1="607" y1="166" x2="607" y2="262" stroke={line} strokeWidth="1.1" />

        {/* Handle Pintu Depan & Handle Vertikal Sliding Door */}
        <rect x="366" y="178" width="22" height="7" rx="2.5" fill="#182131" stroke={line} strokeWidth="1.05" />
        <circle cx="381" cy="191" r="1.7" fill={line} stroke="none" />
        <rect x="412" y="174" width="12" height="24" rx="2.5" fill="#182131" stroke={line} strokeWidth="1.1" />

        {/* Rel Sliding Door (Garis rel tengah memanjang di bawah kaca belakang) */}
        <line x1="607" y1="196" x2="774" y2="196" stroke={hi} strokeOpacity="0.65" strokeWidth="1.5" />
        <line x1="607" y1="201" x2="774" y2="201" stroke={sub} strokeWidth="1" />

        {/* Garis Karakter Pinggang & Panel Bawah */}
        <line x1="226" y1="172" x2="772" y2="172" stroke={sub} strokeWidth="1" />
        <line x1="342" y1="252" x2="600" y2="252" stroke={sub} strokeWidth="1" />

        {/* Lampu Belakang Vertikal di Sudut Kanan */}
        <path
          d="M 766 198 L 778 198 L 779 238 L 766 238 Z"
          fill="#1D2638"
          stroke={line}
          strokeWidth="1.15"
        />
      </g>

      {/* ===== RODA DEPAN & BELAKANG ===== */}
      {renderGranmaxAlloyWheel(283, 281, isFrontWheelHighlight)}
      {renderGranmaxAlloyWheel(658, 281, isRearWheelHighlight)}

      {/* ===== GARIS DIMENSI TEKNIK (CAD DIMENSION LINES SESUAI REFERENSI GRAN MAX) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.84"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Total (Kiri): ± 1.915 mm */}
        <line x1="64" y1="86" x2="364" y2="86" strokeOpacity="0.32" strokeDasharray="4 4" />
        <line x1="64" y1="326" x2="108" y2="326" strokeOpacity="0.45" />
        <line
          x1="74"
          y1="90"
          x2="74"
          y2="322"
          markerStart="url(#granmax-arrow-start)"
          markerEnd="url(#granmax-arrow-end)"
        />
        <rect x="34" y="168" width="76" height="74" fill="#06080C" stroke="none" opacity="0.9" />
        <text
          x="64"
          y="205"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 64 205)"
        >
          ± 1.915 mm
        </text>
        <text
          x="78"
          y="205"
          textAnchor="middle"
          fontSize="8.5"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 78 205)"
        >
          (Tinggi Total)
        </text>

        {/* Garis Ekstensi Vertikal Bawah */}
        <line x1="160" y1="264" x2="160" y2="412" strokeOpacity="0.4" />
        <line x1="283" y1="326" x2="283" y2="376" strokeOpacity="0.4" />
        <line x1="658" y1="326" x2="658" y2="376" strokeOpacity="0.4" />
        <line x1="780" y1="264" x2="780" y2="412" strokeOpacity="0.4" />

        {/* 2. Overhang Depan: ± 875 mm */}
        <line
          x1="163"
          y1="362"
          x2="280"
          y2="362"
          markerStart="url(#granmax-arrow-start)"
          markerEnd="url(#granmax-arrow-end)"
        />
        <rect x="176" y="351" width="90" height="24" fill="#06080C" stroke="none" />
        <text x="221" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 875 mm
        </text>
        <text x="221" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Depan)
        </text>

        {/* 3. Wheelbase: ± 2.655 mm */}
        <line
          x1="286"
          y1="362"
          x2="655"
          y2="362"
          markerStart="url(#granmax-arrow-start)"
          markerEnd="url(#granmax-arrow-end)"
        />
        <rect x="421" y="351" width="98" height="24" fill="#06080C" stroke="none" />
        <text x="470" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 2.655 mm
        </text>
        <text x="470" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        {/* 4. Overhang Belakang: ± 865 mm */}
        <line
          x1="661"
          y1="362"
          x2="777"
          y2="362"
          markerStart="url(#granmax-arrow-start)"
          markerEnd="url(#granmax-arrow-end)"
        />
        <rect x="673" y="351" width="92" height="24" fill="#06080C" stroke="none" />
        <text x="719" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 865 mm
        </text>
        <text x="719" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Belakang)
        </text>

        {/* 5. Panjang Total: ± 4.395 mm */}
        <line
          x1="163"
          y1="398"
          x2="777"
          y2="398"
          markerStart="url(#granmax-arrow-start)"
          markerEnd="url(#granmax-arrow-end)"
        />
        <rect x="402" y="388" width="136" height="28" fill="#06080C" stroke="none" />
        <text x="470" y="401" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none">
          ± 4.395 mm
        </text>
        <text x="470" y="413" textAnchor="middle" fontSize="8.5" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

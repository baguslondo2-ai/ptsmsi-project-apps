import React from 'react';

interface InnovaCadSvgProps {
  kodeUnit: string;
  namaUnit: string;
  platNomor: string;
  isFrontWheelHighlight: boolean;
  isRearWheelHighlight: boolean;
  isMesinHighlight: boolean;
  isGardanHighlight: boolean;
}

function renderInnovaAlloyWheel(cx: number, cy: number, highlighted: boolean) {
  const outerR = 46;
  const rimR = 31;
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
      {/* Garis profil sidewall */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 4}
        fill="none"
        stroke={subStroke}
        strokeWidth="0.9"
        strokeDasharray="4 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={rimR + 2.5}
        fill="#0B0F17"
        stroke={subStroke}
        strokeWidth="1"
      />
      {/* Velg alloy two-tone */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#111622"
        stroke={stroke}
        strokeWidth={highlighted ? 1.9 : 1.35}
      />
      {/* Cakram rem di dalam */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR - 10}
        fill="none"
        stroke="#475569"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
      {/* 5 Palang Ganda (Twin-Spoke Alloy Rim khas Venturer/Innova) */}
      {[0, 72, 144, 216, 288].map((deg) => {
        const radA = ((deg - 10) * Math.PI) / 180;
        const radB = ((deg + 10) * Math.PI) / 180;
        const x1a = cx + Math.cos(radA) * 9.5;
        const y1a = cy + Math.sin(radA) * 9.5;
        const x2a = cx + Math.cos(radA - 0.08) * (rimR - 2);
        const y2a = cy + Math.sin(radA - 0.08) * (rimR - 2);

        const x1b = cx + Math.cos(radB) * 9.5;
        const y1b = cy + Math.sin(radB) * 9.5;
        const x2b = cx + Math.cos(radB + 0.08) * (rimR - 2);
        const y2b = cy + Math.sin(radB + 0.08) * (rimR - 2);

        return (
          <g key={`spoke-${deg}`} stroke={stroke} strokeLinecap="round">
            <line x1={x1a} y1={y1a} x2={x2a} y2={y2a} strokeWidth={highlighted ? 2.4 : 1.9} />
            <line x1={x1b} y1={y1b} x2={x2b} y2={y2b} strokeWidth={highlighted ? 2.4 : 1.9} />
            <line
              x1={x2a}
              y1={y2a}
              x2={x2b}
              y2={y2b}
              strokeWidth="0.9"
              strokeOpacity="0.55"
            />
          </g>
        );
      })}
      {/* Center cap & 5 baut roda */}
      <circle
        cx={cx}
        cy={cy}
        r="9.8"
        fill="#161D2B"
        stroke={stroke}
        strokeWidth="1.25"
      />
      {[0, 72, 144, 216, 288].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`lug-${deg}`}
            cx={cx + Math.cos(rad) * 6.5}
            cy={cy + Math.sin(rad) * 6.5}
            r="1.35"
            fill={highlighted ? '#FFFFFF' : '#CBD5E1'}
          />
        );
      })}
      <circle cx={cx} cy={cy} r="3" fill={highlighted ? '#FFFFFF' : '#94A3B8'} />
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
 * Ilustrasi vektor SVG CAD-style: MPV Toyota Innova / Venturer (Side Profile)
 * 100% SVG + CSS murni — ringan di HP RAM 4GB.
 * viewBox: 0 0 920 426 | Ground: y = 326 | Front Axle: x = 268 | Rear Axle: x = 667
 */
export const InnovaCadSvg: React.FC<InnovaCadSvgProps> = ({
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
          id="innova-arrow-end"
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
          id="innova-arrow-start"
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
          id="innova-ground-hatch"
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
          {kodeUnit} · TOYOTA KIJANG INNOVA · {platNomor} · SKALA 1:50
        </text>
      </g>

      {/* Mini Callout Gril Trapesium & Proyektor Depan (Kanan Atas) */}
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
          DETAIL GRIL TRAPESIUM
        </text>
        {/* Siluet mini gril trapesium khas Innova + lampu proyektor */}
        <g transform="translate(41, 20)" stroke="#CBD5E1" strokeWidth="1" fill="none">
          <path d="M 18 4 L 58 4 L 64 24 L 12 24 Z" fill="#0F1520" />
          <line x1="17" y1="9" x2="59" y2="9" strokeOpacity="0.65" />
          <line x1="15" y1="14" x2="61" y2="14" strokeOpacity="0.65" />
          <line x1="13" y1="19" x2="63" y2="19" strokeOpacity="0.65" />
          {/* Lampu proyektor kiri & kanan */}
          <path d="M -12 4 L 16 4 L 14 11 L -10 10 Z" fill="#1E293B" fillOpacity="0.6" />
          <path d="M 60 4 L 88 4 L 86 10 L 62 11 Z" fill="#1E293B" fillOpacity="0.6" />
          <circle cx="4" cy="7.5" r="2" fill="#E2E8F0" fillOpacity="0.6" stroke="none" />
          <circle cx="72" cy="7.5" r="2" fill="#E2E8F0" fillOpacity="0.6" stroke="none" />
          {/* Fog lamp bezel */}
          <circle cx="-4" cy="20" r="2.2" />
          <circle cx="80" cy="20" r="2.2" />
        </g>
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
        fill="url(#innova-ground-hatch)"
      />

      {/* ===== GARIS KOLONG SASIS & PENGGERAK RWD ===== */}
      <g
        stroke={isGardanHighlight ? hi : sub}
        strokeWidth={isGardanHighlight ? 2.2 : 1.3}
      >
        <line x1="210" y1="286" x2="725" y2="286" />
        <line
          x1="268"
          y1="278"
          x2="667"
          y2="278"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.4 : 1.3}
          strokeDasharray="8 4"
        />
        {/* Ujung knalpot belakang */}
        <rect x="786" y="282" width="18" height="6" rx="2" fill="#0F141E" />
      </g>

      {/* ===== BODI UTAMA TOYOTA INNOVA / VENTURER (SIDE PROFILE) ===== */}
      <g
        stroke={bodyStroke}
        strokeWidth={bodySw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Shark-fin Antenna */}
        <path
          d="M 716 80 L 736 66 L 748 80 Z"
          fill="#151C28"
          stroke={bodyStroke}
          strokeWidth="1.3"
        />

        {/* Roof Rail (Sleek low-profile MPV rail) */}
        <path
          d="M 412 88 Q 560 76 704 82"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="2.1"
          strokeOpacity="0.72"
        />
        <line x1="422" y1="88" x2="422" y2="94" stroke="#94A3B8" strokeWidth="1.4" />
        <line x1="566" y1="80" x2="566" y2="87" stroke="#94A3B8" strokeWidth="1.4" />
        <line x1="696" y1="82" x2="696" y2="88" stroke="#94A3B8" strokeWidth="1.4" />

        {/* Siluet Utama Bodi Innova */}
        <path
          d="M 122 256
             L 124 222
             Q 126 198 148 184
             Q 192 166 286 156
             L 394 102
             Q 446 88 538 84
             L 754 84
             L 794 94
             L 776 112
             L 816 176
             Q 822 206 822 248
             L 818 272
             L 724 282
             A 58 58 0 0 0 610 282
             L 326 282
             A 58 58 0 0 0 210 282
             L 138 274
             Q 122 270 122 256 Z"
          fill="#0D121B"
        />

        {/* Highlight area Kap Mesin & Ruang Mesin */}
        {isMesinHighlight && (
          <path
            d="M 126 254 L 128 214 Q 134 192 162 182 Q 214 166 292 156 L 314 274 L 136 270 Z"
            fill="#FFFFFF"
            fillOpacity="0.08"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}

        {/* Highlight area Kolong Gardan / Bodi Tengah-Belakang */}
        {isGardanHighlight && (
          <rect
            x="336"
            y="188"
            width="368"
            height="92"
            rx="10"
            fill="#FFFFFF"
            fillOpacity="0.07"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}

        {/* Rear Spoiler terintegrasi */}
        <path
          d="M 744 84 L 796 92 L 778 108 L 748 100 Z"
          fill="#151C28"
          stroke={bodyStroke}
          strokeWidth="1.25"
        />

        {/* Overfender / Cladding Hitam Melengkung (Wheel Arch Flare) */}
        <path
          d="M 206 282 A 62 62 0 0 1 330 282"
          fill="none"
          stroke={isFrontWheelHighlight ? hi : line}
          strokeWidth={isFrontWheelHighlight ? 3.2 : 2.6}
        />
        <path
          d="M 606 282 A 62 62 0 0 1 730 282"
          fill="none"
          stroke={isRearWheelHighlight ? hi : line}
          strokeWidth={isRearWheelHighlight ? 3.2 : 2.6}
        />

        {/* Side Skirt / Cladding Bawah */}
        <path
          d="M 328 274 L 608 274 L 608 282 L 328 282 Z"
          fill="#161D2A"
          stroke={line}
          strokeWidth="1.15"
        />
        <line x1="334" y1="264" x2="602" y2="262" stroke={sub} strokeWidth="1" />

        {/* Gril Trapesium Depan (Profil Tampak Samping) */}
        <path
          d="M 122 204 L 138 202 L 136 244 L 122 246 Z"
          fill="#131924"
          stroke={isMesinHighlight ? hi : line}
          strokeWidth="1.25"
        />
        <line x1="122" y1="214" x2="137" y2="213" stroke={sub} strokeWidth="0.9" />
        <line x1="122" y1="224" x2="136" y2="223" stroke={sub} strokeWidth="0.9" />
        <line x1="122" y1="234" x2="136" y2="233" stroke={sub} strokeWidth="0.9" />

        {/* Lampu Utama Proyektor (Swept-back Headlight) */}
        <path
          d="M 126 196 Q 170 180 232 172 L 222 184 Q 176 194 128 204 Z"
          fill="#1B2538"
          stroke={isMesinHighlight ? hi : '#E2E8F0'}
          strokeWidth="1.25"
        />
        <circle cx="152" cy="193" r="3.2" fill="#E2E8F0" fillOpacity="0.65" stroke="none" />
        <circle cx="176" cy="188" r="2.6" fill="#E2E8F0" fillOpacity="0.45" stroke="none" />

        {/* Housing Fog Lamp Bawah */}
        <path
          d="M 142 224 L 176 220 L 172 246 L 140 248 Z"
          fill="#0B0F17"
          stroke={line}
          strokeWidth="1.05"
        />
        <circle cx="158" cy="234" r="5" fill="#182233" stroke={line} strokeWidth="1" />

        {/* Lip Bumper Depan */}
        <path
          d="M 124 260 L 204 262 L 204 274 L 134 270 Z"
          fill="#161D2A"
          stroke={line}
          strokeWidth="1.15"
        />

        {/* Jendela Samping 3-Baris + Talang Air + Pilar B/C/D */}
        {/* Kaca Baris 1 */}
        <path
          d="M 326 154 L 408 108 Q 446 98 486 96 L 486 154 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.3"
        />
        {/* Kaca Baris 2 */}
        <path
          d="M 500 96 L 622 96 L 634 154 L 500 154 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.3"
        />
        {/* Kaca Baris 3 (Quarter Glass dengan Kink Naik khas Innova) */}
        <path
          d="M 636 96 L 744 106 L 700 154 L 646 154 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.3"
        />
        {/* Pilar B & C (Trim Gelap) */}
        <rect x="486" y="96" width="14" height="58" fill="#0A0E15" stroke={sub} strokeWidth="0.9" />
        <path d="M 622 96 L 636 96 L 646 154 L 634 154 Z" fill="#0A0E15" stroke={sub} strokeWidth="0.9" />

        {/* Talang Air (Rain Visor) tipis di atas jendela */}
        <path
          d="M 326 152 Q 416 98 488 94 L 622 94"
          fill="none"
          stroke="#94A3B8"
          strokeOpacity="0.7"
          strokeWidth="1.4"
        />

        {/* Spion Samping dengan Garis Sein */}
        <path
          d="M 340 150 Q 354 138 380 140 L 382 156 L 344 160 Z"
          fill="#131924"
          stroke={line}
          strokeWidth="1.25"
        />
        <line x1="346" y1="152" x2="374" y2="148" stroke="#F8FAFC" strokeOpacity="0.5" strokeWidth="0.9" />

        {/* Garis Pintu & Panel Body */}
        <path
          d="M 338 158 L 328 272"
          fill="none"
          stroke={sub}
          strokeWidth="1"
        />
        <path
          d="M 494 156 L 494 272"
          fill="none"
          stroke={sub}
          strokeWidth="1"
        />
        <path
          d="M 636 156 L 634 218"
          fill="none"
          stroke={sub}
          strokeWidth="1"
        />

        {/* Garis Karakter Pinggang (Beltline) & Lipatan Bawah */}
        <path
          d="M 232 170 L 792 162"
          fill="none"
          stroke="#94A3B8"
          strokeOpacity="0.65"
          strokeWidth="1.1"
        />
        <path
          d="M 324 236 L 608 228"
          fill="none"
          stroke={sub}
          strokeWidth="1.05"
        />

        {/* Handle Pintu Depan & Tengah */}
        <rect x="448" y="168" width="32" height="7" rx="3" fill="#182131" stroke={line} strokeWidth="1.1" />
        <rect x="594" y="164" width="32" height="7" rx="3" fill="#182131" stroke={line} strokeWidth="1.1" />

        {/* Tutup Tangki BBM (Quarter Panel Kiri) */}
        <rect x="708" y="176" width="30" height="22" rx="4" fill="#0B0F17" stroke={sub} strokeWidth="1.1" />

        {/* Lampu Belakang (Wrap-around Tail Lamp) */}
        <path
          d="M 786 158 L 814 166 L 812 184 L 774 176 Z"
          fill="#1D2638"
          stroke={line}
          strokeWidth="1.15"
        />

        {/* Reflektor Bumper Belakang */}
        <path
          d="M 754 252 L 818 242 L 818 264 L 748 270 Z"
          fill="#151C28"
          stroke={line}
          strokeWidth="1.1"
        />
      </g>

      {/* ===== RODA DEPAN & BELAKANG (PELEK PALANG GANDA) ===== */}
      {renderInnovaAlloyWheel(268, 278, isFrontWheelHighlight)}
      {renderInnovaAlloyWheel(667, 278, isRearWheelHighlight)}

      {/* ===== GARIS DIMENSI TEKNIK (CAD DIMENSION LINES) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.82"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Total (Kiri): ± 1.795 mm */}
        <line x1="64" y1="68" x2="718" y2="68" strokeOpacity="0.28" strokeDasharray="4 4" />
        <line x1="64" y1="326" x2="108" y2="326" strokeOpacity="0.45" />
        <line
          x1="74"
          y1="72"
          x2="74"
          y2="322"
          markerStart="url(#innova-arrow-start)"
          markerEnd="url(#innova-arrow-end)"
        />
        <rect x="34" y="160" width="76" height="74" fill="#06080C" stroke="none" opacity="0.9" />
        <text
          x="64"
          y="197"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 64 197)"
        >
          ± 1.795 mm
        </text>
        <text
          x="78"
          y="197"
          textAnchor="middle"
          fontSize="8.5"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 78 197)"
        >
          (Tinggi Total)
        </text>

        {/* Garis Ekstensi Vertikal Bawah */}
        <line x1="122" y1="268" x2="122" y2="412" strokeOpacity="0.4" />
        <line x1="268" y1="326" x2="268" y2="376" strokeOpacity="0.4" />
        <line x1="667" y1="326" x2="667" y2="376" strokeOpacity="0.4" />
        <line x1="822" y1="268" x2="822" y2="412" strokeOpacity="0.4" />

        {/* 2. Overhang Depan: ± 1.010 mm */}
        <line
          x1="125"
          y1="362"
          x2="265"
          y2="362"
          markerStart="url(#innova-arrow-start)"
          markerEnd="url(#innova-arrow-end)"
        />
        <rect x="148" y="351" width="94" height="24" fill="#06080C" stroke="none" />
        <text x="195" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 1.010 mm
        </text>
        <text x="195" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Depan)
        </text>

        {/* 3. Wheelbase: ± 2.750 mm */}
        <line
          x1="271"
          y1="362"
          x2="664"
          y2="362"
          markerStart="url(#innova-arrow-start)"
          markerEnd="url(#innova-arrow-end)"
        />
        <rect x="418" y="351" width="98" height="24" fill="#06080C" stroke="none" />
        <text x="467" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 2.750 mm
        </text>
        <text x="467" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        {/* 4. Overhang Belakang: ± 1.070 mm */}
        <line
          x1="670"
          y1="362"
          x2="819"
          y2="362"
          markerStart="url(#innova-arrow-start)"
          markerEnd="url(#innova-arrow-end)"
        />
        <rect x="694" y="351" width="102" height="24" fill="#06080C" stroke="none" />
        <text x="745" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 1.070 mm
        </text>
        <text x="745" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Belakang)
        </text>

        {/* 5. Panjang Total: ± 4.830 mm */}
        <line
          x1="125"
          y1="398"
          x2="819"
          y2="398"
          markerStart="url(#innova-arrow-start)"
          markerEnd="url(#innova-arrow-end)"
        />
        <rect x="404" y="388" width="136" height="28" fill="#06080C" stroke="none" />
        <text x="472" y="401" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none">
          ± 4.830 mm
        </text>
        <text x="472" y="413" textAnchor="middle" fontSize="8.5" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

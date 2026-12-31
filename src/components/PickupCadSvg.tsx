import React from 'react';

interface PickupCadSvgProps {
  kodeUnit: string;
  namaUnit: string;
  platNomor: string;
  isFrontWheelHighlight: boolean;
  isRearWheelHighlight: boolean;
  isMesinHighlight: boolean;
  isGardanHighlight: boolean;
}

function renderPickupSteelWheel(cx: number, cy: number, highlighted: boolean) {
  const outerR = 44;
  const rimR = 26;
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
      {/* Alur tapak ban (radial tick marks khas blueprint L300) */}
      {Array.from({ length: 24 }, (_, idx) => {
        const deg = idx * 15;
        const rad = (deg * Math.PI) / 180;
        return (
          <line
            key={`tread-${deg}`}
            x1={cx + Math.cos(rad) * (outerR - 5.5)}
            y1={cy + Math.sin(rad) * (outerR - 5.5)}
            x2={cx + Math.cos(rad) * (outerR - 1)}
            y2={cy + Math.sin(rad) * (outerR - 1)}
            stroke={subStroke}
            strokeOpacity={highlighted ? 0.85 : 0.55}
            strokeWidth="1"
          />
        );
      })}
      {/* Garis sidewall */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 7}
        fill="none"
        stroke={subStroke}
        strokeWidth="1.05"
        strokeDasharray="5 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={rimR + 3}
        fill="#0B0F17"
        stroke={subStroke}
        strokeWidth="1.05"
      />
      {/* Velg kaleng / baja khas Pick Up */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#111622"
        stroke={stroke}
        strokeWidth={highlighted ? 2 : 1.4}
      />
      {/* Lubang ventilasi velg baja (8 slot) */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`vent-${deg}`}
            cx={cx + Math.cos(rad) * (rimR - 6.8)}
            cy={cy + Math.sin(rad) * (rimR - 6.8)}
            r="2.4"
            fill="#07090D"
            stroke={subStroke}
            strokeWidth="0.95"
          />
        );
      })}
      {/* Hub tengah & 5 baut roda */}
      <circle
        cx={cx}
        cy={cy}
        r="11.5"
        fill="#161D2B"
        stroke={stroke}
        strokeWidth="1.25"
      />
      {[0, 72, 144, 216, 288].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`lug-${deg}`}
            cx={cx + Math.cos(rad) * 7.2}
            cy={cy + Math.sin(rad) * 7.2}
            r="1.4"
            fill={highlighted ? '#FFFFFF' : '#CBD5E1'}
          />
        );
      })}
      <circle cx={cx} cy={cy} r="3.2" fill={highlighted ? '#FFFFFF' : '#94A3B8'} />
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
 * Ilustrasi vektor SVG CAD-style: Pick Up Bak Terbuka (Mitsubishi Colt L300 / Carry / Granmax)
 * 100% SVG + CSS murni — ringan di HP RAM 4GB.
 * viewBox: 0 0 920 426 | Ground: y = 326 | Front: x = 128 | Front Axle: x = 279 | Rear Axle: x = 599 | Rear: x = 812
 */
export const PickupCadSvg: React.FC<PickupCadSvgProps> = ({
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
  const cabStroke = isMesinHighlight ? hi : '#E2E8F0';
  const bedStroke = isGardanHighlight ? hi : '#E2E8F0';
  const cabSw = isMesinHighlight ? 2.25 : 1.6;
  const bedSw = isGardanHighlight ? 2.25 : 1.6;

  return (
    <g>
      <defs>
        <marker
          id="pickup-arrow-end"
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
          id="pickup-arrow-start"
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
          id="pickup-ground-hatch"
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
          width="334"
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
          {kodeUnit} · MITSUBISHI COLT L300 · {platNomor} · SKALA 1:50
        </text>
      </g>

      {/* ===== MINI CALLOUT TAMPAK DEPAN & LEBAR BAK / BODI (± 1.655 mm) ===== */}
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
          LEBAR BAK / BODI (FRONT VIEW)
        </text>
        {/* Siluet mini tampak depan Pick Up L300 */}
        <g transform="translate(46, 17)" stroke="#CBD5E1" strokeWidth="1" fill="none">
          {/* Kabin depan */}
          <path d="M 14 2 L 74 2 L 80 18 L 80 32 L 8 32 L 8 18 Z" fill="#0F1520" />
          {/* Kaca depan */}
          <path d="M 16 5 L 72 5 L 76 16 L 12 16 Z" fill="#182234" fillOpacity="0.65" />
          {/* Gril & lampu kotak khas L300 */}
          <rect x="13" y="20" width="12" height="6" rx="1" fill="#1E293B" />
          <rect x="63" y="20" width="12" height="6" rx="1" fill="#1E293B" />
          <rect x="29" y="20" width="30" height="6" rx="1" fill="#111622" />
          <line x1="29" y1="23" x2="59" y2="23" strokeOpacity="0.6" />
          {/* Spion kiri kanan */}
          <rect x="2" y="10" width="4" height="6" rx="1" />
          <rect x="82" y="10" width="4" height="6" rx="1" />
          {/* Roda mini kiri kanan */}
          <rect x="12" y="32" width="10" height="6" rx="1" fill="#090C12" />
          <rect x="66" y="32" width="10" height="6" rx="1" fill="#090C12" />
          {/* Garis dimensi lebar ± 1.655 mm */}
          <line x1="8" y1="42" x2="80" y2="42" stroke="#94A3B8" strokeWidth="0.9" />
          <line x1="8" y1="36" x2="8" y2="45" stroke="#94A3B8" strokeWidth="0.8" />
          <line x1="80" y1="36" x2="80" y2="45" stroke="#94A3B8" strokeWidth="0.8" />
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
          ± 1.655 mm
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
        fill="url(#pickup-ground-hatch)"
      />

      {/* ===== SASIS BAWAH, MESIN BAWAH KABIN, TANGKI, KNALPOT & GARDAN RWD ===== */}
      <g
        stroke={isGardanHighlight ? hi : sub}
        strokeWidth={isGardanHighlight ? 2.1 : 1.25}
      >
        {/* Sasis tangga utama memanjang */}
        <rect x="148" y="256" width="648" height="12" rx="2" fill="#0A0E16" />
        {/* Poros kopel / transmisi penggerak 4x2 RWD */}
        <line
          x1="279"
          y1="278"
          x2="599"
          y2="278"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.5 : 1.5}
          strokeDasharray="8 4"
        />
        {/* Rumah gardan belakang & per daun (leaf spring) */}
        <circle cx="599" cy="282" r="14" fill="#0C111A" stroke={isGardanHighlight ? hi : line} />
        <path
          d="M 552 268 Q 599 282 646 268"
          fill="none"
          stroke={isGardanHighlight ? hi : line}
          strokeWidth="1.4"
        />
        {/* Tangki BBM & Silencer knalpot di kolong bak */}
        <rect x="444" y="264" width="54" height="18" rx="4" fill="#0D131D" />
        <rect x="506" y="268" width="38" height="10" rx="3" fill="#0D131D" />
        {/* Mudflap depan & belakang */}
        <path d="M 326 270 L 336 296 L 324 296 Z" fill="#0B0F17" />
        <path d="M 652 264 L 664 296 L 650 296 Z" fill="#0B0F17" />
        <path d="M 786 262 L 808 262 L 808 274 L 786 274 Z" fill="#0E141F" />
      </g>

      {/* ===== KABIN DEPAN RATA KHAS COLT L300 / CARRY / GRANMAX ===== */}
      <g
        stroke={cabStroke}
        strokeWidth={cabSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Siluet utama kabin flat-nose */}
        <path
          d="M 128 262
             L 128 214
             L 136 184
             L 182 146
             L 246 94
             L 354 94
             L 354 256
             L 330 264
             A 52 52 0 0 0 226 264
             L 142 266
             Q 128 266 128 262 Z"
          fill="#0D121B"
        />

        {/* Highlight area Kabin Bawah / Mesin (saat hover/tap hotspot mesin) */}
        {isMesinHighlight && (
          <path
            d="M 134 254 L 138 186 L 236 184 L 348 184 L 348 256 L 226 256 Z"
            fill="#FFFFFF"
            fillOpacity="0.09"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeDasharray="5 4"
          />
        )}

        {/* Arch roda depan */}
        <path
          d="M 222 266 A 56 56 0 0 1 334 266"
          fill="none"
          stroke={isFrontWheelHighlight ? hi : line}
          strokeWidth={isFrontWheelHighlight ? 3.1 : 2.3}
        />

        {/* Bumper depan bertingkat */}
        <path
          d="M 124 236 L 176 238 L 176 264 L 128 264 Q 124 252 124 236 Z"
          fill="#151D2B"
          stroke={cabStroke}
          strokeWidth="1.35"
        />
        <line x1="126" y1="248" x2="174" y2="249" stroke={sub} strokeWidth="1" />

        {/* Lampu Utama Kotak & Lampu Sein Samping */}
        <path
          d="M 132 198 L 160 196 L 160 222 L 130 222 Z"
          fill="#1C2639"
          stroke={isMesinHighlight ? hi : '#E2E8F0'}
          strokeWidth="1.3"
        />
        <rect
          x="138"
          y="202"
          width="14"
          height="14"
          rx="1.5"
          fill="#E2E8F0"
          fillOpacity="0.22"
          stroke={line}
          strokeWidth="0.95"
        />

        {/* Garis karakter wajah depan & celah kap servis */}
        <line x1="136" y1="184" x2="220" y2="184" stroke={line} strokeWidth="1.15" />
        <line x1="182" y1="148" x2="236" y2="148" stroke={sub} strokeWidth="1.05" />

        {/* Kaca Depan (Windshield slope) & Kaca Pintu Samping */}
        <path
          d="M 188 152 L 248 104 L 258 104 L 200 154 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.15"
        />
        {/* Kaca pintu samping miring ke depan */}
        <path
          d="M 218 164 L 264 106 L 336 106 L 336 164 Z"
          fill="#192232"
          fillOpacity="0.58"
          stroke={line}
          strokeWidth="1.35"
        />
        {/* Tulang pembagi kaca pintu */}
        <line x1="274" y1="106" x2="262" y2="164" stroke={sub} strokeWidth="1.05" />

        {/* Garis Pintu Kabin */}
        <path
          d="M 224 166 L 210 210 L 210 256"
          fill="none"
          stroke={sub}
          strokeWidth="1.1"
        />
        <line x1="342" y1="106" x2="342" y2="254" stroke={sub} strokeWidth="1.05" />

        {/* Handle pintu & lubang kunci */}
        <rect x="296" y="176" width="24" height="7" rx="2.5" fill="#182131" stroke={line} strokeWidth="1.05" />
        <circle cx="315" cy="189" r="1.8" fill={line} stroke="none" />

        {/* Kisi ventilasi udara di pilar C belakang pintu */}
        <rect x="336" y="124" width="14" height="16" rx="1.5" fill="#0B0F17" stroke={line} strokeWidth="1" />
        <line x1="338" y1="129" x2="348" y2="129" stroke={sub} strokeWidth="0.9" />
        <line x1="338" y1="134" x2="348" y2="134" stroke={sub} strokeWidth="0.9" />

        {/* Kaca spion vertikal dengan gagang pipa khas Pick Up L300 */}
        <path d="M 212 162 L 190 156 L 190 132" fill="none" stroke={line} strokeWidth="1.35" />
        <rect x="183" y="114" width="12" height="20" rx="2.5" fill="#161E2E" stroke={cabStroke} strokeWidth="1.3" />
      </g>

      {/* ===== BAK KARGO PANJANG TERBUKA + RANGKA PELINDUNG KABIN + PENGAIT TERPAL ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={bedSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Pipa pelindung kaca belakang kabin (Headboard Rollbar) */}
        <path
          d="M 360 166 L 360 87 L 372 87 L 392 166"
          fill="none"
          stroke={bodyActive ? hi : '#E2E8F0'}
          strokeWidth="2.1"
        />
        <line x1="360" y1="126" x2="381" y2="126" stroke={line} strokeWidth="1.4" />

        {/* Bodi Bak Kargo Terbuka Panjang */}
        <path
          d="M 362 166
             L 812 166
             L 812 246
             L 654 246
             A 54 54 0 0 0 544 246
             L 362 246 Z"
          fill="#0D121B"
        />

        {/* Highlight Bak Kargo & Gardan saat hover/tap */}
        {isGardanHighlight && (
          <rect
            x="366"
            y="168"
            width="442"
            height="86"
            rx="6"
            fill="#FFFFFF"
            fillOpacity="0.08"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeDasharray="5 4"
          />
        )}

        {/* Arch roda belakang */}
        <path
          d="M 540 248 A 58 58 0 0 1 658 248"
          fill="none"
          stroke={isRearWheelHighlight ? hi : line}
          strokeWidth={isRearWheelHighlight ? 3.1 : 2.3}
        />

        {/* Lis bibir atas bak & garis tekukan panel bak */}
        <line x1="362" y1="175" x2="812" y2="175" stroke={line} strokeWidth="1.25" />
        <line x1="362" y1="204" x2="812" y2="204" stroke={sub} strokeWidth="1.05" />

        {/* Pengait terpal / tali bak samping (7 titik presisi) */}
        {[404, 466, 528, 590, 652, 714, 774].map((hx) => (
          <g key={`hook-${hx}`}>
            <path
              d={`M ${hx - 3} 175 L ${hx - 3} 183 Q ${hx} 186 ${hx + 3} 183 L ${hx + 3} 175`}
              fill="none"
              stroke={isGardanHighlight ? hi : '#E2E8F0'}
              strokeWidth="1.35"
            />
          </g>
        ))}

        {/* Pengunci pintu bak belakang (Tailgate latch) */}
        <rect x="790" y="176" width="16" height="6" rx="1.5" fill="#182131" stroke={line} strokeWidth="1" />
        {/* Lampu belakang samping */}
        <rect x="794" y="226" width="18" height="12" rx="2" fill="#1D2638" stroke={line} strokeWidth="1.15" />
      </g>

      {/* ===== RODA DEPAN & BELAKANG (VELG BAJA PICK UP) ===== */}
      {renderPickupSteelWheel(279, 282, isFrontWheelHighlight)}
      {renderPickupSteelWheel(599, 282, isRearWheelHighlight)}

      {/* ===== GARIS DIMENSI TEKNIK (CAD DIMENSION LINES SESUAI REFERENSI L300) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.84"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Total (Kiri): ± 1.910 mm */}
        <line x1="64" y1="87" x2="358" y2="87" strokeOpacity="0.32" strokeDasharray="4 4" />
        <line x1="64" y1="326" x2="108" y2="326" strokeOpacity="0.45" />
        <line
          x1="74"
          y1="91"
          x2="74"
          y2="322"
          markerStart="url(#pickup-arrow-start)"
          markerEnd="url(#pickup-arrow-end)"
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
          ± 1.910 mm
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
        <line x1="128" y1="264" x2="128" y2="412" strokeOpacity="0.4" />
        <line x1="279" y1="326" x2="279" y2="376" strokeOpacity="0.4" />
        <line x1="599" y1="326" x2="599" y2="376" strokeOpacity="0.4" />
        <line x1="812" y1="246" x2="812" y2="412" strokeOpacity="0.4" />

        {/* 2. Overhang Depan: ± 1.205 mm */}
        <line
          x1="131"
          y1="362"
          x2="276"
          y2="362"
          markerStart="url(#pickup-arrow-start)"
          markerEnd="url(#pickup-arrow-end)"
        />
        <rect x="155" y="351" width="96" height="24" fill="#06080C" stroke="none" />
        <text x="203" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 1.205 mm
        </text>
        <text x="203" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Depan)
        </text>

        {/* 3. Wheelbase: ± 2.560 mm */}
        <line
          x1="282"
          y1="362"
          x2="596"
          y2="362"
          markerStart="url(#pickup-arrow-start)"
          markerEnd="url(#pickup-arrow-end)"
        />
        <rect x="390" y="351" width="98" height="24" fill="#06080C" stroke="none" />
        <text x="439" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 2.560 mm
        </text>
        <text x="439" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        {/* 4. Overhang Belakang: ± 1.705 mm */}
        <line
          x1="602"
          y1="362"
          x2="809"
          y2="362"
          markerStart="url(#pickup-arrow-start)"
          markerEnd="url(#pickup-arrow-end)"
        />
        <rect x="654" y="351" width="102" height="24" fill="#06080C" stroke="none" />
        <text x="705" y="362" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          ± 1.705 mm
        </text>
        <text x="705" y="373" textAnchor="middle" fontSize="7.8" fill="#94A3B8" stroke="none">
          (Overhang Belakang)
        </text>

        {/* 5. Panjang Total: ± 5.470 mm */}
        <line
          x1="131"
          y1="398"
          x2="809"
          y2="398"
          markerStart="url(#pickup-arrow-start)"
          markerEnd="url(#pickup-arrow-end)"
        />
        <rect x="402" y="388" width="136" height="28" fill="#06080C" stroke="none" />
        <text x="470" y="401" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none">
          ± 5.470 mm
        </text>
        <text x="470" y="413" textAnchor="middle" fontSize="8.5" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

import React from 'react';

interface TrukCraneCadSvgProps {
  kodeUnit: string;
  namaUnit: string;
  platNomor: string;
  boomRaised: boolean;
  isFrontWheelHighlight: boolean;
  isRearWheelHighlight: boolean;
  isMesinHighlight: boolean;
  isGardanHighlight: boolean;
  isCraneHighlight: boolean;
}

function renderCanterWheel(
  cx: number,
  cy: number,
  isDual: boolean,
  highlighted: boolean
) {
  const outerR = 34;
  const rimR = 19;
  const stroke = highlighted ? '#FFFFFF' : '#CBD5E1';
  const subStroke = highlighted ? '#E2E8F0' : '#64748B';
  const sw = highlighted ? 2.5 : 1.55;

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
      {/* Dinding luar ban */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        fill="#080B11"
        stroke={stroke}
        strokeWidth={sw}
      />
      {/* Alur telapak ban CAD */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 4}
        fill="none"
        stroke={subStroke}
        strokeWidth="0.9"
        strokeDasharray="3.5 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 9}
        fill="none"
        stroke={subStroke}
        strokeWidth="1"
      />
      {/* Velg baja komersial Canter */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#101520"
        stroke={stroke}
        strokeWidth={highlighted ? 1.9 : 1.35}
      />
      {isDual && (
        <circle
          cx={cx}
          cy={cy}
          r={rimR - 4.6}
          fill="none"
          stroke={subStroke}
          strokeWidth="1"
          strokeDasharray="3 2"
        />
      )}
      {/* Lubang ventilasi velg (5 lubang besar khas Canter FE71) */}
      {[0, 72, 144, 216, 288].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const hx = cx + Math.cos(rad) * 12.2;
        const hy = cy + Math.sin(rad) * 12.2;
        return (
          <circle
            key={`hole-${deg}`}
            cx={hx}
            cy={hy}
            r="2.4"
            fill="#06080C"
            stroke={highlighted ? '#F8FAFC' : '#94A3B8'}
            strokeWidth="0.85"
          />
        );
      })}
      {/* Hub as roda & baut */}
      <circle
        cx={cx}
        cy={cy}
        r="6.8"
        fill="#182030"
        stroke={stroke}
        strokeWidth="1.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r="2.6"
        fill={highlighted ? '#FFFFFF' : '#94A3B8'}
      />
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
 * Ilustrasi vektor SVG CAD-style: Mitsubishi Canter FE71 Standard Crane Truck
 * (Truck Mounted Crane 2–3 Ton, boom teleskopik + kait beban/hook).
 * Kode Unit: KB, KST, HST, NY (serta kompatibilitas TRK-* / punya_crane).
 * 100% SVG + CSS murni — ringan di HP RAM 4GB.
 * viewBox: 0 0 920 496 | Poros Boom Utama: (347, 256) | Ground: y = 398
 */
export const TrukCraneCadSvg: React.FC<TrukCraneCadSvgProps> = ({
  kodeUnit,
  namaUnit,
  platNomor,
  boomRaised,
  isFrontWheelHighlight,
  isRearWheelHighlight,
  isMesinHighlight,
  isGardanHighlight,
  isCraneHighlight,
}) => {
  const line = '#CBD5E1';
  const dimLine = '#94A3B8';
  const sub = '#64748B';
  const hi = '#FFFFFF';

  const cabStroke = isMesinHighlight ? hi : '#E2E8F0';
  const cabSw = isMesinHighlight ? 2.4 : 1.55;

  const bedStroke = isGardanHighlight ? hi : line;
  const bedSw = isGardanHighlight ? 2.3 : 1.5;

  const craneStroke = isCraneHighlight ? hi : '#E2E8F0';
  const craneSw = isCraneHighlight ? 2.4 : 1.55;

  // Proporsi eksak referensi FE71:
  // Front = 114, Front Axle = 266 (1.995mm), Rear Axle = 522 (3.360mm), Rear = 680 (2.070mm) -> Total 566px ~ 7.425mm
  return (
    <g>
      <defs>
        <marker
          id="cad-arrow-end"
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
          id="cad-arrow-start"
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
          id="cad-ground-hatch"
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
          width="368"
          height="42"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.86"
          stroke="#94A3B8"
          strokeOpacity="0.36"
          strokeWidth="1"
        />
        {/* Ikon 3 Berlian Geometris Mini */}
        <g transform="translate(28, 22)" fill="#CBD5E1">
          <polygon points="10,0 13.5,6.2 10,12.4 6.5,6.2" />
          <polygon points="6.5,12.4 10,18.6 2.8,18.6 0,12.4" />
          <polygon points="13.5,12.4 20,12.4 17.2,18.6 10,18.6" />
        </g>
        <text
          x="56"
          y="31"
          fill="#F8FAFC"
          fontSize="10.2"
          fontWeight="800"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.7"
        >
          MITSUBISHI CANTER FE71 · CRANE TRUCK
        </text>
        <text
          x="56"
          y="46"
          fill="#94A3B8"
          fontSize="8.8"
          fontWeight="600"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.55"
        >
          {kodeUnit} · {namaUnit.slice(0, 22).toUpperCase()} · {platNomor} · SKALA 1:50
        </text>
      </g>

      {/* ===== MINI CALLOUT TAMPAK DEPAN & LEBAR TOTAL (2.190 mm / Track 1.495 mm) ===== */}
      <g transform="translate(722, 14)">
        <rect
          x="0"
          y="0"
          width="180"
          height="78"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.86"
          stroke="#94A3B8"
          strokeOpacity="0.36"
          strokeWidth="1"
        />
        <text
          x="10"
          y="13"
          fill="#94A3B8"
          fontSize="7.3"
          fontWeight="700"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.65"
        >
          FRONT VIEW · LEBAR &amp; TRACK
        </text>
        <g transform="translate(46, 17)" stroke="#CBD5E1" strokeWidth="1" fill="none">
          {/* Siluet tiang crane di atas kabin */}
          <rect x="38" y="0" width="12" height="8" rx="1" fill="#131B29" />
          {/* Kabin Canter FE71 */}
          <path d="M 14 8 L 74 8 L 78 24 L 78 38 L 10 38 L 10 24 Z" fill="#0F1520" />
          <path d="M 16 11 L 72 11 L 75 21 L 13 21 Z" fill="#182234" fillOpacity="0.68" />
          {/* Gril & lampu kotak Canter */}
          <rect x="14" y="25" width="13" height="6" rx="1" fill="#1E293B" />
          <rect x="61" y="25" width="13" height="6" rx="1" fill="#1E293B" />
          <rect x="30" y="25" width="28" height="6" rx="1" fill="#111622" />
          <line x1="30" y1="28" x2="58" y2="28" strokeOpacity="0.6" />
          {/* Bumper & spion tandem */}
          <rect x="2" y="13" width="4" height="9" rx="1" />
          <rect x="82" y="13" width="4" height="9" rx="1" />
          {/* Roda depan */}
          <rect x="13" y="38" width="9" height="6" rx="1" fill="#090C12" />
          <rect x="66" y="38" width="9" height="6" rx="1" fill="#090C12" />
          {/* Garis dimensi lebar total 2.190 mm & track 1.495 mm */}
          <line x1="10" y1="48" x2="78" y2="48" stroke="#94A3B8" strokeWidth="0.9" />
          <line x1="10" y1="42" x2="10" y2="51" stroke="#94A3B8" strokeWidth="0.8" />
          <line x1="78" y1="42" x2="78" y2="51" stroke="#94A3B8" strokeWidth="0.8" />
        </g>
        <text
          x="90"
          y="73"
          textAnchor="middle"
          fill="#E2E8F0"
          fontSize="7.9"
          fontWeight="800"
          fontFamily="Space Grotesk, ui-monospace, monospace"
        >
          2.190 mm (Track 1.495 mm)
        </text>
      </g>

      {/* ===== MINI SPEC BADGE CRANE (Kanan Atas Bawah Front View) ===== */}
      <g transform="translate(722, 98)">
        <rect
          x="0"
          y="0"
          width="180"
          height="56"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.82"
          stroke="#94A3B8"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <text x="10" y="14" fill="#E2E8F0" fontSize="7.8" fontWeight="800" fontFamily="Space Grotesk, ui-monospace, monospace" letterSpacing="0.6">
          TRUCK MOUNTED CRANE
        </text>
        <line x1="10" y1="18" x2="170" y2="18" stroke="#64748B" strokeOpacity="0.4" strokeWidth="0.8" />
        <text x="10" y="30" fill="#94A3B8" fontSize="7.7" fontFamily="Space Grotesk, ui-monospace, monospace">
          KAPASITAS : 2 – 3 TON
        </text>
        <text x="10" y="41" fill="#94A3B8" fontSize="7.7" fontFamily="Space Grotesk, ui-monospace, monospace">
          JANGKAUAN : ± 7 – 8 METER
        </text>
        <text x="10" y="51" fill="#94A3B8" fontSize="7.7" fontFamily="Space Grotesk, ui-monospace, monospace">
          SUDUT     : 0° – 75°
        </text>
      </g>

      {/* ===== GARIS TANAH & ARSIRAN KONSTRUKSI ===== */}
      <line
        x1="82"
        y1="398"
        x2="788"
        y2="398"
        stroke="#CBD5E1"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <rect
        x="98"
        y="398"
        width="650"
        height="9"
        fill="url(#cad-ground-hatch)"
      />

      {/* ===== BUSUR JANGKAUAN BOOM (DASHED CAD ARC) ===== */}
      <path
        d="M 347 68 A 282 282 0 0 1 686 154"
        fill="none"
        stroke="#94A3B8"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="5 5"
      />

      {/* ===== SASIS BAWAH, TANGKI 100L, KOTAK AKI, GARDAN & PER DAUN ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={bedSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {isGardanHighlight && (
          <rect
            x="306"
            y="272"
            width="378"
            height="84"
            rx="10"
            fill="#FFFFFF"
            fillOpacity="0.06"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        )}
        {/* Rel sasis utama I-beam */}
        <rect x="128" y="316" width="548" height="16" rx="2" fill="#0B0F17" />
        <line x1="134" y1="324" x2="670" y2="324" stroke={sub} strokeWidth="0.9" strokeDasharray="8 4" />
        {/* Tangki solar 100L + bracket */}
        <rect x="386" y="330" width="60" height="24" rx="4" fill="#0D121B" strokeWidth="1.25" />
        <line x1="402" y1="330" x2="402" y2="354" stroke={sub} strokeWidth="1" />
        <line x1="430" y1="330" x2="430" y2="354" stroke={sub} strokeWidth="1" />
        {/* Kotak tool / aki */}
        <rect x="454" y="332" width="24" height="20" rx="2" fill="#0D121B" strokeWidth="1.15" />
        {/* Per daun / leaf spring suspensi belakang */}
        <path
          d="M 476 336 Q 522 350 568 336"
          fill="none"
          stroke={isGardanHighlight ? hi : sub}
          strokeWidth="1.6"
        />
        {/* Poros kopel / gardan */}
        <line
          x1="266"
          y1="364"
          x2="522"
          y2="364"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.3 : 1.3}
          strokeDasharray="7 4"
        />
        {/* Spakbor roda belakang */}
        <path
          d="M 472 358 A 50 50 0 0 1 572 358"
          fill="none"
          stroke={bedStroke}
          strokeWidth="1.6"
        />
        {/* Bumper belakang & lampu stop */}
        <rect x="658" y="316" width="24" height="20" rx="2" fill="#0F141D" />
        <rect x="674" y="320" width="6" height="8" rx="1" fill="#CBD5E1" fillOpacity="0.45" stroke="none" />
      </g>

      {/* ===== KAKI STABILISATOR HIDROLIK (OUTRIGGER DEPAN — BELAKANG KABIN) ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={isGardanHighlight ? 2 : 1.4}
        strokeLinejoin="round"
      >
        <rect x="331" y="294" width="16" height="64" rx="2" fill="#131924" />
        <rect x="335" y="358" width="8" height="36" fill="#0E131B" />
        <path d="M 322 394 L 356 394 L 358 398 L 320 398 Z" fill="#1E293B" />
        <line x1="339" y1="306" x2="339" y2="348" stroke="#94A3B8" strokeWidth="0.9" />
      </g>

      {/* ===== BAK KARGO FLATBED (TINGGI BAK 1.020 mm) ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={bedSw}
        strokeLinejoin="round"
      >
        {/* Pelat lantai bak */}
        <rect x="366" y="302" width="314" height="16" rx="2" fill="#101520" />
        {/* Dinding samping bak bersirip */}
        <rect x="366" y="274" width="314" height="28" rx="2" fill="#0B0F17" />
        <line x1="366" y1="283" x2="680" y2="283" stroke={sub} strokeWidth="1" />
        <line x1="366" y1="292" x2="680" y2="292" stroke={sub} strokeWidth="1" />
        {/* Engsel & tiang pengunci bak vertikal */}
        {[418, 472, 526, 580, 634, 672].map((px) => (
          <line
            key={`post-${px}`}
            x1={px}
            y1="274"
            x2={px}
            y2="316"
            stroke={isGardanHighlight ? '#E2E8F0' : line}
            strokeWidth="1.2"
          />
        ))}
        {/* Rangka headboard pelindung kaca belakang kabin */}
        <path
          d="M 314 300 L 314 218 L 326 218 L 326 300"
          fill="none"
          strokeWidth="1.6"
        />
        <line x1="314" y1="244" x2="326" y2="244" stroke={sub} strokeWidth="1.1" />
        <line x1="314" y1="272" x2="326" y2="272" stroke={sub} strokeWidth="1.1" />
      </g>

      {/* ===== KABIN TRUK MITSUBISHI CANTER FE71 ===== */}
      <g
        stroke={cabStroke}
        strokeWidth={cabSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {isMesinHighlight && (
          <path
            d="M 114 210 L 314 210 L 314 358 L 114 358 Z"
            fill="#FFFFFF"
            fillOpacity="0.07"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeDasharray="5 4"
          />
        )}
        {/* Lampu Rotari / Marker Atap */}
        <rect x="208" y="207" width="16" height="6" rx="2" fill="#182131" />
        {/* Profil Utama Kabin Canter FE71 */}
        <path
          d="M 122 328
             L 118 286
             L 124 268
             L 148 219
             Q 156 212 174 212
             L 284 213
             Q 300 215 304 234
             L 306 326
             L 300 326
             A 44 44 0 0 0 222 326
             L 122 328 Z"
          fill="#0D121B"
        />
        {/* Kaca Depan (Windshield slope Canter) */}
        <path
          d="M 130 266 L 154 221 L 188 221 L 172 266 Z"
          fill="#1B2434"
          fillOpacity="0.62"
          strokeWidth="1.2"
        />
        <line x1="138" y1="264" x2="164" y2="244" stroke="#E2E8F0" strokeWidth="1.05" />
        {/* Kaca Samping Pintu dengan lengkungan khas Canter FE71 */}
        <path
          d="M 188 223 L 280 224 Q 290 226 292 238 L 292 266 Q 238 272 182 280 Z"
          fill="#1B2434"
          fillOpacity="0.58"
          strokeWidth="1.25"
        />
        <line x1="196" y1="224" x2="188" y2="279" stroke={sub} strokeWidth="0.9" />
        {/* Garis Pintu, Panel & Handle */}
        <path
          d="M 182 223 L 176 316 L 292 316 L 294 236"
          fill="none"
          stroke={isMesinHighlight ? '#E2E8F0' : '#94A3B8'}
          strokeWidth="1.15"
        />
        <rect x="266" y="286" width="18" height="6" rx="1.8" fill="#182030" strokeWidth="1" />
        {/* Lis sabuk depan */}
        <line x1="126" y1="286" x2="294" y2="282" stroke={sub} strokeWidth="1" />
        {/* Gril depan & lampu utama Canter */}
        <rect x="119" y="294" width="22" height="17" rx="2" fill="#06080C" strokeWidth="1.1" />
        <line x1="121" y1="299" x2="139" y2="299" stroke="#94A3B8" strokeWidth="0.85" />
        <line x1="121" y1="305" x2="139" y2="305" stroke="#94A3B8" strokeWidth="0.85" />
        <rect x="145" y="288" width="21" height="21" rx="2.5" fill="#CBD5E1" fillOpacity="0.18" strokeWidth="1.2" />
        <line x1="145" y1="300" x2="166" y2="300" stroke={sub} strokeWidth="0.8" />
        {/* Bumper Depan */}
        <path d="M 114 318 L 194 318 L 196 336 L 116 336 Z" fill="#131924" />
        <rect x="124" y="324" width="12" height="7" rx="1.5" fill="#CBD5E1" fillOpacity="0.22" strokeWidth="0.9" />
        {/* Spion Samping Gagang Panjang Khas Canter */}
        <path d="M 140 246 L 114 242 L 112 264 L 130 268" fill="none" strokeWidth="1.25" />
        <rect x="106" y="241" width="9" height="24" rx="2.5" fill="#151C28" strokeWidth="1.15" />
        {/* Anak tangga kabin */}
        <rect x="206" y="326" width="24" height="8" rx="1.5" fill="#0D121B" strokeWidth="1" />
        {/* Arch spakbor roda depan */}
        <path
          d="M 218 358 A 48 48 0 0 1 314 358"
          fill="none"
          stroke={isFrontWheelHighlight ? hi : cabStroke}
          strokeWidth={isFrontWheelHighlight ? 2.6 : 1.7}
        />
      </g>

      {/* ===== TIANG UTAMA / PEDESTAL CRANE (STATIS DI SASIS) ===== */}
      <g
        stroke={craneStroke}
        strokeWidth={craneSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          d="M 332 302 L 336 244 L 364 244 L 368 302 Z"
          fill="#111722"
        />
        <path d="M 337 296 L 350 256 L 363 296" fill="none" stroke={sub} strokeWidth="1" />
        <rect x="330" y="294" width="40" height="8" rx="1.5" fill="#1B2434" />
        {/* Tuas kontrol hidrolik */}
        <rect x="314" y="278" width="16" height="22" rx="2" fill="#0E131B" strokeWidth="1.1" />
        <line x1="319" y1="278" x2="319" y2="266" stroke="#CBD5E1" strokeWidth="1.15" />
        <line x1="324" y1="278" x2="324" y2="268" stroke="#CBD5E1" strokeWidth="1.15" />
      </g>

      {/* ===== RODA DEPAN & BELAKANG GANDA ===== */}
      {renderCanterWheel(266, 364, false, isFrontWheelHighlight)}
      {renderCanterWheel(522, 364, true, isRearWheelHighlight)}

      {/* ===== GRUP LENGAN BOOM CRANE TELESKOPIK + KABEL & KAIT BEBAN (HOOK) — POROS (347, 256) ===== */}
      <g className={`smsi-boom-arm ${boomRaised ? 'is-raised' : ''}`}>
        <g
          stroke={craneStroke}
          strokeWidth={craneSw}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {/* Halo highlight saat komponen crane aktif */}
          {isCraneHighlight && (
            <path
              d="M 336 264 L 350 212 L 642 128 L 656 176 L 372 252 Z"
              fill="#FFFFFF"
              fillOpacity="0.06"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1.6"
              strokeDasharray="6 4"
            />
          )}

          {/* Silinder Hidrolik Pengangkat Utama */}
          <line x1="358" y1="264" x2="438" y2="206" stroke="#94A3B8" strokeWidth="4.4" />
          <line x1="400" y1="234" x2="444" y2="202" stroke="#F8FAFC" strokeWidth="2.1" />

          {/* Knuckle / Pangkal Boom */}
          <path d="M 339 256 L 348 218 L 368 222 L 356 262 Z" fill="#141B27" />

          {/* Stage 1: Lengan Boom Utama */}
          <path d="M 348 222 L 494 178 L 500 198 L 356 244 Z" fill="#101520" />
          <line x1="378" y1="224" x2="486" y2="191" stroke={sub} strokeWidth="1" />

          {/* Stage 2: Telescopic Boom Tengah */}
          <path d="M 484 182 L 576 154 L 580 170 L 488 198 Z" fill="#151C29" />
          <rect x="492" y="177" width="7" height="23" rx="1" fill="#0B0F17" transform="rotate(-17 492 177)" strokeWidth="1" />

          {/* Stage 3: Telescopic Boom Ujung */}
          <path d="M 568 158 L 642 136 L 645 148 L 571 170 Z" fill="#1B2333" />
          <rect x="574" y="152" width="6" height="19" rx="1" fill="#0B0F17" transform="rotate(-17 574 152)" strokeWidth="1" />

          {/* Kepala Puli (Sheave Head) di Ujung Boom */}
          <path d="M 636 135 L 656 130 L 660 152 L 640 156 Z" fill="#121824" />
          <circle cx="649" cy="144" r="4.5" fill="#1E293B" stroke="#E2E8F0" strokeWidth="1.2" />

          {/* Kabel Sling Baja & Hook Block / Kait Crane (Sesuai Referensi FE71) */}
          <line x1="646" y1="154" x2="646" y2="188" stroke="#CBD5E1" strokeWidth="1.1" />
          <line x1="652" y1="154" x2="652" y2="188" stroke="#CBD5E1" strokeWidth="1.1" />
          <rect x="640" y="186" width="18" height="16" rx="2" fill="#161E2E" stroke="#E2E8F0" strokeWidth="1.3" />
          <circle cx="649" cy="194" r="3" fill="#0B0F17" stroke="#CBD5E1" strokeWidth="1" />
          {/* Kait baja (Crane Hook) */}
          <path
            d="M 649 202 L 649 210 Q 658 214 656 222 Q 654 229 645 228 Q 639 226 641 219"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="2.1"
          />

          {/* Selang Hidrolik di atas Boom */}
          <path
            d="M 358 215 Q 460 182 574 150"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="0.95"
            strokeDasharray="4 2"
          />

          {/* Pin Poros / Joint Pins */}
          <circle cx="347" cy="256" r="4.6" fill="#F8FAFC" stroke="#06080C" strokeWidth="1.2" />
          <circle cx="358" cy="224" r="3.6" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
          <circle cx="492" cy="188" r="3.3" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
          <circle cx="574" cy="162" r="3.1" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
        </g>
      </g>

      {/* ===== GARIS DIMENSI TEKNIK (SESUAI REFERENSI CANTER FE71) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.84"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Total (Kiri): 2.750 mm */}
        <line x1="60" y1="212" x2="178" y2="212" strokeOpacity="0.45" strokeDasharray="4 4" />
        <line x1="60" y1="398" x2="106" y2="398" strokeOpacity="0.45" />
        <line
          x1="70"
          y1="216"
          x2="70"
          y2="394"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="30" y="272" width="76" height="66" fill="#06080C" stroke="none" opacity="0.88" />
        <text
          x="60"
          y="305"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 60 305)"
        >
          2.750 mm
        </text>
        <text
          x="74"
          y="305"
          textAnchor="middle"
          fontSize="8.2"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 74 305)"
        >
          (Tinggi Total)
        </text>

        {/* 2. Tinggi Bak (Kanan): 1.020 mm */}
        <line x1="680" y1="302" x2="758" y2="302" strokeOpacity="0.45" strokeDasharray="4 4" />
        <line
          x1="744"
          y1="306"
          x2="744"
          y2="394"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="716" y="328" width="60" height="44" fill="#06080C" stroke="none" opacity="0.86" />
        <text
          x="738"
          y="350"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 738 350)"
        >
          1.020 mm
        </text>
        <text
          x="752"
          y="350"
          textAnchor="middle"
          fontSize="7.8"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 752 350)"
        >
          (Tinggi Bak)
        </text>

        {/* Garis Ekstensi Vertikal Bawah */}
        <line x1="114" y1="336" x2="114" y2="480" strokeOpacity="0.42" />
        <line x1="266" y1="398" x2="266" y2="444" strokeOpacity="0.42" />
        <line x1="522" y1="398" x2="522" y2="444" strokeOpacity="0.42" />
        <line x1="680" y1="336" x2="680" y2="480" strokeOpacity="0.42" />

        {/* 3. Dimensi Segmen: 1.995 mm | 3.360 mm (Wheelbase) | 2.070 mm */}
        <line
          x1="117"
          y1="432"
          x2="263"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="148" y="421" width="84" height="23" fill="#06080C" stroke="none" />
        <text x="190" y="432" textAnchor="middle" fontSize="9.3" fontWeight="700" stroke="none">
          1.995 mm
        </text>
        <text x="190" y="443" textAnchor="middle" fontSize="7.5" fill="#94A3B8" stroke="none">
          (Overhang Depan)
        </text>

        <line
          x1="269"
          y1="432"
          x2="519"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="348" y="421" width="92" height="23" fill="#06080C" stroke="none" />
        <text x="394" y="432" textAnchor="middle" fontSize="9.3" fontWeight="700" stroke="none">
          3.360 mm
        </text>
        <text x="394" y="443" textAnchor="middle" fontSize="7.5" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        <line
          x1="525"
          y1="432"
          x2="677"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="556" y="421" width="90" height="23" fill="#06080C" stroke="none" />
        <text x="601" y="432" textAnchor="middle" fontSize="9.3" fontWeight="700" stroke="none">
          2.070 mm
        </text>
        <text x="601" y="443" textAnchor="middle" fontSize="7.5" fill="#94A3B8" stroke="none">
          (Overhang Belakang)
        </text>

        {/* 4. Panjang Total: 7.425 mm */}
        <line
          x1="117"
          y1="468"
          x2="677"
          y2="468"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="328" y="458" width="138" height="28" fill="#06080C" stroke="none" />
        <text x="397" y="471" textAnchor="middle" fontSize="10.4" fontWeight="700" stroke="none">
          7.425 mm
        </text>
        <text x="397" y="483" textAnchor="middle" fontSize="8.2" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

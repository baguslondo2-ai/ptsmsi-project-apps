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

function renderCadWheel(
  cx: number,
  cy: number,
  isDual: boolean,
  highlighted: boolean
) {
  const outerR = 32;
  const rimR = 17.5;
  const stroke = highlighted ? '#FFFFFF' : '#CBD5E1';
  const subStroke = highlighted ? '#E2E8F0' : '#64748B';
  const sw = highlighted ? 2.5 : 1.5;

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
          strokeOpacity="0.55"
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
        r={outerR - 3.5}
        fill="none"
        stroke={subStroke}
        strokeWidth="0.9"
        strokeDasharray="3.5 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 8}
        fill="none"
        stroke={subStroke}
        strokeWidth="1"
      />
      {/* Velg baja */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill="#101520"
        stroke={stroke}
        strokeWidth={highlighted ? 1.8 : 1.3}
      />
      {isDual && (
        <circle
          cx={cx}
          cy={cy}
          r={rimR - 4.5}
          fill="none"
          stroke={subStroke}
          strokeWidth="1"
          strokeDasharray="3 2"
        />
      )}
      {/* Lubang ventilasi velg */}
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const hx = cx + Math.cos(rad) * 11.5;
        const hy = cy + Math.sin(rad) * 11.5;
        return (
          <circle
            key={`hole-${deg}`}
            cx={hx}
            cy={hy}
            r="2.2"
            fill="#06080C"
            stroke={highlighted ? '#F8FAFC' : '#94A3B8'}
            strokeWidth="0.8"
          />
        );
      })}
      {/* Hub as roda */}
      <circle
        cx={cx}
        cy={cy}
        r="6.2"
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
        y1={cy - outerR - 6}
        x2={cx}
        y2={cy + outerR + 6}
        stroke="#64748B"
        strokeOpacity="0.45"
        strokeWidth="0.7"
        strokeDasharray="8 3 2 3"
      />
    </g>
  );
}

/**
 * Ilustrasi vektor SVG CAD-style: Truck Mounted Aerial Work Platform (Hidrolik Bucket Lift)
 * Berdasarkan referensi gambar teknik — 100% SVG + CSS murni (ringan di HP RAM 4GB).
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

  const cabStroke = isMesinHighlight ? hi : line;
  const cabSw = isMesinHighlight ? 2.4 : 1.5;

  const bedStroke = isGardanHighlight ? hi : line;
  const bedSw = isGardanHighlight ? 2.3 : 1.45;

  const craneStroke = isCraneHighlight ? hi : '#E2E8F0';
  const craneSw = isCraneHighlight ? 2.3 : 1.45;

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
          width="326"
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
          TRUCK MOUNTED AERIAL WORK PLATFORM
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
          {kodeUnit} · {namaUnit.slice(0, 26).toUpperCase()} · {platNomor}
        </text>
      </g>

      {/* Skala & Indikator Jangkauan Maksimal (Top Right Mini Diagram) */}
      <g transform="translate(766, 14)">
        <rect
          x="0"
          y="0"
          width="136"
          height="52"
          rx="4"
          fill="#0B0F17"
          fillOpacity="0.8"
          stroke="#94A3B8"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <text
          x="10"
          y="15"
          fill="#E2E8F0"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="Space Grotesk, ui-monospace, monospace"
          letterSpacing="0.8"
        >
          JANGKAUAN KERJA
        </text>
        <line x1="10" y1="19" x2="126" y2="19" stroke="#64748B" strokeOpacity="0.4" strokeWidth="0.8" />
        <text x="10" y="32" fill="#94A3B8" fontSize="8" fontFamily="Space Grotesk, ui-monospace, monospace">
          MAKS TINGGI : ± 10.000 mm
        </text>
        <text x="10" y="44" fill="#94A3B8" fontSize="8" fontFamily="Space Grotesk, ui-monospace, monospace">
          JANGKAUAN   : ± 7.500 mm
        </text>
      </g>

      {/* ===== GARIS TANAH & ARSIRAN KONSTRUKSI ===== */}
      <line
        x1="92"
        y1="398"
        x2="808"
        y2="398"
        stroke="#CBD5E1"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <rect
        x="110"
        y="398"
        width="640"
        height="9"
        fill="url(#cad-ground-hatch)"
      />

      {/* ===== TIANG LAMPU / OBJEK KERJA REFERENSI (KANAN) ===== */}
      <g opacity="0.65">
        <path
          d="M 718 398 L 722 80 L 732 80 L 736 398 Z"
          fill="#0B0F17"
          stroke="#94A3B8"
          strokeWidth="1.2"
        />
        {/* Top cap & bracket lampu jalan */}
        <path
          d="M 727 80 L 727 64 L 722 64 L 722 80"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        <line x1="722" y1="92" x2="646" y2="108" stroke="#94A3B8" strokeWidth="1.6" />
        <path
          d="M 622 106 L 652 100 L 656 108 L 626 114 Z"
          fill="#131926"
          stroke="#CBD5E1"
          strokeWidth="1"
        />
        {/* Garis bantu tinggi tiang */}
        <line x1="726" y1="210" x2="729" y2="210" stroke="#94A3B8" strokeWidth="1" />
        <circle cx="727.5" cy="210" r="1.5" fill="#94A3B8" />
      </g>

      {/* ===== BUSUR JANGKAUAN BOOM (DASHED CAD ARC) ===== */}
      <path
        d="M 347 68 A 280 280 0 0 1 698 164"
        fill="none"
        stroke="#94A3B8"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="5 5"
      />

      {/* ===== SASIS BAWAH, TANGKI, GARDAN & RODA BELAKANG ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={bedSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {isGardanHighlight && (
          <rect
            x="306"
            y="268"
            width="378"
            height="86"
            rx="10"
            fill="#FFFFFF"
            fillOpacity="0.06"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        )}
        {/* Rel sasis utama I-beam */}
        <rect x="136" y="316" width="538" height="16" rx="2" fill="#0B0F17" />
        <line x1="142" y1="324" x2="668" y2="324" stroke={sub} strokeWidth="0.9" strokeDasharray="8 4" />
        {/* Tangki solar & kotak aki di bawah bak */}
        <rect x="404" y="330" width="44" height="22" rx="3" fill="#0D121B" strokeWidth="1.2" />
        <line x1="416" y1="330" x2="416" y2="352" stroke={sub} strokeWidth="0.9" />
        <line x1="436" y1="330" x2="436" y2="352" stroke={sub} strokeWidth="0.9" />
        {/* Per daun / leaf spring suspensi belakang */}
        <path
          d="M 434 334 Q 479 348 524 334"
          fill="none"
          stroke={isGardanHighlight ? hi : sub}
          strokeWidth="1.6"
        />
        {/* Gardan / poros penggerak */}
        <line
          x1="248"
          y1="366"
          x2="479"
          y2="366"
          stroke={isGardanHighlight ? hi : '#475569'}
          strokeWidth={isGardanHighlight ? 2.2 : 1.3}
          strokeDasharray="7 4"
        />
        {/* Spakbor roda belakang */}
        <path
          d="M 430 356 A 50 50 0 0 1 528 356"
          fill="none"
          stroke={bedStroke}
          strokeWidth="1.6"
        />
        {/* Bumper belakang & lampu stop */}
        <rect x="652" y="316" width="24" height="20" rx="2" fill="#0F141D" />
        <rect x="668" y="320" width="6" height="8" rx="1" fill="#CBD5E1" fillOpacity="0.45" stroke="none" />
      </g>

      {/* ===== KAKI STABILISATOR HIDROLIK (OUTRIGGER — DEPAN & BELAKANG) ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={isGardanHighlight ? 2 : 1.4}
        strokeLinejoin="round"
      >
        {/* Outrigger Depan (di belakang kabin / bawah pedestal) */}
        <rect x="322" y="300" width="14" height="58" rx="2" fill="#131924" />
        <rect x="325" y="358" width="8" height="36" fill="#0E131B" />
        <path d="M 314 394 L 344 394 L 346 398 L 312 398 Z" fill="#1E293B" />
        {/* Outrigger Belakang (di belakang roda belakang) */}
        <rect x="598" y="304" width="14" height="54" rx="2" fill="#131924" />
        <rect x="601" y="358" width="8" height="36" fill="#0E131B" />
        <path d="M 590 394 L 620 394 L 622 398 L 588 398 Z" fill="#1E293B" />
        {/* Garis label outrigger tipis */}
        <line x1="329" y1="312" x2="329" y2="346" stroke="#94A3B8" strokeWidth="0.8" />
        <line x1="605" y1="316" x2="605" y2="346" stroke="#94A3B8" strokeWidth="0.8" />
      </g>

      {/* ===== BAK TERBUKA (FLATBED CARGO) ===== */}
      <g
        stroke={bedStroke}
        strokeWidth={bedSw}
        strokeLinejoin="round"
      >
        {/* Pelat lantai bak */}
        <rect x="388" y="300" width="288" height="18" rx="2" fill="#101520" />
        {/* Dinding samping bak bersirip */}
        <rect x="388" y="274" width="288" height="28" rx="2" fill="#0B0F17" />
        {/* Garis papan horizontal */}
        <line x1="388" y1="284" x2="676" y2="284" stroke={sub} strokeWidth="1" />
        <line x1="388" y1="293" x2="676" y2="293" stroke={sub} strokeWidth="1" />
        {/* Engsel & tiang pengunci bak vertikal */}
        {[436, 492, 548, 604, 654].map((px) => (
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
        {/* Rangka headboard pelindung belakang pedestal */}
        <path
          d="M 372 300 L 372 246 L 398 246 L 398 274"
          fill="none"
          strokeWidth="1.6"
        />
        <line x1="372" y1="264" x2="398" y2="264" stroke={sub} strokeWidth="1.1" />
        <line x1="384" y1="246" x2="384" y2="274" stroke={sub} strokeWidth="1.1" />
      </g>

      {/* ===== KABIN TRUK DETAIL (ISUZU ELF STYLE) ===== */}
      <g
        stroke={cabStroke}
        strokeWidth={cabSw}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {isMesinHighlight && (
          <path
            d="M 118 206 L 320 206 L 320 356 L 118 356 Z"
            fill="#FFFFFF"
            fillOpacity="0.06"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        )}
        {/* Lampu Rotari di Atap Kabin */}
        <path d="M 228 214 L 231 197 L 245 197 L 248 214 Z" fill="#182131" />
        <rect x="225" y="211" width="26" height="4" rx="1" fill="#0B0F17" />
        <line x1="238" y1="200" x2="238" y2="208" stroke="#F8FAFC" strokeOpacity="0.65" strokeWidth="1.1" />

        {/* Profil Utama Kabin */}
        <path
          d="M 134 328 L 130 286 L 136 270 L 160 218 Q 168 212 184 212 L 284 214 Q 302 216 306 234 L 308 326 L 286 326 A 42 42 0 0 0 206 326 L 134 328 Z"
          fill="#0D121B"
        />
        {/* Kaca Depan (Windshield) + Wiper */}
        <path
          d="M 142 268 L 165 222 L 194 222 L 180 268 Z"
          fill="#1B2434"
          fillOpacity="0.6"
          strokeWidth="1.2"
        />
        <line x1="150" y1="266" x2="176" y2="246" stroke="#E2E8F0" strokeWidth="1.1" />
        {/* Kaca Samping Pintu */}
        <path
          d="M 198 224 L 280 226 Q 290 228 292 238 L 292 272 L 192 272 Z"
          fill="#1B2434"
          fillOpacity="0.55"
          strokeWidth="1.25"
        />
        <line x1="208" y1="226" x2="200" y2="272" stroke={sub} strokeWidth="0.9" />
        {/* Garis Pintu, Panel & Handle */}
        <path
          d="M 190 224 L 184 316 L 292 316 L 294 236"
          fill="none"
          stroke={isMesinHighlight ? '#E2E8F0' : '#94A3B8'}
          strokeWidth="1.1"
        />
        <rect x="268" y="282" width="16" height="5" rx="1.5" fill="#182030" strokeWidth="1" />
        {/* Garis Sabuk Kabin */}
        <line x1="138" y1="286" x2="304" y2="286" stroke={sub} strokeWidth="1" />
        {/* Gril Depan */}
        <rect x="130" y="294" width="22" height="16" rx="2" fill="#06080C" strokeWidth="1.1" />
        <line x1="132" y1="299" x2="150" y2="299" stroke="#94A3B8" strokeWidth="0.8" />
        <line x1="132" y1="304" x2="150" y2="304" stroke="#94A3B8" strokeWidth="0.8" />
        {/* Lampu Depan & Sein */}
        <rect x="156" y="288" width="20" height="20" rx="2.5" fill="#CBD5E1" fillOpacity="0.16" strokeWidth="1.2" />
        <line x1="156" y1="300" x2="176" y2="300" stroke={sub} strokeWidth="0.8" />
        {/* Bumper Depan + Fog Lamp */}
        <path d="M 124 318 L 196 318 L 198 336 L 126 336 Z" fill="#131924" />
        <rect x="134" y="324" width="12" height="7" rx="1.5" fill="#CBD5E1" fillOpacity="0.22" strokeWidth="0.9" />
        {/* Spion Tandem Komersial */}
        <path d="M 152 246 L 128 242 L 126 264 L 144 268" fill="none" strokeWidth="1.2" />
        <rect x="121" y="242" width="8" height="22" rx="2.5" fill="#151C28" strokeWidth="1.1" />
        {/* Anak tangga kabin */}
        <rect x="206" y="326" width="26" height="8" rx="1.5" fill="#0D121B" strokeWidth="1" />
        {/* Arch spakbor roda depan */}
        <path
          d="M 200 356 A 48 48 0 0 1 296 356"
          fill="none"
          stroke={cabStroke}
          strokeWidth="1.6"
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
          d="M 326 302 L 330 250 L 364 250 L 368 302 Z"
          fill="#111722"
        />
        {/* Pelat penguat segitiga / gusset */}
        <path d="M 332 296 L 347 258 L 362 296" fill="none" stroke={sub} strokeWidth="1" />
        {/* Bearing putar / slew ring */}
        <rect x="328" y="294" width="38" height="8" rx="1.5" fill="#1B2434" />
        {/* Box katup kontrol hidrolik */}
        <rect x="308" y="276" width="18" height="24" rx="2" fill="#0E131B" strokeWidth="1.1" />
        <line x1="313" y1="276" x2="313" y2="266" stroke="#CBD5E1" strokeWidth="1.2" />
        <line x1="319" y1="276" x2="319" y2="268" stroke="#CBD5E1" strokeWidth="1.2" />
      </g>

      {/* ===== RODA DEPAN & BELAKANG GANDA ===== */}
      {renderCadWheel(248, 366, false, isFrontWheelHighlight)}
      {renderCadWheel(479, 366, true, isRearWheelHighlight)}

      {/* ===== GRUP LENGAN BOOM HIDROLIK + SILINDER + SAFETY BASKET (POROS 347px 256px) ===== */}
      <g className={`smsi-boom-arm ${boomRaised ? 'is-raised' : ''}`}>
        <g
          stroke={craneStroke}
          strokeWidth={craneSw}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {/* Halo highlight saat komponen hidrolik aktif */}
          {isCraneHighlight && (
            <path
              d="M 336 264 L 354 218 L 604 146 L 670 146 L 670 184 L 598 184 L 372 252 Z"
              fill="#FFFFFF"
              fillOpacity="0.06"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1.6"
              strokeDasharray="6 4"
            />
          )}

          {/* Silinder Hidrolik Pengangkat Utama */}
          <line x1="358" y1="264" x2="432" y2="210" stroke="#94A3B8" strokeWidth="4.2" />
          <line x1="398" y1="235" x2="438" y2="206" stroke="#F8FAFC" strokeWidth="2.1" />

          {/* Knuckle / Siku Boom Bawah */}
          <path
            d="M 340 256 L 350 220 L 368 224 L 356 262 Z"
            fill="#141B27"
          />

          {/* Lengan Boom Utama (Box Section) */}
          <path
            d="M 348 226 L 520 172 L 526 190 L 356 244 Z"
            fill="#101520"
          />
          {/* Tulangan/rib internal boom utama */}
          <line x1="378" y1="226" x2="508" y2="184" stroke={sub} strokeWidth="1" />
          {/* Selang hidrolik eksternal di atas boom */}
          <path
            d="M 358 219 Q 438 190 520 168"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1"
            strokeDasharray="4 2"
          />

          {/* Telescopic Extension Stage (Lengan Dalam) */}
          <path
            d="M 508 178 L 606 148 L 610 161 L 512 191 Z"
            fill="#171E2B"
          />
          {/* Klem penahan selang */}
          <rect x="444" y="190" width="6" height="16" rx="1" fill="#0B0F17" transform="rotate(-17 444 190)" strokeWidth="1" />
          <rect x="536" y="164" width="6" height="13" rx="1" fill="#0B0F17" transform="rotate(-17 536 164)" strokeWidth="1" />

          {/* Leveling Knuckle Bracket di Ujung Boom */}
          <path
            d="M 604 148 L 618 148 L 620 170 L 604 170 Z"
            fill="#121824"
          />
          {/* Silinder Leveling Basket */}
          <line x1="566" y1="164" x2="606" y2="160" stroke="#94A3B8" strokeWidth="2.4" />

          {/* Keranjang Kerja (Safety Basket / Bucket Lift) */}
          <g>
            {/* Lantai & kickplate keranjang */}
            <rect x="612" y="166" width="54" height="12" rx="2" fill="#0F141D" />
            {/* Railing atas & tengah keselamatan */}
            <rect x="612" y="130" width="54" height="36" rx="2" fill="none" strokeWidth="1.5" />
            <line x1="612" y1="148" x2="666" y2="148" strokeWidth="1.2" />
            {/* Jeruji pengaman vertikal */}
            {[626, 639, 652].map((bx) => (
              <line key={`rail-${bx}`} x1={bx} y1="130" x2={bx} y2="166" stroke={sub} strokeWidth="0.9" />
            ))}
            {/* Siluet Teknisi K3 dengan Helm di Dalam Basket */}
            <g opacity="0.88" stroke="#E2E8F0" strokeWidth="1.15" fill="none">
              {/* Helm */}
              <path d="M 634 114 Q 639 107 645 114 Z" fill="#1E293B" />
              <line x1="632" y1="114" x2="647" y2="114" />
              {/* Kepala & bahu */}
              <circle cx="639" cy="119" r="4" />
              <path d="M 632 130 Q 639 124 647 130" />
              {/* Tangan berpegangan / bekerja */}
              <path d="M 646 128 L 656 126" />
            </g>
          </g>

          {/* Pin Poros / Joint Pins */}
          <circle cx="347" cy="256" r="4.6" fill="#F8FAFC" stroke="#06080C" strokeWidth="1.2" />
          <circle cx="358" cy="226" r="3.6" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
          <circle cx="520" cy="180" r="3.4" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
          <circle cx="608" cy="156" r="3.2" fill="#E2E8F0" stroke="#06080C" strokeWidth="1" />
        </g>
      </g>

      {/* ===== GARIS DIMENSI TEKNIK (CAD DIMENSION LINES) ===== */}
      <g
        stroke={dimLine}
        strokeOpacity="0.82"
        strokeWidth="0.95"
        fill="#CBD5E1"
        fontFamily="Space Grotesk, ui-monospace, monospace"
      >
        {/* 1. Tinggi Kabin (Kiri): ± 2.750 mm */}
        <line x1="64" y1="212" x2="180" y2="212" strokeOpacity="0.45" />
        <line x1="64" y1="398" x2="108" y2="398" strokeOpacity="0.45" />
        <line
          x1="74"
          y1="215"
          x2="74"
          y2="395"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="34" y="274" width="76" height="62" fill="#06080C" stroke="none" opacity="0.85" />
        <text
          x="64"
          y="305"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 64 305)"
        >
          ± 2.750 mm
        </text>
        <text
          x="78"
          y="305"
          textAnchor="middle"
          fontSize="8.5"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 78 305)"
        >
          (Tinggi Kabin)
        </text>

        {/* 2. Tinggi Kerja Maksimal (Kanan): ± 10.000 mm */}
        <line x1="726" y1="74" x2="808" y2="74" strokeOpacity="0.45" />
        <line
          x1="794"
          y1="78"
          x2="794"
          y2="395"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <text
          x="816"
          y="236"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          stroke="none"
          transform="rotate(-90 816 236)"
        >
          ± 10.000 mm
        </text>
        <text
          x="832"
          y="236"
          textAnchor="middle"
          fontSize="8.5"
          fill="#94A3B8"
          stroke="none"
          transform="rotate(-90 832 236)"
        >
          (Maks. Tinggi Kerja)
        </text>

        {/* Garis Ekstensi Vertikal Bawah */}
        <line x1="126" y1="336" x2="126" y2="480" strokeOpacity="0.4" />
        <line x1="248" y1="398" x2="248" y2="444" strokeOpacity="0.4" />
        <line x1="479" y1="398" x2="479" y2="444" strokeOpacity="0.4" />
        <line x1="676" y1="336" x2="676" y2="480" strokeOpacity="0.4" />

        {/* 3. Dimensi Segmen: 1.820 mm | 3.400 mm (Wheelbase) | 2.900 mm */}
        <line
          x1="129"
          y1="432"
          x2="245"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="150" y="421" width="74" height="22" fill="#06080C" stroke="none" />
        <text x="187" y="432" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          1.820 mm
        </text>
        <text x="187" y="443" textAnchor="middle" fontSize="8" fill="#94A3B8" stroke="none">
          (Depan)
        </text>

        <line
          x1="251"
          y1="432"
          x2="476"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="318" y="421" width="90" height="22" fill="#06080C" stroke="none" />
        <text x="363" y="432" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          3.400 mm
        </text>
        <text x="363" y="443" textAnchor="middle" fontSize="8" fill="#94A3B8" stroke="none">
          (Wheelbase)
        </text>

        <line
          x1="482"
          y1="432"
          x2="673"
          y2="432"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="540" y="421" width="76" height="22" fill="#06080C" stroke="none" />
        <text x="578" y="432" textAnchor="middle" fontSize="9.5" fontWeight="700" stroke="none">
          2.900 mm
        </text>
        <text x="578" y="443" textAnchor="middle" fontSize="8" fill="#94A3B8" stroke="none">
          (Belakang)
        </text>

        {/* 4. Panjang Total: ± 8.120 mm */}
        <line
          x1="129"
          y1="468"
          x2="673"
          y2="468"
          markerStart="url(#cad-arrow-start)"
          markerEnd="url(#cad-arrow-end)"
        />
        <rect x="332" y="458" width="138" height="28" fill="#06080C" stroke="none" />
        <text x="401" y="471" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none">
          ± 8.120 mm
        </text>
        <text x="401" y="483" textAnchor="middle" fontSize="8.5" fill="#94A3B8" stroke="none">
          (Panjang Total)
        </text>
      </g>
    </g>
  );
};

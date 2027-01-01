import type { MaterialPlnStatus } from '../types';

export interface ExtractedMaterialItem {
  nama_material: string;
  jumlah: string;
  status_barang: MaterialPlnStatus;
}

export interface OcrExtractionResult {
  items: ExtractedMaterialItem[];
  source: 'gemini' | 'tesseract' | 'pdf-text' | 'docx-text';
  rawText: string;
}

const NOISE_LINE_RE =
  /^(no\.?|nomor|nama\s*material|material|uraian|deskripsi|barang|jumlah|qty|volume|satuan|unit|status|keterangan|ket\.?|surat\s*jalan|reservasi|pt\.?\s*smsi|pt\.?\s*sentosa|pln|up3|pekalongan|ulp|tanggal|tgl\.?|kepada|pengirim|penerima|alamat|hormat\s*kami|mengetahui|tanda\s*tangan|ttd|halaman|page\s*\d+|total|jumlah\s*total)$/i;

const UNIT_PATTERN =
  '(?:m|meter|mtr|cm|mm|km|unit|bh|buah|pcs|pc|set|rol|roll|btg|batang|kg|gr|gram|ltr|liter|dus|box|pack|zak|sak|lembar|lbr|titik|ls|paket|pasang|psg|keping|drum|haspel|kVA|VA|A|kV)';

const TRAILING_QTY_RE = new RegExp(
  `^(.*?)[\\s:\\-–—|]+(\\d+(?:[.,]\\d+)?\\s*(?:${UNIT_PATTERN})?)\\s*$`,
  'i'
);

const PAREN_QTY_RE = new RegExp(
  `^(.*?)\\s*\\(\\s*(\\d+(?:[.,]\\d+)?\\s*(?:${UNIT_PATTERN})?)\\s*\\)\\s*$`,
  'i'
);

function cleanMaterialName(raw: string): string {
  return raw
    .replace(/^\s*(?:\d{1,3}[.)\-:]|\u2022|[-*])\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (/^[\d\s.,/:-]+$/.test(trimmed)) return true;
  if (/^(https?:\/\/|www\.)/i.test(trimmed)) return true;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(trimmed)) return true;
  const normalized = trimmed.replace(/[:.\-–—|]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (NOISE_LINE_RE.test(normalized)) return true;
  return false;
}

export function parseMaterialLinesFromText(rawText: string): ExtractedMaterialItem[] {
  if (!rawText || !rawText.trim()) return [];
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ExtractedMaterialItem[] = [];
  const seen = new Set<string>();

  const pushItem = (namaRaw: string, jumlahRaw: string) => {
    const nama = cleanMaterialName(namaRaw);
    const jumlah = jumlahRaw.replace(/\s+/g, ' ').trim();
    if (!nama || nama.length < 2) return;
    if (isLikelyNoiseLine(nama)) return;
    // Hindari header tabel yang mengandung nama kolom saja
    if (/^(nama\s+barang|nama\s+material|spesifikasi)$/i.test(nama)) return;
    const key = `${nama.toLowerCase()}__${jumlah.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      nama_material: nama,
      jumlah: jumlah || '1 unit',
      status_barang: 'Tersedia',
    });
  };

  for (const line of lines) {
    if (isLikelyNoiseLine(line)) continue;

    // 1. Cek kolom bertab / pipe / spasi lebar (>= 2 spasi)
    const cells = line
      .split(/\t|\s*\|\s*|\s{2,}/)
      .map((c) => c.trim())
      .filter(Boolean);

    if (cells.length >= 2) {
      // Abaikan kolom pertama jika hanya nomor urut (1, 2, 01, 1.)
      let startIdx = 0;
      if (/^\d{1,3}\.?$/.test(cells[0]) && cells.length >= 2) {
        startIdx = 1;
      }
      const remaining = cells.slice(startIdx);
      if (remaining.length >= 2) {
        // Cari kolom angka/jumlah dari belakang
        const qtyIdx = remaining.findIndex((c, idx) => idx > 0 && /\d/.test(c) && c.length <= 28);
        if (qtyIdx > 0) {
          const nama = remaining.slice(0, qtyIdx).join(' ');
          let qty = remaining[qtyIdx];
          // Jika kolom berikutnya adalah satuan murni (misal "m", "unit", "bh")
          const nextCell = remaining[qtyIdx + 1];
          if (
            nextCell &&
            new RegExp(`^(?:${UNIT_PATTERN})$`, 'i').test(nextCell) &&
            !/[a-z]/i.test(qty)
          ) {
            qty = `${qty} ${nextCell}`;
          }
          pushItem(nama, qty);
          continue;
        }
      }
    }

    // 2. Cek pola dalam kurung di akhir: "MCB 3P 63A (2 unit)"
    const parenMatch = line.match(PAREN_QTY_RE);
    if (parenMatch && parenMatch[1] && parenMatch[2]) {
      pushItem(parenMatch[1], parenMatch[2]);
      continue;
    }

    // 3. Cek pola jumlah + satuan di akhir baris: "1. Kabel TIC 3x70+50 120 m"
    const trailingMatch = line.match(TRAILING_QTY_RE);
    if (trailingMatch && trailingMatch[1] && trailingMatch[2]) {
      const candidateName = cleanMaterialName(trailingMatch[1]);
      const candidateQty = trailingMatch[2].trim();
      // Pastikan angka bukan ukuran teknis seperti "70 mm2" tanpa jumlah terpisah jika hanya 1 kata
      if (candidateName.length >= 3 && !/^(mm2?|kv|kva|volt|ampere)$/i.test(candidateQty)) {
        pushItem(candidateName, candidateQty);
        continue;
      }
    }

    // 4. Baris bernomor eksplisit meski tanpa angka jumlah (misal "1. Isolator Tumpu 20kV")
    if (/^\s*\d{1,3}[.)]\s+\S{3,}/.test(line)) {
      pushItem(line, '1 unit');
    }
  }

  return results;
}

function extractLinesFromHtmlTableString(html: string): string {
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [];

  const rows = Array.from(doc.querySelectorAll('tr'));
  for (const row of rows) {
    const cells = Array.from(row.querySelectorAll('th, td'))
      .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (cells.length > 0) {
      lines.push(cells.join('\t'));
    }
  }

  // Ambil juga paragraf di luar tabel
  const paragraphs = Array.from(doc.querySelectorAll('p, li'));
  for (const p of paragraphs) {
    if (p.closest('table')) continue;
    const text = (p.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) lines.push(text);
  }

  return lines.join('\n');
}

let pdfWorkerConfigured = false;

async function getPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfWorkerConfigured) {
    try {
      const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
      pdfWorkerConfigured = true;
    } catch {
      pdfWorkerConfigured = true;
    }
  }
  return pdfjs;
}

async function extractPdfTextWithLayout(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  pageImages: string[];
}> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;
  const maxPages = Math.min(pdfDoc.numPages, 6);
  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    type TextBit = { str: string; x: number; y: number };
    const bits: TextBit[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = String(item.str || '').trim();
      if (!str) continue;
      const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      bits.push({
        str,
        x: Number(transform[4]) || 0,
        y: Number(transform[5]) || 0,
      });
    }

    // Kelompokkan bit ke baris berdasarkan koordinat Y (toleransi 4 pt)
    bits.sort((a, b) => b.y - a.y || a.x - b.x);
    const rowBuckets: Array<{ y: number; items: TextBit[] }> = [];
    for (const bit of bits) {
      const existing = rowBuckets.find((b) => Math.abs(b.y - bit.y) <= 4.5);
      if (existing) {
        existing.items.push(bit);
      } else {
        rowBuckets.push({ y: bit.y, items: [bit] });
      }
    }

    for (const bucket of rowBuckets) {
      bucket.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevX = -1;
      for (const b of bucket.items) {
        if (!line) {
          line = b.str;
        } else if (b.x - prevX > 18) {
          line += `\t${b.str}`;
        } else {
          line += ` ${b.str}`;
        }
        prevX = b.x + b.str.length * 4;
      }
      if (line.trim()) allLines.push(line.trim());
    }
  }

  const combinedText = allLines.join('\n');
  const pageImages: string[] = [];

  // Jika PDF hasil scan (teks sangat minim), render halaman 1..2 ke canvas untuk OCR
  if (combinedText.replace(/\s+/g, '').length < 30) {
    const ocrPages = Math.min(pdfDoc.numPages, 2);
    for (let pageNum = 1; pageNum <= ocrPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2.0, 1400 / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        pageImages.push(canvas.toDataURL('image/jpeg', 0.85));
      }
    }
  }

  return { text: combinedText, pageImages };
}

export async function runSmartOcrOnImageDataUrl(
  imageDataUrl: string,
  hint?: string
): Promise<OcrExtractionResult> {
  // 1. Coba server OCR endpoint (/api/ocr/material) terlebih dahulu jika tersedia
  try {
    const res = await fetch('/api/ocr/material', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl, hint }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        items?: Array<{ nama_material?: string; jumlah?: string }>;
        rawText?: string;
      };
      const items = (Array.isArray(json.items) ? json.items : [])
        .map((it) => ({
          nama_material: String(it.nama_material || '').trim(),
          jumlah: String(it.jumlah || '1 unit').trim(),
          status_barang: 'Tersedia' as MaterialPlnStatus,
        }))
        .filter((it) => it.nama_material.length >= 2);
      if (items.length > 0) {
        return {
          items,
          source: 'gemini',
          rawText: String(json.rawText || ''),
        };
      }
    }
  } catch {
    // Abaikan jika backend OCR tidak aktif / offline; lanjut ke Tesseract OCR client-side
  }

  // 2. Fallback nyata dengan Tesseract OCR di browser (lazy-loaded agar ringan untuk HP RAM 4GB)
  const Tesseract = await import('tesseract.js');
  let rawText = '';
  try {
    const res = await Tesseract.recognize(imageDataUrl, 'ind+eng');
    rawText = res?.data?.text || '';
  } catch {
    const resEng = await Tesseract.recognize(imageDataUrl, 'eng');
    rawText = resEng?.data?.text || '';
  }

  return {
    items: parseMaterialLinesFromText(rawText),
    source: 'tesseract',
    rawText,
  };
}

export async function extractMaterialsFromDocumentFile(
  file: File
): Promise<OcrExtractionResult> {
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
    const structuredText = extractLinesFromHtmlTableString(htmlRes.value || '');
    let items = parseMaterialLinesFromText(structuredText);
    let rawText = structuredText;

    if (items.length === 0) {
      const rawRes = await mammoth.extractRawText({ arrayBuffer });
      rawText = rawRes.value || structuredText;
      items = parseMaterialLinesFromText(rawText);
    }

    return {
      items,
      source: 'docx-text',
      rawText,
    };
  }

  if (nameLower.endsWith('.doc')) {
    throw new Error(
      'Format .doc lama tidak didukung parser browser. Mohon simpan sebagai .docx atau .pdf terlebih dahulu.'
    );
  }

  if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const { text, pageImages } = await extractPdfTextWithLayout(arrayBuffer);
    const parsedFromText = parseMaterialLinesFromText(text);
    if (parsedFromText.length > 0 || pageImages.length === 0) {
      return {
        items: parsedFromText,
        source: 'pdf-text',
        rawText: text,
      };
    }

    // PDF hasil scan gambar -> jalankan OCR pada halaman yang dirender
    const combinedItems: ExtractedMaterialItem[] = [];
    const rawChunks: string[] = [];
    let source: OcrExtractionResult['source'] = 'tesseract';
    for (const imgUrl of pageImages) {
      const ocr = await runSmartOcrOnImageDataUrl(imgUrl, 'Daftar material dari PDF hasil scan');
      source = ocr.source;
      if (ocr.rawText) rawChunks.push(ocr.rawText);
      for (const item of ocr.items) {
        if (
          !combinedItems.some(
            (existing) =>
              existing.nama_material.toLowerCase() === item.nama_material.toLowerCase() &&
              existing.jumlah.toLowerCase() === item.jumlah.toLowerCase()
          )
        ) {
          combinedItems.push(item);
        }
      }
    }
    return {
      items: combinedItems,
      source,
      rawText: rawChunks.join('\n'),
    };
  }

  // File gambar langsung (JPG / PNG / WebP)
  if (file.type.startsWith('image/')) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
    return runSmartOcrOnImageDataUrl(dataUrl, 'Daftar material dari foto dokumen');
  }

  throw new Error('Format file belum didukung. Gunakan file PDF, Word (.docx), atau Foto Dokumen.');
}

async function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1200, height: img.naturalHeight || 1600 });
    img.onerror = () => resolve({ width: 1200, height: 1600 });
    img.src = dataUrl;
  });
}

export async function buildScannedDocumentPdfDataUrl(params: {
  imageDataUrl: string;
  title: string;
  subtitle?: string;
  customerName?: string;
  senderName?: string;
  materials: ExtractedMaterialItem[];
  fileNamePrefix?: string;
}): Promise<{ pdfDataUrl: string; fileName: string }> {
  const {
    imageDataUrl,
    title,
    subtitle,
    customerName,
    senderName,
    materials,
    fileNamePrefix = 'Surat_Jalan_Scan',
  } = params;

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  // Kop Perusahaan PT SMSI
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('PT SENTOSA MAKMUR SEJAHTERA INDONESIA (PT SMSI)', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(title || 'Dokumen Scan Surat Jalan & Daftar Material Lapangan', margin, y);
  y += 4;

  const nowStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const metaParts = [
    customerName ? `Pekerjaan/Pelanggan: ${customerName}` : '',
    subtitle || '',
    senderName ? `Oleh: ${senderName}` : '',
    `Waktu Scan: ${nowStr}`,
  ].filter(Boolean);
  doc.setFontSize(8.5);
  doc.text(metaParts.join('  |  '), margin, y, { maxWidth: pageWidth - margin * 2 });
  y += 5;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  // Sisipkan hasil scan gambar proporsional
  const dims = await getImageDimensions(imageDataUrl);
  const maxImgW = pageWidth - margin * 2;
  const maxImgH = materials.length > 0 ? 132 : pageHeight - y - 16;
  const ratio = Math.min(maxImgW / dims.width, maxImgH / dims.height);
  const drawW = Math.max(40, dims.width * ratio);
  const drawH = Math.max(40, dims.height * ratio);
  const drawX = margin + (maxImgW - drawW) / 2;

  const imgFormat = imageDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
  doc.addImage(imageDataUrl, imgFormat, drawX, y, drawW, drawH, undefined, 'FAST');
  y += drawH + 8;

  // Tabel Material Hasil OCR jika tersedia
  if (materials.length > 0) {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Daftar Material Hasil Ekstraksi Dokumen', margin, y);
    y += 5;

    const colNoW = 12;
    const colQtyW = 36;
    const colStatusW = 36;
    const colNamaW = pageWidth - margin * 2 - colNoW - colQtyW - colStatusW;

    // Header tabel
    doc.setFillColor(15, 23, 42);
    doc.setTextColor(248, 250, 252);
    doc.setFontSize(8.5);
    doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
    doc.text('No', margin + 3, y + 4.8);
    doc.text('Nama Material', margin + colNoW + 2, y + 4.8);
    doc.text('Jumlah', margin + colNoW + colNamaW + 2, y + 4.8);
    doc.text('Status', margin + colNoW + colNamaW + colQtyW + 2, y + 4.8);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);

    materials.forEach((mat, idx) => {
      const wrappedName = doc.splitTextToSize(mat.nama_material || '-', colNamaW - 4) as string[];
      const rowH = Math.max(6.5, wrappedName.length * 4.2 + 2.5);
      if (y + rowH > pageHeight - 14) {
        doc.addPage();
        y = 18;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, y, pageWidth - margin * 2, rowH, 'F');
      }
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, y, pageWidth - margin * 2, rowH, 'S');
      doc.text(String(idx + 1), margin + 3, y + 4.5);
      doc.text(wrappedName, margin + colNoW + 2, y + 4.5);
      doc.text(String(mat.jumlah || '-'), margin + colNoW + colNamaW + 2, y + 4.5, {
        maxWidth: colQtyW - 4,
      });
      doc.text(String(mat.status_barang || 'Tersedia'), margin + colNoW + colNamaW + colQtyW + 2, y + 4.5, {
        maxWidth: colStatusW - 4,
      });
      y += rowH;
    });
  }

  const rawDataUri = doc.output('datauristring');
  // Normalisasi agar tidak mengandung ;filename=... yang kadang ditolak beberapa browser saat preview/download
  const pdfDataUrl = rawDataUri.replace(
    /^data:application\/pdf;[^;]*;?base64,/i,
    'data:application/pdf;base64,'
  );

  const safeSlug = (customerName || fileNamePrefix)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `${fileNamePrefix}_${safeSlug || 'PT_SMSI'}_${stamp}.pdf`;

  return { pdfDataUrl, fileName };
}

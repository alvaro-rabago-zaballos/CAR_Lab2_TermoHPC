// Utilidades para generar la memoria con el mismo formato que la del Laboratorio 1.
const fs = require("fs");
const path = require("path");
const d = require("docx");

const RAIZ = path.join(__dirname, "..");
const AZUL_OSC = "1E3145", AZUL_TIT = "21405A", GRIS_PIE = "5F707C";
const CAB_TABLA = "1F4E79", FILA_PAR = "DEEAF6";
const ANCHO = 9070; // A4 con margenes de 2,5 cm (en DXA)

function runs(texto, base = {}) {
  // **negrita**, `codigo` y _cursiva_ dentro de un parrafo
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![A-Za-z0-9])_[^_]+_(?![A-Za-z0-9]))/g;
  let i = 0, m;
  while ((m = re.exec(texto))) {
    if (m.index > i) out.push(new d.TextRun({ text: texto.slice(i, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new d.TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else if (t.startsWith("`")) out.push(new d.TextRun({ text: t.slice(1, -1), font: "Consolas", size: 20, ...base }));
    else out.push(new d.TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    i = m.index + t.length;
  }
  if (i < texto.length) out.push(new d.TextRun({ text: texto.slice(i), ...base }));
  return out;
}

const P = (texto, opc = {}) =>
  new d.Paragraph({ children: runs(texto), alignment: d.AlignmentType.JUSTIFIED,
    spacing: { after: 120, line: 276 }, ...opc });
const H1 = (t) => new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, pageBreakBefore: true,
  children: [new d.TextRun(t)] });
const H1c = (t) => new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun(t)] });
const H2 = (t) => new d.Paragraph({ heading: d.HeadingLevel.HEADING_2, children: [new d.TextRun(t)] });
const H3 = (t) => new d.Paragraph({ heading: d.HeadingLevel.HEADING_3, children: [new d.TextRun(t)] });
const VI = (t) => new d.Paragraph({ children: runs(t), numbering: { reference: "vinetas", level: 0 },
  alignment: d.AlignmentType.JUSTIFIED, spacing: { after: 60, line: 276 } });
const SALTO = () => new d.Paragraph({ children: [new d.PageBreak()] });

function pie(tipo, texto) {
  return new d.Paragraph({
    alignment: d.AlignmentType.CENTER, spacing: { before: 60, after: 200 }, keepLines: true,
    children: [
      new d.TextRun({ text: `${tipo} `, bold: true, italics: true, size: 16, color: GRIS_PIE, font: "Aptos" }),
      new d.SequentialIdentifier(tipo),
      new d.TextRun({ text: `. ${texto}`, bold: true, italics: true, size: 16, color: GRIS_PIE, font: "Aptos" }),
    ],
  });
}

function nota(texto) {
  return new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 200 },
    children: runs(texto, { size: 16, italics: true, color: GRIS_PIE, font: "Aptos" }) });
}

function codigo(lineas) {
  // bloque sombreado con tipografia fija, una linea por parrafo
  return lineas.map((l, k) => new d.Paragraph({
    shading: { type: d.ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
    spacing: { before: k === 0 ? 60 : 0, after: k === lineas.length - 1 ? 160 : 0, line: 240 },
    children: [new d.TextRun({ text: l.replace(/\t/g, "    ") || " ", font: "Consolas", size: 15 })],
  }));
}

function fichero(ruta, titulo) {
  const txt = fs.readFileSync(path.join(RAIZ, ruta), "utf8").replace(/\r/g, "").replace(/\n+$/, "");
  return [new d.Paragraph({ spacing: { before: 120, after: 60 },
    children: [new d.TextRun({ text: titulo || `Archivo completo: ${ruta}`, bold: true, color: AZUL_TIT })] }),
  ...codigo(txt.split("\n"))];
}

function tabla(cab, filas, anchos, opc = {}) {
  const total = anchos.reduce((a, b) => a + b, 0);
  const borde = { style: d.BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
  const celda = (t, k, j, esCab) => new d.TableCell({
    width: { size: anchos[j], type: d.WidthType.DXA },
    shading: esCab ? { type: d.ShadingType.CLEAR, fill: CAB_TABLA, color: "auto" }
      : (k % 2 === 1 ? { type: d.ShadingType.CLEAR, fill: FILA_PAR, color: "auto" } : undefined),
    margins: { top: 30, bottom: 30, left: 80, right: 80 },
    verticalAlign: d.VerticalAlign.CENTER,
    children: [new d.Paragraph({
      alignment: j === 0 && !opc.centrar ? d.AlignmentType.LEFT : d.AlignmentType.CENTER,
      children: runs(String(t), { size: opc.letra || 19, bold: esCab || (j === 0 && opc.primeraNegrita),
        color: esCab ? "FFFFFF" : AZUL_OSC }),
    })],
  });
  return new d.Table({
    width: { size: total, type: d.WidthType.DXA }, columnWidths: anchos,
    alignment: d.AlignmentType.CENTER,
    borders: { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde },
    rows: [new d.TableRow({ tableHeader: true, children: cab.map((t, j) => celda(t, 0, j, true)) }),
      ...filas.map((f, k) => new d.TableRow({ cantSplit: true, children: f.map((t, j) => celda(t, k, j, false)) }))],
  });
}

function figura(png, texto, ancho = 15.5) {
  const ruta = path.join(RAIZ, png);
  const buf = fs.readFileSync(ruta);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const px = ancho / 2.54 * 96;
  return [new d.Paragraph({ alignment: d.AlignmentType.CENTER, keepNext: true, spacing: { before: 120 },
    children: [new d.ImageRun({ type: "png", data: buf, transformation: { width: px, height: px * h / w } })] }),
  pie("Figura", texto)];
}

// --- lectura de resultados --------------------------------------------------
function csv(nombre) {
  const [cab, ...filas] = fs.readFileSync(path.join(RAIZ, "resultados", nombre + ".csv"), "utf8")
    .replace(/\r/g, "").trim().split("\n")
    .map((l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).filter((x) => x !== "").map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "")));
  return filas.map((f) => Object.fromEntries(cab.map((c, i) => [c, f[i]])));
}
const num = (x, dec = 3) => Number(x).toFixed(dec).replace(".", ",");
const pct = (x, dec = 1) => (100 * Number(x)).toFixed(dec).replace(".", ",") + " %";
const cien = (x) => {
  // notacion cientifica en castellano: 4,95·10⁻⁵
  const v = Number(x);
  if (v === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(v)));
  const m = (v / 10 ** e).toFixed(2).replace(".", ",");
  const sup = String(e).split("").map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"["0123456789".indexOf(c)] || "⁻").join("");
  return `${m}·10${sup}`;
};

module.exports = { d, P, H1, H1c, H2, H3, VI, SALTO, pie, nota, codigo, fichero, tabla, figura,
  csv, num, pct, cien, runs, ANCHO, AZUL_OSC, AZUL_TIT, GRIS_PIE, RAIZ };

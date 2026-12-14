// Genera CAR_Lab2_Grupo5.docx.  Uso: node memoria/memoria.js
const fs = require("fs");
const path = require("path");
const { d, AZUL_OSC, AZUL_TIT, GRIS_PIE } = require("./base");
const p1 = require("./parte1");
const p2 = require("./parte2");
const p3 = require("./parte3");
let p4 = null;
try { p4 = require("./parte4"); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; }

const cabecera = new d.Header({ children: [new d.Paragraph({
  tabStops: [{ type: d.TabStopType.RIGHT, position: 9070 }],
  children: [new d.TextRun({ text: "CAR  ·  TERMOHPC II", italics: true, bold: true, size: 16, color: GRIS_PIE, font: "Aptos" }),
    new d.TextRun({ text: "\tLABORATORIO 2", italics: true, size: 16, color: GRIS_PIE, font: "Aptos" })] })] });
const piePagina = new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.RIGHT,
  children: [new d.TextRun({ children: ["Página ", d.PageNumber.CURRENT], size: 19, color: AZUL_OSC, font: "Aptos" })] })] });

const cuerpo = [
  ...p1.introduccion(), ...p1.metodologia(), ...p1.ej1(),
  ...p2.ej2(), ...p2.ej3(), ...p2.ej4(),
  ...p3.ej5(),
  ...(p4 ? p4.resto() : []),
];

const doc = new d.Document({
  creator: "Grupo 5", title: "CAR Laboratorio 2 - TermoHPC II", features: { updateFields: true },
  styles: {
    default: { document: { run: { font: "Calibri", size: 22, color: AZUL_OSC } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: "Calibri", size: 32, bold: true, color: AZUL_TIT },
        paragraph: { spacing: { before: 240, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: "Calibri", size: 26, bold: true, color: AZUL_TIT },
        paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: "Calibri", size: 22, bold: true, color: AZUL_TIT },
        paragraph: { spacing: { before: 160, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [{ reference: "vinetas", levels: [{ level: 0, format: d.LevelFormat.BULLET, text: "•",
    alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] }] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } },
      footers: { default: new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.RIGHT,
        children: [new d.TextRun({ children: [d.PageNumber.CURRENT], size: 19 })] })] }) },
      children: p1.portada() },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 },
      pageNumbers: { start: 2 } }, type: d.SectionType.NEXT_PAGE },
      headers: { default: cabecera }, footers: { default: piePagina },
      children: [...p1.indices().slice(1), ...cuerpo] },
  ],
});

d.Packer.toBuffer(doc).then((buf) => {
  const salida = path.join(__dirname, "CAR_Lab2_Grupo5.docx");
  fs.writeFileSync(salida, buf);
  console.log("escrito", salida);
});

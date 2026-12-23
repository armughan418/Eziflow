const PDFDocument = require("pdfkit");

function createPdfBuffer(render) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: "A4", margin: 52, info: { Creator: "Ezitech Workflow" } });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
    try {
      render(document);
      document.end();
    } catch (error) {
      reject(error);
    }
  });
}

function addBrandHeader(document, title, subtitle) {
  document.fontSize(10).fillColor("#246be0").text("EZITECH WORKFLOW", { characterSpacing: 1.5 });
  document.moveDown(0.35);
  document.fontSize(22).fillColor("#172b4d").text(title);
  if (subtitle) document.moveDown(0.2).fontSize(10).fillColor("#64748b").text(subtitle);
  document.moveDown(1.2);
}

function safeText(value) {
  return String(value || "—").replace(/[\r\n]+/g, " ").slice(0, 500);
}

module.exports = { createPdfBuffer, addBrandHeader, safeText };

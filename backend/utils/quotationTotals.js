const AppError = require("./appError");

function calculateQuotation(items, discountPercent, taxPercent) {
  const normalizedItems = items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new AppError(400, "Quotation item quantities and prices must be valid", "INVALID_QUOTATION_ITEM");
    }
    return { description: item.description.trim(), quantity, unitPrice, lineTotal: Math.round(quantity * unitPrice * 100) / 100 };
  });
  const subtotal = Math.round(normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
  const discount = Number(discountPercent || 0);
  const tax = Number(taxPercent || 0);
  if (discount < 0 || discount > 100 || tax < 0 || tax > 100) {
    throw new AppError(400, "Discount and tax must be between 0 and 100", "INVALID_QUOTATION_RATE");
  }
  const discountedSubtotal = subtotal * (1 - discount / 100);
  const total = Math.round(discountedSubtotal * (1 + tax / 100) * 100) / 100;
  return { items: normalizedItems, subtotal, discountPercent: discount, taxPercent: tax, total, amount: total };
}

module.exports = { calculateQuotation };

const test = require("node:test");
const assert = require("node:assert/strict");
const Lead = require("../models/Lead");
const { calculateQuotation } = require("../utils/quotationTotals");

test("lead scoring weighs populated contact and qualification signals to 100", async () => {
  const lead = new Lead({
    organizationId: "65f000000000000000000001",
    createdBy: "65f000000000000000000002",
    name: "Alex Smith",
    email: "alex@example.com",
    phone: "555-0100",
    company: "Example Inc",
    source: "referral",
    value: 1000,
    followUpAt: new Date(Date.now() + 60_000),
    notes: "Requested a product walkthrough",
  });
  await lead.validate();
  assert.equal(lead.score, 100);
});

test("lead scoring recalculates when qualification inputs are removed", async () => {
  const lead = new Lead({
    organizationId: "65f000000000000000000001",
    createdBy: "65f000000000000000000002",
    name: "Scoring boundary",
    email: "score@example.test",
    company: "Example Inc",
    source: "referral",
    value: 500,
    followUpAt: new Date(Date.now() + 60_000),
    notes: "Needs a product walkthrough",
  });
  await lead.validate();
  assert.equal(lead.score, 85);

  lead.email = "";
  lead.company = "";
  lead.source = "manual";
  lead.value = 0;
  lead.followUpAt = null;
  lead.notes = "   ";
  await lead.validate();
  assert.equal(lead.score, 10);
});

test("quotation totals calculate item lines, discount and tax on the server", () => {
  const result = calculateQuotation([
    { description: "Consulting", quantity: 2, unitPrice: 50 },
    { description: "Setup", quantity: 1, unitPrice: 20 },
  ], 10, 5);
  assert.equal(result.subtotal, 120);
  assert.equal(result.items[0].lineTotal, 100);
  assert.equal(result.total, 113.4);
  assert.equal(result.amount, result.total);
});

test("quotation totals reject invalid quantities and percentages", () => {
  assert.throws(() => calculateQuotation([{ description: "Invalid", quantity: 0, unitPrice: 5 }], 0, 0), { code: "INVALID_QUOTATION_ITEM" });
  assert.throws(() => calculateQuotation([{ description: "Valid", quantity: 1, unitPrice: 5 }], 101, 0), { code: "INVALID_QUOTATION_RATE" });
});

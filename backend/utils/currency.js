const Organization = require("../models/Organization");

async function getDefaultCurrency(organizationId) {
  const organization = await Organization.findById(organizationId).select("defaultCurrency").lean();
  return /^[A-Z]{3}$/.test(organization?.defaultCurrency || "") ? organization.defaultCurrency : "USD";
}

function currencyOrDefault(currency, fallback) {
  return /^[A-Z]{3}$/.test(currency || "") ? currency : fallback;
}

module.exports = { getDefaultCurrency, currencyOrDefault };

/**
 * Financial portfolio calculation helpers using integer paise.
 */

export function calculateWeightedAverage({
  existingQuantity,
  existingCostBasisPaise,
  addedQuantity,
  addedPricePaise,
  addedChargesPaise = 0,
}) {
  const totalQty = existingQuantity + addedQuantity;
  if (totalQty <= 0) {
    return { totalQuantity: 0, totalCostBasisPaise: 0, averageBuyPricePaise: 0 };
  }
  const addedCostPaise = addedPricePaise * addedQuantity + addedChargesPaise;
  const totalCostBasisPaise = existingCostBasisPaise + addedCostPaise;
  const averageBuyPricePaise = Math.round(totalCostBasisPaise / totalQty);
  return {
    totalQuantity: totalQty,
    totalCostBasisPaise,
    averageBuyPricePaise,
  };
}

/**
 * Calculates realized P&L and proportional remaining cost basis on partial or full sell.
 */
export function calculateProfitLoss({
  holdingQuantity,
  holdingCostBasisPaise,
  holdingAveragePricePaise,
  sellQuantity,
  sellPricePaise,
  chargesPaise = 0,
}) {
  if (sellQuantity <= 0 || sellQuantity > holdingQuantity) {
    throw new Error('Invalid sell quantity for P&L calculation');
  }

  // Exact proportional historical cost basis for the sold shares
  const soldCostBasisPaise =
    sellQuantity === holdingQuantity
      ? holdingCostBasisPaise
      : Math.round((holdingCostBasisPaise * sellQuantity) / holdingQuantity);

  const grossProceedsPaise = sellPricePaise * sellQuantity;
  const netProceedsPaise = Math.max(0, grossProceedsPaise - chargesPaise);
  const realizedPnLPaise = grossProceedsPaise - soldCostBasisPaise - chargesPaise;
  const remainingQuantity = holdingQuantity - sellQuantity;
  const remainingCostBasisPaise =
    remainingQuantity === 0 ? 0 : Math.max(0, holdingCostBasisPaise - soldCostBasisPaise);
  const remainingAveragePricePaise =
    remainingQuantity === 0 ? 0 : holdingAveragePricePaise;

  return {
    grossProceedsPaise,
    netProceedsPaise,
    soldCostBasisPaise,
    realizedPnLPaise,
    remainingQuantity,
    remainingCostBasisPaise,
    remainingAveragePricePaise,
  };
}

export function calculateUnrealizedPnL({ quantity, costBasisPaise, currentPricePaise }) {
  const currentValuePaise = currentPricePaise * quantity;
  const unrealizedPnLPaise = currentValuePaise - costBasisPaise;
  const returnPercent =
    costBasisPaise > 0
      ? Number(((unrealizedPnLPaise / costBasisPaise) * 100).toFixed(2))
      : 0;
  return { currentValuePaise, unrealizedPnLPaise, returnPercent };
}

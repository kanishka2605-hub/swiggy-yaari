export const PLANS = {
  tiffin: { name: "Tiffin", price: 199, durationMonths: 1, discountPercent: 5, monthlyCap: 150 },
  thali:  { name: "Thali",  price: 349, durationMonths: 3, discountPercent: 7, monthlyCap: 250 },
  dawat:  { name: "Dawat",  price: 649, durationMonths: 6, discountPercent: 9, monthlyCap: 250 },
};

export function calculateEligibleOrder({
  planKey,
  subtotal,
  deliveryFee = 35,
  usedMonthlyDiscount = 0,
  isBatchedHostelOrder = false,
  isVerifiedStudent = true,
}) {
  const plan = PLANS[planKey];
  const finalDeliveryFee = isBatchedHostelOrder ? 0 : deliveryFee;

  if (!plan || !isVerifiedStudent || subtotal <= 250) {
    return {
      eligible: false,
      discount: 0,
      deliveryFee: finalDeliveryFee,
      orderTotal: subtotal + finalDeliveryFee,
      reason: !isVerifiedStudent
        ? "Verify your college email to unlock Yaari discounts."
        : subtotal <= 250
        ? "Add items worth more than ₹250 to apply your Yaari discount."
        : "No active Yaari plan.",
    };
  }

  const remainingCap = Math.max(0, plan.monthlyCap - usedMonthlyDiscount);
  const rawDiscount = Math.round((subtotal * plan.discountPercent) / 100);
  const discount = Math.min(rawDiscount, remainingCap);

  return {
    eligible: discount > 0,
    discount,
    deliveryFee: finalDeliveryFee,
    orderTotal: subtotal - discount + finalDeliveryFee,
    remainingCapAfterOrder: remainingCap - discount,
    reason:
      discount > 0
        ? `${plan.discountPercent}% Yaari discount applied!`
        : `Monthly cap of ₹${plan.monthlyCap} reached.`,
  };
}
// Port of app/client/purchase/common.py
import { sendApiRequest } from "../engsel.js";

export async function getPaymentMethods(apiKey, tokens, tokenConfirmation, paymentTarget) {
  const paymentPath = "payments/api/v8/payment-methods-option";
  const paymentPayload = {
    payment_type: "PURCHASE",
    is_enterprise: false,
    payment_target: paymentTarget,
    lang: "en",
    is_referral: false,
    token_confirmation: tokenConfirmation,
  };

  const paymentRes = await sendApiRequest(
    apiKey,
    paymentPath,
    paymentPayload,
    tokens.id_token,
    "POST",
  );
  if (paymentRes.status !== "SUCCESS") {
    console.log("Failed to fetch payment methods.");
    console.log(`Error: ${JSON.stringify(paymentRes)}`);
    return null;
  }

  return paymentRes.data;
}
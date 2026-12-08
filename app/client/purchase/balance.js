// Port of app/client/purchase/balance.py
import { randomUuid } from "../../../lib/crypto.js";
import { post } from "../../../lib/http.js";
import { ask } from "../../../lib/input.js";
import {
  API_KEY,
  buildEncryptedField,
  decryptXdata,
  encryptsignXdata,
  getXSignaturePayment,
  javaLikeTimestamp,
} from "../encrypt.js";
import { BASE_API_URL, UA, interceptPage, sendApiRequest } from "../engsel.js";

export async function settlementBalance(
  apiKey,
  tokens,
  items,
  paymentFor,
  askOverwrite,
  overwriteAmount = -1,
  tokenConfirmationIdx = 0,
  amountIdx = -1,
  topupNumber = "",
  stageToken = "",
) {
  if (overwriteAmount === -1 && !askOverwrite) {
    console.log("Either ask_overwrite must be True or overwrite_amount must be set.");
    return null;
  }

  let tokenConfirmation = items[tokenConfirmationIdx].token_confirmation;
  let paymentTargets = "";
  for (const item of items) {
    if (paymentTargets !== "") paymentTargets += ";";
    paymentTargets += item.item_code;
  }

  let amountInt = 0;

  if (overwriteAmount !== -1) {
    amountInt = overwriteAmount;
  } else if (amountIdx === -1) {
    amountInt = items[amountIdx].item_price;
  }

  if (askOverwrite) {
    console.log(
      `Total amount is ${amountInt}.\nEnter new amount if you need to overwrite.`,
    );
    const amountStr = await ask("Press enter to ignore & use default amount: ");
    if (amountStr !== "" && amountStr !== null) {
      const parsed = parseInt(amountStr, 10);
      if (Number.isNaN(parsed)) {
        console.log("Invalid overwrite input, using original price.");
      } else {
        amountInt = parsed;
      }
    }
  }

  await interceptPage(apiKey, tokens, items[0].item_code, false);

  const paymentPath = "payments/api/v8/payment-methods-option";
  const paymentPayload = {
    payment_type: "PURCHASE",
    is_enterprise: false,
    payment_target: items[tokenConfirmationIdx].item_code,
    lang: "en",
    is_referral: false,
    token_confirmation: tokenConfirmation,
  };

  console.log("Getting payment methods...");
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
    return paymentRes;
  }

  const tokenPayment = paymentRes.data.token_payment;
  const tsToSign = paymentRes.data.timestamp;

  const path = "payments/api/v8/settlement-multipayment";
  const settlementPayload = {
    total_discount: 0,
    is_enterprise: false,
    payment_token: "",
    token_payment: tokenPayment,
    activated_autobuy_code: "",
    cc_payment_type: "",
    is_myxl_wallet: false,
    pin: "",
    ewallet_promo_id: "",
    members: [],
    total_fee: 0,
    fingerprint: "",
    autobuy_threshold_setting: { label: "", type: "", value: 0 },
    is_use_point: false,
    lang: "en",
    payment_method: "BALANCE",
    timestamp: Math.floor(Date.now() / 1000),
    points_gained: 0,
    can_trigger_rating: false,
    akrab_members: [],
    akrab_parent_alias: "",
    referral_unique_code: "",
    coupon: "",
    payment_for: paymentFor,
    with_upsell: false,
    topup_number: topupNumber,
    stage_token: stageToken,
    authentication_id: "",
    encrypted_payment_token: buildEncryptedField(null, true),
    token: "",
    token_confirmation: "",
    access_token: tokens.access_token,
    wallet_number: "",
    encrypted_authentication_id: buildEncryptedField(null, true),
    additional_data: {
      original_price: items[items.length - 1].item_price,
      is_spend_limit_temporary: false,
      migration_type: "",
      akrab_m2m_group_id: "false",
      spend_limit_amount: 0,
      is_spend_limit: false,
      mission_id: "",
      tax: 0,
      quota_bonus: 0,
      cashtag: "",
      is_family_plan: false,
      combo_details: [],
      is_switch_plan: false,
      discount_recurring: 0,
      is_akrab_m2m: false,
      balance_type: "PREPAID_BALANCE",
      has_bonus: false,
      discount_promo: 0,
    },
    total_amount: amountInt,
    is_using_autobuy: false,
    items,
  };

  const encryptedPayload = encryptsignXdata(apiKey, "POST", path, tokens.id_token, settlementPayload);

  const xtime = parseInt(encryptedPayload.encrypted_body.xtime, 10);
  const sigTimeSec = Math.floor(xtime / 1000);
  const xRequestedAt = new Date(sigTimeSec * 1000);
  settlementPayload.timestamp = tsToSign;

  const body = encryptedPayload.encrypted_body;
  const xSig = getXSignaturePayment(
    apiKey,
    tokens.access_token,
    tsToSign,
    paymentTargets,
    tokenPayment,
    "BALANCE",
    paymentFor,
    path,
  );

  const headers = {
    host: BASE_API_URL.replace("https://", ""),
    "content-type": "application/json; charset=utf-8",
    "user-agent": UA,
    "x-api-key": API_KEY,
    authorization: `Bearer ${tokens.id_token}`,
    "x-hv": "v3",
    "x-signature-time": String(sigTimeSec),
    "x-signature": xSig,
    "x-request-id": randomUuid(),
    "x-request-at": javaLikeTimestamp(xRequestedAt),
    "x-version-app": "8.9.0",
  };

  const url = `${BASE_API_URL}/${path}`;
  console.log("Sending settlement request...");
  const resp = await post(url, { headers, body: JSON.stringify(body), timeout: 30 });

  try {
    const decryptedBody = decryptXdata(apiKey, JSON.parse(resp.text));
    if (decryptedBody.status !== "SUCCESS") {
      console.log("Failed to initiate settlement.");
      console.log(`Error: ${JSON.stringify(decryptedBody)}`);
      return decryptedBody;
    }

    console.log(`Purchase result:\n${JSON.stringify(decryptedBody, null, 2)}`);
    return decryptedBody;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return null;
  }
}
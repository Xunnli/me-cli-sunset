// Port of app/client/purchase/qris.py
import QRCode from "qrcode";
import { randomUuid, b64url } from "../../../lib/crypto.js";
import { post } from "../../../lib/http.js";
import { ask } from "../../../lib/input.js";
import {
  API_KEY,
  decryptXdata,
  encryptsignXdata,
  javaLikeTimestamp,
  getXSignaturePayment,
} from "../encrypt.js";
import { BASE_API_URL, UA, interceptPage, sendApiRequest } from "../engsel.js";

export async function settlementQris(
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

  const tokenConfirmation = items[tokenConfirmationIdx].token_confirmation;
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
    return null;
  }

  const tokenPayment = paymentRes.data.token_payment;
  const tsToSign = paymentRes.data.timestamp;

  const path = "payments/api/v8/settlement-multipayment/qris";
  const settlementPayload = {
    akrab: { akrab_members: [], akrab_parent_alias: "", members: [] },
    can_trigger_rating: false,
    total_discount: 0,
    coupon: "",
    payment_for: paymentFor,
    topup_number: topupNumber,
    stage_token: stageToken,
    is_enterprise: false,
    autobuy: {
      is_using_autobuy: false,
      activated_autobuy_code: "",
      autobuy_threshold_setting: { label: "", type: "", value: 0 },
    },
    access_token: tokens.access_token,
    is_myxl_wallet: false,
    additional_data: {
      original_price: items[0].item_price,
      is_spend_limit_temporary: false,
      migration_type: "",
      spend_limit_amount: 0,
      is_spend_limit: false,
      tax: 0,
      benefit_type: "",
      quota_bonus: 0,
      cashtag: "",
      is_family_plan: false,
      combo_details: [],
      is_switch_plan: false,
      discount_recurring: 0,
      has_bonus: false,
      discount_promo: 0,
    },
    total_amount: amountInt,
    total_fee: 0,
    is_use_point: false,
    lang: "en",
    items,
    verification_token: tokenPayment,
    payment_method: "QRIS",
    timestamp: Math.floor(Date.now() / 1000),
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
    "QRIS",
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
      return null;
    }

    const transactionId = decryptedBody.data.transaction_code;

    return transactionId;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}

export async function getQrisCode(apiKey, tokens, transactionId) {
  const path = "payments/api/v8/pending-detail";
  const payload = {
    transaction_id: transactionId,
    is_enterprise: false,
    lang: "en",
    status: "",
  };

  const res = await sendApiRequest(apiKey, path, payload, tokens.id_token, "POST");
  if (res.status !== "SUCCESS") {
    console.log("Failed to fetch QRIS code.");
    console.log(`Error: ${JSON.stringify(res)}`);
    return null;
  }

  return res.data.qr_code;
}

export async function showQrisPayment(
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
  const transactionId = await settlementQris(
    apiKey,
    tokens,
    items,
    paymentFor,
    askOverwrite,
    overwriteAmount,
    tokenConfirmationIdx,
    amountIdx,
    topupNumber,
    stageToken,
  );

  if (!transactionId) {
    console.log("Failed to create QRIS transaction.");
    return;
  }

  console.log("Fetching QRIS code...");
  const qrisCode = await getQrisCode(apiKey, tokens, transactionId);
  if (!qrisCode) {
    console.log("Failed to get QRIS code.");
    return;
  }
  console.log(`QRIS data:\n${qrisCode}`);

  try {
    const ascii = await QRCode.toString(qrisCode, { type: "terminal", small: true });
    console.log(ascii);
  } catch (e) {
    console.log("[qrcode err]", e.message ?? e);
  }

  const qrisB64 = b64url(Buffer.from(qrisCode, "utf8"));
  const qrisUrl = `https://ki-ar-kod.netlify.app/?data=${qrisB64}`;

  console.log(`Atau buka link berikut untuk melihat QRIS:\n${qrisUrl}`);

  return qrisB64;
}
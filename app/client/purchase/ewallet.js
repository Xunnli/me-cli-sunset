// Port of app/client/purchase/ewallet.py
import { randomUuid } from "../../../lib/crypto.js";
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

export async function settlementMultipayment(
  apiKey,
  tokens,
  items,
  walletNumber,
  paymentMethod,
  paymentFor,
  askOverwrite,
  overwriteAmount = -1,
  tokenConfirmationIdx = 0,
  amountIdx = -1,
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

  const path = "payments/api/v8/settlement-multipayment/ewallet";
  const settlementPayload = {
    akrab: { akrab_members: [], akrab_parent_alias: "", members: [] },
    can_trigger_rating: false,
    total_discount: 0,
    coupon: "",
    payment_for: paymentFor,
    topup_number: "",
    is_enterprise: false,
    autobuy: {
      is_using_autobuy: false,
      activated_autobuy_code: "",
      autobuy_threshold_setting: { label: "", type: "", value: 0 },
    },
    cc_payment_type: "",
    access_token: tokens.access_token,
    is_myxl_wallet: false,
    wallet_number: walletNumber,
    additional_data: {},
    total_amount: amountInt,
    total_fee: 0,
    is_use_point: false,
    lang: "en",
    items,
    verification_token: tokenPayment,
    payment_method: paymentMethod,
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
    paymentMethod,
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
    return decryptXdata(apiKey, JSON.parse(resp.text));
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}

export async function showMultipayment(
  apiKey,
  tokens,
  items,
  paymentFor,
  askOverwrite,
  overwriteAmount = -1,
  tokenConfirmationIdx = 0,
  amountIdx = -1,
) {
  let choosingPaymentMethod = true;
  let paymentMethod = "";
  let walletNumber = "";
  while (choosingPaymentMethod) {
    paymentMethod = "";
    walletNumber = "";
    console.log("Pilihan multipayment:");
    console.log("1. DANA\n2. ShopeePay\n3. GoPay\n4. OVO");
    const choice = await ask("Pilih metode pembayaran: ");
    if (choice === "1") {
      paymentMethod = "DANA";
      walletNumber = await ask("Masukkan nomor DANA (contoh: 08123456789): ");
      if (
        !walletNumber.startsWith("08") ||
        !/^\d+$/.test(walletNumber) ||
        walletNumber.length < 10 ||
        walletNumber.length > 13
      ) {
        console.log(
          "Nomor DANA tidak valid. Pastikan nomor diawali dengan '08' dan memiliki panjang yang benar.",
        );
        continue;
      }
      choosingPaymentMethod = false;
    } else if (choice === "2") {
      paymentMethod = "SHOPEEPAY";
      choosingPaymentMethod = false;
    } else if (choice === "3") {
      paymentMethod = "GOPAY";
      choosingPaymentMethod = false;
    } else if (choice === "4") {
      paymentMethod = "OVO";
      walletNumber = await ask("Masukkan nomor OVO (contoh: 08123456789): ");
      if (
        !walletNumber.startsWith("08") ||
        !/^\d+$/.test(walletNumber) ||
        walletNumber.length < 10 ||
        walletNumber.length > 13
      ) {
        console.log(
          "Nomor OVO tidak valid. Pastikan nomor diawali dengan '08' dan memiliki panjang yang benar.",
        );
        continue;
      }
      choosingPaymentMethod = false;
    } else {
      console.log("Pilihan tidak valid.");
      continue;
    }
  }

  const settlementResponse = await settlementMultipayment(
    apiKey,
    tokens,
    items,
    walletNumber,
    paymentMethod,
    paymentFor,
    askOverwrite,
    overwriteAmount,
    tokenConfirmationIdx,
    amountIdx,
  );

  if (settlementResponse.status !== "SUCCESS") {
    console.log("Failed to initiate settlement.");
    console.log(`Error: ${JSON.stringify(settlementResponse)}`);
    return;
  }

  if (paymentMethod !== "OVO") {
    const deeplink = settlementResponse.data?.deeplink ?? "";
    if (deeplink) {
      console.log(`Silahkan selesaikan pembayaran melalui link berikut:\n${deeplink}`);
    }
  } else {
    console.log("Silahkan buka aplikasi OVO Anda untuk menyelesaikan pembayaran.");
  }
}
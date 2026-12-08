// Port of app/client/purchase/redeem.py
import { randomUuid } from "../../../lib/crypto.js";
import { post } from "../../../lib/http.js";
import {
  API_KEY,
  buildEncryptedField,
  decryptXdata,
  encryptsignXdata,
  getXSignatureLoyalty,
  javaLikeTimestamp,
  getXSignatureBounty,
  getXSignatureBountyAllotment,
} from "../encrypt.js";
import { BASE_API_URL, UA } from "../engsel.js";

export async function settlementBounty(
  apiKey,
  tokens,
  tokenConfirmation,
  tsToSign,
  paymentTarget,
  price,
  itemName = "",
) {
  const path = "api/v8/personalization/bounties-exchange";
  const settlementPayload = {
    total_discount: 0,
    is_enterprise: false,
    payment_token: "",
    token_payment: "",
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
    timestamp: tsToSign,
    points_gained: 0,
    can_trigger_rating: false,
    akrab_members: [],
    akrab_parent_alias: "",
    referral_unique_code: "",
    coupon: "",
    payment_for: "REDEEM_VOUCHER",
    with_upsell: false,
    topup_number: "",
    stage_token: "",
    authentication_id: "",
    encrypted_payment_token: buildEncryptedField(null, true),
    token: "",
    token_confirmation: tokenConfirmation,
    access_token: tokens.access_token,
    wallet_number: "",
    encrypted_authentication_id: buildEncryptedField(null, true),
    additional_data: {
      original_price: 0,
      is_spend_limit_temporary: false,
      migration_type: "",
      akrab_m2m_group_id: "",
      spend_limit_amount: 0,
      is_spend_limit: false,
      mission_id: "",
      tax: 0,
      benefit_type: "",
      quota_bonus: 0,
      cashtag: "",
      is_family_plan: false,
      combo_details: [],
      is_switch_plan: false,
      discount_recurring: 0,
      is_akrab_m2m: false,
      balance_type: "",
      has_bonus: false,
      discount_promo: 0,
    },
    total_amount: 0,
    is_using_autobuy: false,
    items: [
      {
        item_code: paymentTarget,
        product_type: "",
        item_price: price,
        item_name: itemName,
        tax: 0,
      },
    ],
  };

  const encryptedPayload = encryptsignXdata(apiKey, "POST", path, tokens.id_token, settlementPayload);

  const xtime = parseInt(encryptedPayload.encrypted_body.xtime, 10);
  const sigTimeSec = Math.floor(xtime / 1000);
  const xRequestedAt = new Date(sigTimeSec * 1000);
  settlementPayload.timestamp = tsToSign;

  const body = encryptedPayload.encrypted_body;

  const xSig = getXSignatureBounty(apiKey, tokens.access_token, tsToSign, paymentTarget, tokenConfirmation);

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
  console.log("Sending bounty request...");
  const resp = await post(url, { headers, body: JSON.stringify(body), timeout: 30 });

  try {
    const decryptedBody = decryptXdata(apiKey, JSON.parse(resp.text));
    if (decryptedBody.status !== "SUCCESS") {
      console.log("Failed to claim bounty.");
      console.log(`Error: ${JSON.stringify(decryptedBody)}`);
      return null;
    }

    console.log(decryptedBody);

    return decryptedBody;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}

export async function settlementLoyalty(
  apiKey,
  tokens,
  tokenConfirmation,
  tsToSign,
  paymentTarget,
  price,
) {
  const path = "gamification/api/v8/loyalties/tiering/exchange";
  const settlementPayload = {
    item_code: paymentTarget,
    amount: 0,
    partner: "",
    is_enterprise: false,
    item_name: "",
    lang: "en",
    points: price,
    timestamp: tsToSign,
    token_confirmation: tokenConfirmation,
  };

  const encryptedPayload = encryptsignXdata(apiKey, "POST", path, tokens.id_token, settlementPayload);

  const xtime = parseInt(encryptedPayload.encrypted_body.xtime, 10);
  const sigTimeSec = Math.floor(xtime / 1000);
  const xRequestedAt = new Date(sigTimeSec * 1000);
  settlementPayload.timestamp = tsToSign;

  const body = encryptedPayload.encrypted_body;

  const xSig = getXSignatureLoyalty(apiKey, tsToSign, paymentTarget, tokenConfirmation, path);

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
  console.log("Sending loyalty request...");
  const resp = await post(url, { headers, body: JSON.stringify(body), timeout: 30 });

  try {
    const decryptedBody = decryptXdata(apiKey, JSON.parse(resp.text));
    if (decryptedBody.status !== "SUCCESS") {
      console.log("Failed purchase.");
      console.log(`Error: ${JSON.stringify(decryptedBody)}`);
      return null;
    }

    console.log(decryptedBody);

    return decryptedBody;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}

export async function bountyAllotment(
  apiKey,
  tokens,
  tsToSign,
  destinationMsisdn,
  itemName,
  itemCode,
  tokenConfirmation,
) {
  const path = "gamification/api/v8/loyalties/tiering/bounties-allotment";

  const settlementPayload = {
    destination_msisdn: destinationMsisdn,
    item_code: itemCode,
    is_enterprise: false,
    item_name: itemName,
    lang: "en",
    timestamp: Math.floor(Date.now() / 1000),
    token_confirmation: tokenConfirmation,
  };

  const encryptedPayload = encryptsignXdata(apiKey, "POST", path, tokens.id_token, settlementPayload);

  const xtime = parseInt(encryptedPayload.encrypted_body.xtime, 10);
  const sigTimeSec = Math.floor(xtime / 1000);
  const xRequestedAt = new Date(sigTimeSec * 1000);
  settlementPayload.timestamp = tsToSign;

  const body = encryptedPayload.encrypted_body;

  const xSig = getXSignatureBountyAllotment(
    apiKey,
    tsToSign,
    itemCode,
    tokenConfirmation,
    destinationMsisdn,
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
  console.log("Sending bounty request...");
  const resp = await post(url, { headers, body: JSON.stringify(body), timeout: 30 });

  try {
    const decryptedBody = decryptXdata(apiKey, JSON.parse(resp.text));
    if (decryptedBody.status !== "SUCCESS") {
      console.log("Failed to claim bounty.");
      console.log(`Error: ${JSON.stringify(decryptedBody)}`);
      return null;
    }

    console.log(decryptedBody);

    return decryptedBody;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}
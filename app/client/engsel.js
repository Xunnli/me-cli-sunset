// Port of app/client/engsel.py
import { requireEnv } from "../../lib/env.js";
import { post } from "../../lib/http.js";
import { randomUuid } from "../../lib/crypto.js";
import { ask } from "../../lib/input.js";
import {
  encryptsignXdata,
  javaLikeTimestamp,
  decryptXdata,
  API_KEY,
} from "./encrypt.js";

export const BASE_API_URL = requireEnv("BASE_API_URL");
export const UA = process.env.UA;

export async function sendApiRequest(apiKey, path, payloadDict, idToken, method = "POST") {
  const encryptedPayload = encryptsignXdata(apiKey, method, path, idToken, payloadDict);

  const xtime = parseInt(encryptedPayload.encrypted_body.xtime, 10);
  const sigTimeSec = Math.floor(xtime / 1000);

  const body = encryptedPayload.encrypted_body;
  const xSig = encryptedPayload.x_signature;

  const headers = {
    host: BASE_API_URL.replace("https://", ""),
    "content-type": "application/json; charset=utf-8",
    "user-agent": UA,
    "x-api-key": API_KEY,
    authorization: `Bearer ${idToken}`,
    "x-hv": "v3",
    "x-signature-time": String(sigTimeSec),
    "x-signature": xSig,
    "x-request-id": randomUuid(),
    "x-request-at": javaLikeTimestamp(new Date()),
    "x-version-app": "8.9.0",
  };

  const url = `${BASE_API_URL}/${path}`;
  const resp = await post(url, { headers, body: JSON.stringify(body), timeout: 30 });

  try {
    const decryptedBody = decryptXdata(apiKey, JSON.parse(resp.text));
    return decryptedBody;
  } catch (e) {
    console.log("[decrypt err]", e.message ?? e);
    return resp.text;
  }
}

export async function getProfile(apiKey, accessToken, idToken) {
  const path = "api/v8/profile";
  const rawPayload = {
    access_token: accessToken,
    app_version: "8.9.0",
    is_enterprise: false,
    lang: "en",
  };

  console.log("Fetching profile...");
  const res = await sendApiRequest(apiKey, path, rawPayload, idToken, "POST");
  return res.data;
}

export async function getBalance(apiKey, idToken) {
  const path = "api/v8/packages/balance-and-credit";
  const rawPayload = { is_enterprise: false, lang: "en" };

  console.log("Fetching balance...");
  const res = await sendApiRequest(apiKey, path, rawPayload, idToken, "POST");

  if ("data" in res) {
    if ("balance" in res.data) {
      return res.data.balance;
    }
  } else {
    console.log("Error getting balance:", res.error ?? "Unknown error");
    return null;
  }
}

export async function getFamily(apiKey, tokens, familyCode, isEnterprise = null, migrationType = null) {
  console.log("Fetching package family...");

  let isEnterpriseList = [false, true];
  let migrationTypeList = ["NONE", "PRE_TO_PRIOH", "PRIOH_TO_PRIO", "PRIO_TO_PRIOH"];

  if (isEnterprise !== null && isEnterprise !== undefined) {
    isEnterpriseList = [isEnterprise];
  }
  if (migrationType !== null && migrationType !== undefined) {
    migrationTypeList = [migrationType];
  }

  const path = "api/v8/xl-stores/options/list";
  const idToken = tokens.get ? tokens.get("id_token") : tokens.id_token;

  let familyData = null;

  for (const mt of migrationTypeList) {
    if (familyData !== null) break;

    for (const ie of isEnterpriseList) {
      if (familyData !== null) break;

      console.log(`Trying is_enterprise=${ie}, migration_type=${mt}.`);

      const payloadDict = {
        is_show_tagging_tab: true,
        is_dedicated_event: true,
        is_transaction_routine: false,
        migration_type: mt,
        package_family_code: familyCode,
        is_autobuy: false,
        is_enterprise: ie,
        is_pdlp: true,
        referral_code: "",
        is_migration: false,
        lang: "en",
      };

      const res = await sendApiRequest(apiKey, path, payloadDict, idToken, "POST");

      if (res.status !== "SUCCESS") continue;

      const familyName = res.data.package_family?.name ?? "";
      if (familyName !== "") {
        familyData = res.data;
        console.log(`Success with is_enterprise=${ie}, migration_type=${mt}. Family name: ${familyName}`);
      }
    }
  }

  if (familyData === null) {
    console.log(`Failed to get valid family data for ${familyCode}`);
    return null;
  }

  return familyData;
}

export async function getFamilies(apiKey, tokens, packageCategoryCode) {
  console.log("Fetching families...");
  const path = "api/v8/xl-stores/families";
  const payloadDict = {
    migration_type: "",
    is_enterprise: false,
    is_shareable: false,
    package_category_code: packageCategoryCode,
    with_icon_url: true,
    is_migration: false,
    lang: "en",
  };

  const res = await sendApiRequest(apiKey, path, payloadDict, tokens.id_token, "POST");
  if (res.status !== "SUCCESS") {
    console.log(`Failed to get families for category ${packageCategoryCode}`);
    console.log(`Res:${JSON.stringify(res, null, 2)}`);
    await ask("Press Enter to continue...");
    return null;
  }
  return res.data;
}

export async function getPackage(
  apiKey,
  tokens,
  packageOptionCode,
  packageFamilyCode = "",
  packageVariantCode = "",
) {
  const path = "api/v8/xl-stores/options/detail";

  const rawPayload = {
    is_transaction_routine: false,
    migration_type: "NONE",
    package_family_code: packageFamilyCode,
    family_role_hub: "",
    is_autobuy: false,
    is_enterprise: false,
    is_shareable: false,
    is_migration: false,
    lang: "en",
    package_option_code: packageOptionCode,
    is_upsell_pdp: false,
    package_variant_code: packageVariantCode,
  };

  console.log("Fetching package...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (!("data" in res)) {
    console.log(JSON.stringify(res, null, 2));
    console.log("Error getting package:", res.error ?? "Unknown error");
    return null;
  }

  return res.data;
}

export async function getAddons(apiKey, tokens, packageOptionCode) {
  const path = "api/v8/xl-stores/options/addons-pinky-box";
  const rawPayload = {
    is_enterprise: false,
    lang: "en",
    package_option_code: packageOptionCode,
  };

  console.log("Fetching addons...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (!("data" in res)) {
    console.log("Error getting addons:", res.error ?? "Unknown error");
    return null;
  }

  return res.data;
}

export async function interceptPage(apiKey, tokens, optionCode, isEnterprise = false) {
  const path = "misc/api/v8/utility/intercept-page";
  const rawPayload = {
    is_enterprise: isEnterprise,
    lang: "en",
    package_option_code: optionCode,
  };

  console.log("Fetching intercept page...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if ("status" in res) {
    console.log(`Intercept status: ${res.status}`);
  } else {
    console.log("Intercept error");
  }
}

export async function loginInfo(apiKey, tokens, isEnterprise = false) {
  const path = "api/v8/auth/login";
  const rawPayload = {
    access_token: tokens.access_token,
    is_enterprise: isEnterprise,
    lang: "en",
  };

  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (!("data" in res)) {
    console.log(JSON.stringify(res, null, 2));
    console.log("Error getting package:", res.error ?? "Unknown error");
    return null;
  }

  return res.data;
}

export async function getPackageDetails(
  apiKey,
  tokens,
  familyCode,
  variantCode,
  optionOrder,
  isEnterprise = null,
  migrationType = null,
) {
  const familyData = await getFamily(apiKey, tokens, familyCode, isEnterprise, migrationType);
  if (!familyData) {
    console.log(`Gagal mengambil data family untuk ${familyCode}.`);
    return null;
  }

  const packageVariants = familyData.package_variants;
  let optionCode = null;
  for (const variant of packageVariants) {
    if (variant.package_variant_code === variantCode) {
      const packageOptions = variant.package_options;
      for (const option of packageOptions) {
        if (option.order === optionOrder) {
          optionCode = option.package_option_code;
          break;
        }
      }
    }
  }

  if (optionCode === null) {
    console.log("Gagal menemukan opsi paket yang sesuai.");
    return null;
  }

  const packageDetailsData = await getPackage(apiKey, tokens, optionCode);
  if (!packageDetailsData) {
    console.log("Gagal mengambil detail paket.");
    return null;
  }

  return packageDetailsData;
}

export async function getNotifications(apiKey, tokens) {
  const path = "api/v8/notification-non-grouping";
  const rawPayload = { is_enterprise: false, lang: "en" };

  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (typeof res === "object" && res !== null && res.status !== "SUCCESS") {
    console.log("Error getting notifications:", res.error ?? "Unknown error");
    return null;
  }

  return res;
}

export async function getNotificationDetail(apiKey, tokens, notificationId) {
  const path = "api/v8/notification/detail";
  const rawPayload = {
    is_enterprise: false,
    lang: "en",
    notification_id: notificationId,
  };

  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (typeof res === "object" && res !== null && res.status !== "SUCCESS") {
    console.log("Error getting notification detail:", res.error ?? "Unknown error");
    return null;
  }

  return res;
}

export async function getPendingTransaction(apiKey, tokens) {
  const path = "api/v8/profile";
  const rawPayload = { is_enterprise: false, lang: "en" };

  console.log("Fetching pending transactions...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
  return res.data;
}

export async function getTransactionHistory(apiKey, tokens) {
  const path = "payments/api/v8/transaction-history";
  const rawPayload = { is_enterprise: false, lang: "en" };

  console.log("Fetching transaction history...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
  return res.data;
}

export async function getTieringInfo(apiKey, tokens) {
  const path = "gamification/api/v8/loyalties/tiering/info";
  const rawPayload = { is_enterprise: false, lang: "en" };

  console.log("Fetching tiering info...");
  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");

  if (res) return res.data ?? {};
  return {};
}

export async function unsubscribe(
  apiKey,
  tokens,
  quotaCode,
  productDomain,
  productSubscriptionType,
) {
  const path = "api/v8/packages/unsubscribe";
  const rawPayload = {
    product_subscription_type: productSubscriptionType,
    quota_code: quotaCode,
    product_domain: productDomain,
    is_enterprise: false,
    unsubscribe_reason_code: "",
    lang: "en",
    family_member_id: "",
  };

  try {
    const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
    console.log(JSON.stringify(res, null, 4));

    if (res && res.code === "000") return true;
    return false;
  } catch {
    return false;
  }
}

export async function dashboardSegments(apiKey, tokens) {
  const path = "dashboard/api/v8/segments";
  const rawPayload = { access_token: tokens.access_token };

  const res = await sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
  return res;
}
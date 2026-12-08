// Port of app/client/registration.py
import { sendApiRequest } from "./engsel.js";

export async function validatePuk(apiKey, msisdn, puk) {
  const path = "api/v8/infos/validate-puk";
  const rawPayload = {
    is_enterprise: false,
    puk,
    is_enc: false,
    msisdn,
    lang: "en",
  };

  return sendApiRequest(apiKey, path, rawPayload, "", "POST");
}

export async function dukcapil(apiKey, msisdn, kk, nik) {
  const path = "api/v8/auth/regist/dukcapil";
  const rawPayload = { msisdn, kk, nik, lang: "en" };

  return sendApiRequest(apiKey, path, rawPayload, "", "POST");
}
// Port of app/client/store/redeemables.py
import { sendApiRequest } from "../engsel.js";

export async function getRedeemables(apiKey, tokens, isEnterprise = false) {
  const path = "api/v8/personalization/redeemables";
  const payload = { is_enterprise: isEnterprise, lang: "en" };

  const res = await sendApiRequest(apiKey, path, payload, tokens.id_token, "POST");
  if (res.status !== "SUCCESS") {
    console.log("Failed to fetch redemable.");
    console.log(`Error: ${JSON.stringify(res)}`);
    return null;
  }
  return res;
}
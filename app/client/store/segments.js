// Port of app/client/store/segments.py
import { sendApiRequest } from "../engsel.js";

export async function getSegments(apiKey, tokens, isEnterprise = false) {
  const path = "api/v8/configs/store/segments";
  const payload = { is_enterprise: isEnterprise, lang: "en" };

  const res = await sendApiRequest(apiKey, path, payload, tokens.id_token, "POST");
  if (res.status !== "SUCCESS") {
    console.log("Failed to fetch segments.");
    console.log(`Error: ${JSON.stringify(res)}`);
    return null;
  }
  return res;
}
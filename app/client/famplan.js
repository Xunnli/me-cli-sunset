// Port of app/client/famplan.py
import { sendApiRequest } from "./engsel.js";
import { formatQuotaByte } from "../menus/util.js";

export async function getFamilyData(apiKey, tokens) {
  const path = "sharings/api/v8/family-plan/member-info";
  const rawPayload = { group_id: 0, is_enterprise: false, lang: "en" };

  console.log("Fetching family data...");
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function validateMsisdn(apiKey, tokens, msisdn) {
  const path = "api/v8/auth/check-dukcapil";
  const rawPayload = {
    with_bizon: true,
    with_family_plan: true,
    is_enterprise: false,
    with_optimus: true,
    lang: "en",
    msisdn,
    with_regist_status: true,
    with_enterprise: true,
  };

  console.log(`Validating msisdn ${msisdn}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function changeMember(
  apiKey,
  tokens,
  parentAlias,
  alias,
  slotId,
  familyMemberId,
  newMsisdn,
) {
  const path = "sharings/api/v8/family-plan/change-member";
  const rawPayload = {
    parent_alias: parentAlias,
    is_enterprise: false,
    slot_id: slotId,
    alias,
    lang: "en",
    msisdn: newMsisdn,
    family_member_id: familyMemberId,
  };

  console.log(`Assigning slot ${slotId} to ${newMsisdn}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function removeMember(apiKey, tokens, familyMemberId) {
  const path = "sharings/api/v8/family-plan/remove-member";
  const rawPayload = {
    is_enterprise: false,
    family_member_id: familyMemberId,
    lang: "en",
  };

  console.log(`Removing family member ${familyMemberId}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function setQuotaLimit(apiKey, tokens, originalAllocation, newAllocation, familyMemberId) {
  const path = "sharings/api/v8/family-plan/allocate-quota";
  const rawPayload = {
    is_enterprise: false,
    member_allocations: [
      {
        new_text_allocation: 0,
        original_text_allocation: 0,
        original_voice_allocation: 0,
        original_allocation: originalAllocation,
        new_voice_allocation: 0,
        message: "",
        new_allocation: newAllocation,
        family_member_id: familyMemberId,
        status: "",
      },
    ],
    lang: "en",
  };

  const formattedNewAllocation = formatQuotaByte(newAllocation);

  console.log(
    `Setting quota limit for family member ${familyMemberId} to ${formattedNewAllocation} MB...`,
  );
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}
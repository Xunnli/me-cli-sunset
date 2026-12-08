// Port of app/client/circle.py
import { sendApiRequest } from "./engsel.js";
import { encryptCircleMsisdn } from "./encrypt.js";

export async function getGroupData(apiKey, tokens) {
  const path = "family-hub/api/v8/groups/status";
  const rawPayload = { is_enterprise: false, lang: "en" };

  console.log("Fetching group detail...");
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function getGroupMembers(apiKey, tokens, groupId) {
  const path = "family-hub/api/v8/members/info";
  const rawPayload = { group_id: groupId, is_enterprise: false, lang: "en" };

  console.log("Fetching group members...");
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function validateCircleMember(apiKey, tokens, msisdn) {
  const path = "family-hub/api/v8/members/validate";
  const encryptedMsisdn = encryptCircleMsisdn(apiKey, msisdn);
  const rawPayload = { msisdn: encryptedMsisdn, is_enterprise: false, lang: "en" };

  console.log(`Validating ${msisdn}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function inviteCircleMember(apiKey, tokens, msisdn, name, groupId, memberIdParent) {
  const path = "family-hub/api/v8/members/invite";
  const encryptedMsisdn = encryptCircleMsisdn(apiKey, msisdn);
  console.log(`Encrypted MSISDN: ${encryptedMsisdn}`);

  const rawPayload = {
    access_token: tokens.access_token,
    group_id: groupId,
    is_enterprise: false,
    members: [{ msisdn: encryptedMsisdn, name }],
    lang: "en",
    member_id_parent: memberIdParent,
  };

  console.log(`Inviting ${msisdn}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function removeCircleMember(
  apiKey,
  tokens,
  memberId,
  groupId,
  memberIdParent,
  isLastMember = false,
) {
  const path = "family-hub/api/v8/members/remove";
  const rawPayload = {
    member_id: memberId,
    group_id: groupId,
    is_enterprise: false,
    is_last_member: isLastMember,
    lang: "en",
    member_id_parent: memberIdParent,
  };

  console.log(`Removing member ${memberId} from Circle...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function acceptCircleInvitation(apiKey, tokens, groupId, memberId) {
  const path = "family-hub/api/v8/groups/accept-invitation";
  const rawPayload = {
    access_token: tokens.access_token,
    group_id: groupId,
    member_id: memberId,
    is_enterprise: false,
    lang: "en",
  };

  console.log(`Accepting invitation to Circle ${groupId}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function createCircle(apiKey, tokens, parentName, groupName, memberMsisdn, memberName) {
  const path = "family-hub/api/v8/groups/create";
  const rawPayload = {
    access_token: tokens.access_token,
    parent_name: parentName,
    group_name: groupName,
    is_enterprise: false,
    members: [{ msisdn: encryptCircleMsisdn(apiKey, memberMsisdn), name: memberName }],
    lang: "en",
  };

  console.log(`Creating Circle with member ${memberMsisdn}...`);
  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function spendingTracker(apiKey, tokens, parentSubsId, familyId) {
  const path = "gamification/api/v8/family-hub/spending-tracker";
  const rawPayload = {
    is_enterprise: false,
    parent_subs_id: parentSubsId,
    family_id: familyId,
    lang: "en",
  };

  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}

export async function getBonusData(apiKey, tokens, parentSubsId, familyId) {
  const path = "gamification/api/v8/family-hub/bonus/list";
  const rawPayload = {
    is_enterprise: false,
    parent_subs_id: parentSubsId,
    family_id: familyId,
    lang: "en",
  };

  return sendApiRequest(apiKey, path, rawPayload, tokens.id_token, "POST");
}
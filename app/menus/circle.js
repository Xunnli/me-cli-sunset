// Port of app/menus/circle.py
import { getPackagesByFamily, showPackageDetails } from "./package.js";
import { pause, clearScreen, formatQuotaByte } from "./util.js";
import {
  getGroupData,
  getGroupMembers,
  createCircle,
  validateCircleMember,
  inviteCircleMember,
  removeCircleMember,
  acceptCircleInvitation,
  spendingTracker,
  getBonusData,
} from "../client/circle.js";

import { AuthInstance } from "../service/auth.js";
import { decryptCircleMsisdn } from "../client/encrypt.js";
import { ask } from "../../lib/input.js";

const WIDTH = 55;

function center(text, width = WIDTH) {
  const len = [...text].length;
  if (len >= width) return text;
  const total = width - len;
  const left = Math.floor(total / 2);
  return " ".repeat(left) + text + " ".repeat(total - left);
}

function ymd(ts) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function formatNumber(n) {
  return Number(n).toLocaleString("en-US");
}

export async function showCircleCreation(apiKey, tokens) {
  clearScreen();
  console.log("Create a new Circle");
  console.log("-".repeat(WIDTH));

  const parentName = await ask("Enter your name (Parent): ");
  const groupName = await ask("Enter Circle name: ");
  const memberMsisdn = await ask("Enter initial member's MSISDN (e.g., 6281234567890): ");
  const memberName = await ask("Enter initial member's name: ");

  const createRes = await createCircle(apiKey, tokens, parentName, groupName, memberMsisdn, memberName);

  console.log("Server Response:");
  console.log(JSON.stringify(createRes, null, 2));

  await pause();
}

export async function showBonusList(apiKey, tokens, parentSubsId, familyId) {
  let inCircleBonusMenu = true;

  while (inCircleBonusMenu) {
    clearScreen();

    console.log("Fetching bonus data...");
    const bonusData = await getBonusData(apiKey, tokens, parentSubsId, familyId);
    if (bonusData.status !== "SUCCESS") {
      console.log("Failed to fetch bonus data.");
      await pause();
      return;
    }

    const bonusList = bonusData.data?.bonuses ?? [];
    if (!bonusList || bonusList.length === 0) {
      console.log("No bonus data available.");
      await pause();
      return;
    }

    console.log("=".repeat(WIDTH));
    console.log(center("Circle Bonus List"));
    console.log("=".repeat(WIDTH));

    let idx = 1;
    for (const bonus of bonusList) {
      const bonusName = bonus.name ?? "N/A";
      const bonusType = bonus.bonus_type ?? "N/A";
      const actionType = bonus.action_type ?? "N/A";
      const actionParam = bonus.action_param ?? "N/A";

      console.log(`${idx}. ${bonusName} | Type: ${bonusType}`);
      console.log(`   Action: ${actionType} | Param: ${actionParam}`);
      idx += 1;
    }

    console.log("-".repeat(WIDTH));
    console.log("Options:");
    console.log("-".repeat(WIDTH));
    console.log("Enter the number of the bonus to view detail.");
    console.log("00. Back");

    const choice = await ask("Pilih opsi: ");
    if (choice === "00") {
      inCircleBonusMenu = false;
    } else {
      const bonusNumber = parseInt(choice, 10);
      if (Number.isNaN(bonusNumber) || bonusNumber < 1 || bonusNumber > bonusList.length) {
        console.log("Invalid bonus number.");
        await pause();
        continue;
      }

      const selectedBonus = bonusList[bonusNumber - 1];
      const actionType = selectedBonus.action_type ?? "N/A";
      const actionParam = selectedBonus.action_param ?? "N/A";

      if (actionType === "PLP") {
        await getPackagesByFamily(actionParam);
      } else if (actionType === "PDP") {
        await showPackageDetails(apiKey, tokens, actionParam, false);
      } else {
        console.log("=".repeat(WIDTH));
        console.log("Unhandled Action Type");
        console.log(`Action type: ${actionType}\nParam: ${actionParam}`);
        await pause();
      }
    }
  }
}

export async function showCircleInfo(apiKey, tokens) {
  let inCircleMenu = true;
  const user = await AuthInstance.getActiveUser();
  const myMsisdn = user?.number ?? "";

  while (inCircleMenu) {
    clearScreen();
    const groupRes = await getGroupData(apiKey, tokens);
    if (groupRes.status !== "SUCCESS") {
      console.log("Failed to fetch circle data.");
      await pause();
      return;
    }

    const groupData = groupRes.data ?? {};
    const groupId = groupData.group_id ?? ""; // or family_id

    if (groupId === "") {
      console.log("You are not part of any Circle.");

      const createNew = await ask("Do you want to create a new Circle? (y/n): ");
      if (createNew.toLowerCase() === "y") {
        await showCircleCreation(apiKey, tokens);
        continue;
      } else {
        await pause();
        return;
      }
    }

    const groupStatus = groupData.group_status ?? "N/A";
    if (groupStatus === "BLOCKED") {
      console.log("This Circle is currently blocked.");
      await pause();
      return;
    }

    const groupName = groupData.group_name ?? "N/A";
    const ownerName = groupData.owner_name ?? "N/A";

    const membersRes = await getGroupMembers(apiKey, tokens, groupId);
    if (membersRes.status !== "SUCCESS") {
      console.log("Failed to fetch circle members.");
      await pause();
      return;
    }

    const membersData = membersRes.data ?? {};
    const members = membersData.members ?? [];
    if (members.length === 0) {
      console.log("No members found in the Circle.");
      await pause();
      return;
    }

    let parentMemberId = "";
    let parentSubsId = "";
    let parrentMsisdn = "";
    for (const member of members) {
      if ((member.member_role ?? "") === "PARENT") {
        parentMemberId = member.member_id ?? "";
        parentSubsId = member.subscriber_number ?? "";
        const parrentMsisdnEncrypted = member.msisdn ?? "";
        parrentMsisdn = decryptCircleMsisdn(apiKey, parrentMsisdnEncrypted);
      }
    }

    const packageData = membersData.package ?? {};
    const packageName = packageData.name ?? "N/A";
    const benefit = packageData.benefit ?? {};
    const allocationByte = benefit.allocation ?? 0;
    const consumptionByte = benefit.consumption ?? 0;
    const remainingByte = benefit.remaining ?? 0;

    const formattedAllocation = formatQuotaByte(allocationByte);
    const formattedConsumption = formatQuotaByte(consumptionByte);
    const formattedRemaining = formatQuotaByte(remainingByte);

    // Spending Tracker
    const spendingRes = await spendingTracker(apiKey, tokens, parentSubsId, groupId);
    if (spendingRes.status !== "SUCCESS") {
      console.log("Failed to fetch spending tracker data.");
      console.log(spendingRes);
      await pause();
      return;
    }

    const spendingData = spendingRes.data ?? {};
    const spend = spendingData.spend ?? 0;
    const target = spendingData.target ?? 0;

    clearScreen();

    console.log("=".repeat(WIDTH));
    console.log(center(`Circle: ${groupName} (${groupStatus})`));
    console.log(center(`Owner: ${ownerName} ${parrentMsisdn}`));
    console.log("-".repeat(WIDTH));
    console.log(
      center(`Package: ${packageName} | ${formattedRemaining} / ${formattedAllocation}`),
    );
    console.log("-".repeat(WIDTH));
    console.log(center(`Spending: Rp${formatNumber(spend)} / Rp${formatNumber(target)}`));
    console.log("=".repeat(WIDTH));

    console.log("Members:");
    let idx = 1;
    for (const member of members) {
      const encryptedMsisdn = member.msisdn ?? "";
      const msisdn = decryptCircleMsisdn(apiKey, encryptedMsisdn);

      const memberId = member.member_id ?? "";
      const memberRole = member.member_role ?? "N/A";
      const memberSubsNumber = member.subscriber_number ?? "";

      const joinDateTs = member.join_date ?? 0;
      const slotType = member.slot_type ?? "N/A";
      const memberName = member.member_name ?? "N/A";
      const memberAllocationByte = member.allocation ?? 0;
      const memberRemainingByte = member.remaining ?? 0;
      const memberStatus = member.status ?? "N/A";

      let formattedMsisdn = `${msisdn}`;
      if (msisdn === "") {
        formattedMsisdn = "<No Number>";
      }

      let meMark = "";
      if (String(msisdn) === String(myMsisdn)) {
        meMark = "(You)";
      }

      const memberType = memberRole === "PARENT" ? "Parent" : "Member";
      const formatedQuotaAllocated = formatQuotaByte(memberAllocationByte);
      const formatedQuotaUsed = formatQuotaByte(memberAllocationByte - memberRemainingByte);
      console.log(`${idx}. ${formattedMsisdn} (${memberName}) | ${memberType} ${meMark}`);
      console.log(
        `   Joined: ${ymd(joinDateTs)} | Slot Type: ${slotType} | Status: ${memberStatus}`,
      );
      console.log(`   Usage: ${formatedQuotaUsed} / ${formatedQuotaAllocated}`);

      console.log("-".repeat(WIDTH));
      idx += 1;
    }

    console.log("-".repeat(WIDTH));
    console.log("Options:");
    console.log("-".repeat(WIDTH));
    console.log("1. Invite Member to Circle");
    console.log("del <number> - Remove Member from Circle (e.g., del 1)");
    console.log("acc <number> - Accept Invitation / Force Accept Member");
    console.log("2. View Circle Bonus List");
    console.log("00. Kembali ke menu utama");
    const choice = await ask("Pilih opsi: ");
    if (choice === "00") {
      inCircleMenu = false;
    } else if (choice === "1") {
      const msisdnToInvite = await ask(
        "Enter the MSISDN of the member to invite (e.g., 6281234567890): ",
      );
      const validateRes = await validateCircleMember(apiKey, tokens, msisdnToInvite);
      if (validateRes.status === "SUCCESS") {
        if ((validateRes.data?.response_code ?? "") !== "200-2001") {
          console.log(
            `Cannot invite ${msisdnToInvite}: ${validateRes.data?.message ?? "Unknown error"}`,
          );
          await pause();
          continue;
        }
      }

      const memberName = await ask("Enter the name of the member to invite: ");

      const inviteRes = await inviteCircleMember(
        apiKey,
        tokens,
        msisdnToInvite,
        memberName,
        groupId,
        parentMemberId,
      );
      if (inviteRes.status === "SUCCESS") {
        if ((inviteRes.data?.response_code ?? "") === "200-00") {
          console.log(`Invitation sent to ${msisdnToInvite} successfully.`);
        } else {
          console.log(
            `Failed to invite ${msisdnToInvite}: ${inviteRes.data?.message ?? "Unknown error"}`,
          );
        }
      }
      await pause();
    } else if (choice.startsWith("del ")) {
      try {
        const memberNumber = parseInt(choice.split(" ")[1], 10);
        if (Number.isNaN(memberNumber) || memberNumber < 1 || memberNumber > members.length) {
          console.log("Invalid member number.");
          await pause();
          continue;
        }
        const memberToRemove = members[memberNumber - 1];

        // Prevent removing parent
        if ((memberToRemove.member_role ?? "") === "PARENT") {
          console.log("Cannot remove the parent member from the Circle.");
          await pause();
          continue;
        }

        const memberId = memberToRemove.member_id ?? "";

        // Prevent removing last member
        const isLastMember = members.length === 2;
        if (isLastMember) {
          console.log("Cannot remove the last member from the Circle.");
          await pause();
          continue;
        }

        const msisdnToRemove = decryptCircleMsisdn(apiKey, memberToRemove.msisdn ?? "");
        const confirm = await ask(
          `Are you sure you want to remove ${msisdnToRemove} from the Circle? (y/n): `,
        );
        if (confirm.toLowerCase() !== "y") {
          console.log("Removal cancelled.");
          await pause();
          continue;
        }

        const removeRes = await removeCircleMember(
          apiKey,
          tokens,
          memberId,
          groupId,
          parentMemberId,
          isLastMember,
        );
        if (removeRes.status === "SUCCESS") {
          console.log(`${msisdnToRemove} has been removed from the Circle.`);
          console.log(JSON.stringify(removeRes, null, 2));
        } else {
          console.log(`Error: ${JSON.stringify(removeRes)}`);
        }
      } catch (e) {
        console.log("Invalid input format for deletion.");
      }
      await pause();
    } else if (choice.startsWith("acc ")) {
      try {
        const memberNumber = parseInt(choice.split(" ")[1], 10);
        if (Number.isNaN(memberNumber) || memberNumber < 1 || memberNumber > members.length) {
          console.log("Invalid member number.");
          await pause();
          continue;
        }
        const memberToAccept = members[memberNumber - 1];

        const memberStatus = memberToAccept.status ?? "";
        if (memberStatus !== "INVITED") {
          console.log("This member is not in an invited state.");
          await pause();
          continue;
        }

        const memberId = memberToAccept.member_id ?? "";
        const msisdnToAccept = decryptCircleMsisdn(apiKey, memberToAccept.msisdn ?? "");
        const confirm = await ask(
          `Do you want to accept the invitation for ${msisdnToAccept}? (y/n): `,
        );
        if (confirm.toLowerCase() !== "y") {
          console.log("Acceptance cancelled.");
          await pause();
          continue;
        }

        const acceptRes = await acceptCircleInvitation(apiKey, tokens, groupId, memberId);

        if (acceptRes.status === "SUCCESS") {
          console.log(`Invitation for ${msisdnToAccept} has been accepted.`);
          console.log(JSON.stringify(acceptRes, null, 2));
        } else {
          console.log(`Error: ${JSON.stringify(acceptRes)}`);
        }
      } catch (e) {
        console.log("Invalid input format for acceptance.");
      }
      await pause();
    } else if (choice === "2") {
      await showBonusList(apiKey, tokens, parentSubsId, groupId);
    }
  }
}
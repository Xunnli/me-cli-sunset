// Port of app/menus/famplan.py
import { pause, clearScreen, formatQuotaByte } from "./util.js";
import {
  getFamilyData,
  changeMember,
  removeMember,
  setQuotaLimit,
  validateMsisdn,
} from "../client/famplan.js";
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

export async function showFamilyInfo(apiKey, tokens) {
  let inFamilyMenu = true;
  while (inFamilyMenu) {
    clearScreen();
    const res = await getFamilyData(apiKey, tokens);
    if (!res || !res.data) {
      console.log("Failed to get family data.");
      await pause();
      return;
    }

    const familyDetail = res.data;
    const planType = familyDetail.member_info.plan_type;

    if (planType === "") {
      console.log("You are not family plan organizer.");
      await pause();
      return;
    }

    const parentMsisdn = familyDetail.member_info.parent_msisdn;
    const members = familyDetail.member_info.members;
    const empytSlots = members.filter((slot) => (slot.msisdn ?? "") === "");

    const totalQuotaByte = familyDetail.member_info.total_quota ?? 0;
    const remainingQuotaByte = familyDetail.member_info.remaining_quota ?? 0;

    const totalQuotaHuman = formatQuotaByte(totalQuotaByte);
    const remainingQuotaHuman = formatQuotaByte(remainingQuotaByte);

    const endDateTs = familyDetail.member_info.end_date ?? 0;
    const endDate = ymd(endDateTs);

    clearScreen();
    console.log("-".repeat(WIDTH));
    console.log(center(`Plan: ${planType} | Parent: ${parentMsisdn}`));
    console.log(center(`Shared Quota: ${remainingQuotaHuman} / ${totalQuotaHuman} | Exp: ${endDate}`));
    console.log("-".repeat(WIDTH));

    console.log(`Members: ${members.length - empytSlots.length}/${members.length}:`);
    let idx = 1;
    for (const member of members) {
      console.log("-".repeat(WIDTH));
      const msisdn = member.msisdn ?? "N/A";
      let formattedMsisdn = `${msisdn}`;
      if (msisdn === "") {
        formattedMsisdn = "<Empty Slot>";
      }

      const alias = member.alias ?? "N/A";
      const slotId = member.slot_id ?? "N/A";
      const familyMemberId = member.family_member_id ?? "N/A";
      const memberType = member.member_type ?? "N/A";
      const memberEndDateTs = member.usage?.quota_expired_at ?? 0;

      const quotaAllocatedByte = member.usage?.quota_allocated ?? 0;
      const formatedQuotaAllocated = formatQuotaByte(quotaAllocatedByte);

      const addChances = member.add_chances ?? 0;
      const totalAddChances = member.total_add_chances ?? 0;

      const quotaUsedByte = member.usage?.quota_used ?? 0;
      const formatedQuotaUsed = formatQuotaByte(quotaUsedByte);

      const memberEndDate = memberEndDateTs ? ymd(memberEndDateTs) : "N/A";
      console.log(
        `${idx}. ${formattedMsisdn} (${alias}) | ${memberType} | Add Chances: ${addChances}/${totalAddChances}`,
      );
      console.log(`   Usage: ${formatedQuotaUsed} / ${formatedQuotaAllocated}`);
      idx += 1;
    }
    console.log("-".repeat(WIDTH));
    console.log("");

    console.log("-".repeat(WIDTH));
    console.log("Options:");
    console.log("-".repeat(WIDTH));
    console.log("1. Change Member");

    console.log("-".repeat(WIDTH));
    console.log(
      "limit <Slot Number> <Quota limit in MB>. Set Quota limit for member.\n  Example: limit 2 1024 (to set 1024 MB quota for member in slot 2)",
    );

    console.log("-".repeat(WIDTH));
    console.log(
      "del <Slot Number>. Remove member from slot.\n  Example: del 3 (to remove member in slot 3)",
    );

    console.log("-".repeat(WIDTH));
    console.log("00. Back to Main Menu");

    console.log("-".repeat(WIDTH));

    const choice = (await ask("Enter your choice: ")).trim();
    if (choice === "1") {
      const slotIdx = (await ask("Enter the slot number: ")).trim();
      const targetMsisdn = (
        await ask("Enter the new member's phone number (start with 62): ")
      ).trim();
      const parentAlias = (await ask("Enter your alias: ")).trim();
      const childAlias = (await ask("Enter the new member's alias: ")).trim();

      try {
        const slotIdxInt = parseInt(slotIdx, 10);
        if (Number.isNaN(slotIdxInt) || slotIdxInt < 1 || slotIdxInt > members.length) {
          console.log("Invalid slot number.");
          await pause();
          return;
        }

        if ((members[slotIdxInt - 1].msisdn ?? "") !== "") {
          console.log("Selected slot is not empty. Cannot change member.");
          await pause();
          return;
        }

        const familyMemberId = members[slotIdxInt - 1].family_member_id;
        const slotId = members[slotIdxInt - 1].slot_id;

        // Checking MSISDN
        const validationRes = await validateMsisdn(apiKey, tokens, targetMsisdn);
        if ((validationRes.status ?? "").toLowerCase() !== "success") {
          console.log(`MSISDN validation failed: ${JSON.stringify(validationRes, null, 2)}`);
          await pause();
          return;
        }
        console.log("MSISDN validation successful.");

        const targetFamilyPlanRole = validationRes.data?.family_plan_role ?? "";
        if (targetFamilyPlanRole !== "NO_ROLE") {
          console.log(
            `${targetMsisdn} is already part of another family plan with role ${targetFamilyPlanRole}.`,
          );
          await pause();
          return;
        }

        const isContinue = (
          await ask(`Are you sure you want to assign ${targetMsisdn} to slot ${slotIdxInt}? (y/n): `)
        )
          .trim()
          .toLowerCase();
        if (isContinue !== "y") {
          console.log("Operation cancelled by user.");
          await pause();
          return;
        }

        const changeMemberRes = await changeMember(
          apiKey,
          tokens,
          parentAlias,
          childAlias,
          slotId,
          familyMemberId,
          targetMsisdn,
        );
        if ((changeMemberRes.status ?? "") === "SUCCESS") {
          console.log("Member changed successfully.");
        } else {
          console.log(
            `Failed to change member: ${changeMemberRes.message ?? "Unknown error"}`,
          );
        }

        console.log(JSON.stringify(changeMemberRes, null, 4));
      } catch (e) {
        console.log("Invalid input. Please enter a valid slot number.");
      }
      await pause();
    } else if (choice.startsWith("del ")) {
      const parts = choice.split(" ");
      const slotNum = parts.slice(1).join(" ");
      try {
        const slotIdxInt = parseInt(slotNum, 10);
        if (Number.isNaN(slotIdxInt) || slotIdxInt < 1 || slotIdxInt > members.length) {
          console.log("Invalid slot number.");
          await pause();
          return;
        }

        const member = members[slotIdxInt - 1];
        if ((member.msisdn ?? "") === "") {
          console.log("Selected slot is already empty.");
          await pause();
          return;
        }

        const isContinue = (
          await ask(
            `Are you sure you want to remove member ${member.msisdn ?? ""} from slot ${slotIdxInt}? (y/n): `,
          )
        )
          .trim()
          .toLowerCase();
        if (isContinue !== "y") {
          console.log("Operation cancelled by user.");
          await pause();
          return;
        }

        const familyMemberId = member.family_member_id;
        const res2 = await removeMember(apiKey, tokens, familyMemberId);
        if ((res2.status ?? "") === "SUCCESS") {
          console.log("Member removed successfully.");
        } else {
          console.log(`Failed to remove member: ${res2.message ?? "Unknown error"}`);
        }

        console.log(JSON.stringify(res2, null, 4));
      } catch (e) {
        console.log("Invalid input. Please enter a valid slot number.");
      }
      await pause();
    } else if (choice.startsWith("limit ")) {
      const parts = choice.split(" ");
      const slotNum = parts[1];
      const newQuotaMb = parts[2];
      try {
        const slotIdxInt = parseInt(slotNum, 10);
        const newQuotaMbInt = parseInt(newQuotaMb, 10);
        if (Number.isNaN(slotIdxInt) || slotIdxInt < 1 || slotIdxInt > members.length) {
          console.log("Invalid slot number.");
          await pause();
          return;
        }

        const member = members[slotIdxInt - 1];
        if ((member.msisdn ?? "") === "") {
          console.log("Selected slot is empty. Cannot set quota limit.");
          await pause();
          return;
        }

        const familyMemberId = member.family_member_id;
        const originalAllocationByte = member.usage?.quota_allocated ?? 0;
        const newAllocationByte = newQuotaMbInt * 1024 * 1024;

        const res3 = await setQuotaLimit(
          apiKey,
          tokens,
          originalAllocationByte,
          newAllocationByte,
          familyMemberId,
        );
        if ((res3.status ?? "") === "SUCCESS") {
          console.log("Quota limit set successfully.");
        } else {
          console.log(`Failed to set quota limit: ${res3.message ?? "Unknown error"}`);
        }

        console.log(JSON.stringify(res3, null, 4));
      } catch (e) {
        console.log("Invalid input. Please enter a valid slot number.");
      }
      await pause();
    } else if (choice === "00") {
      inFamilyMenu = false;
    }
  }
}
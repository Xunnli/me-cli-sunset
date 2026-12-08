// Port of app/menus/store/redemables.py
import { getRedeemables } from "../../client/store/redeemables.js";
import { AuthInstance } from "../../service/auth.js";
import { clearScreen, pause } from "../util.js";
import { showPackageDetails, getPackagesByFamily } from "../package.js";
import { ask } from "../../../lib/input.js";

const WIDTH = 55;

function formatDate(ts) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function showRedeemablesMenu(isEnterprise = false) {
  let inRedeemablesMenu = true;
  while (inRedeemablesMenu) {
    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();

    console.log("Fetching redeemables...");
    const redeemablesRes = await getRedeemables(apiKey, tokens, isEnterprise);
    if (!redeemablesRes) {
      console.log("No redeemables found.");
      inRedeemablesMenu = false;
      continue;
    }

    const categories = redeemablesRes?.data?.categories ?? [];

    clearScreen();

    console.log("=".repeat(WIDTH));
    console.log("Redeemables:");
    console.log("=".repeat(WIDTH));

    const packages = {};
    let i = 0;
    for (const category of categories) {
      const categoryName = category.category_name ?? "N/A";
      const categoryCode = category.category_code ?? "N/A";
      const redemables = category.redeemables ?? [];

      const letter = String.fromCharCode(65 + i);
      console.log("-".repeat(WIDTH));
      console.log(`${letter}. Category: ${categoryName}`);
      console.log(`Code: ${categoryCode}`);
      console.log("-".repeat(WIDTH));

      if (redemables.length === 0) {
        console.log("  No redeemables in this category.");
        i += 1;
        continue;
      }

      let j = 0;
      for (const redemable of redemables) {
        const name = redemable.name ?? "N/A";
        const validUntil = redemable.valid_until ?? 0;
        const validUntilDate = formatDate(validUntil);

        const actionParam = redemable.action_param ?? "";
        const actionType = redemable.action_type ?? "";

        packages[`${letter.toLowerCase()}${j + 1}`] = {
          action_param: actionParam,
          action_type: actionType,
        };

        console.log(`  ${letter}${j + 1}. ${name}`);
        console.log(`     Valid Until: ${validUntilDate}`);
        console.log(`     Action Type: ${actionType}`);
        console.log("-".repeat(WIDTH));
        j += 1;
      }
      i += 1;
    }

    console.log("00. Back");
    console.log("=".repeat(WIDTH));
    console.log("Enter your choice to view package details (e.g., A1, B2): ");

    const choice = await ask("");
    if (choice === "00") {
      inRedeemablesMenu = false;
      continue;
    }
    const selectedPkg = packages[choice.toLowerCase()] ?? null;
    if (!selectedPkg) {
      console.log("Invalid choice. Please enter a valid package code.");
      await pause();
      continue;
    }
    const actionParam = selectedPkg.action_param;
    const actionType = selectedPkg.action_type;

    if (actionType === "PLP") {
      await getPackagesByFamily(actionParam, isEnterprise, "");
    } else if (actionType === "PDP") {
      await showPackageDetails(apiKey, tokens, actionParam, isEnterprise);
    } else {
      console.log("=".repeat(WIDTH));
      console.log("Unhandled Action Type");
      console.log(`Action type: ${actionType}\nParam: ${actionParam}`);
      await pause();
    }
  }
}
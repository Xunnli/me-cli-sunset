// Port of app/menus/store/segments.py
import { getSegments } from "../../client/store/segments.js";
import { clearScreen, pause } from "../util.js";
import { AuthInstance } from "../../service/auth.js";
import { showPackageDetails } from "../package.js";
import { ask } from "../../../lib/input.js";

const WIDTH = 55;

export async function showStoreSegmentsMenu(isEnterprise = false) {
  let inStoreSegmentsMenu = true;
  while (inStoreSegmentsMenu) {
    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();

    console.log("Fetching store segments...");
    const segmentsRes = await getSegments(apiKey, tokens, isEnterprise);
    if (!segmentsRes) {
      console.log("No segments found.");
      inStoreSegmentsMenu = false;
      continue;
    }

    const segments = segmentsRes?.data?.store_segments ?? [];

    clearScreen();

    console.log("=".repeat(WIDTH));
    console.log("Store Segments:");
    console.log("=".repeat(WIDTH));

    const packages = {};
    let i = 0;
    for (const segment of segments) {
      const name = segment.title ?? "N/A";
      const banners = segment.banners ?? [];

      const letter = String.fromCharCode(65 + i);
      console.log("-".repeat(WIDTH));
      console.log(`${letter}. Banner: ${name}`);
      console.log("-".repeat(WIDTH));

      let j = 0;
      for (const banner of banners) {
        const discountedPrice = banner.discounted_price ?? "N/A";
        const title = banner.title ?? "N/A";
        const validity = banner.validity ?? "N/A";
        const familyName = banner.family_name ?? "N/A";

        const actionParam = banner.action_param ?? "";
        const actionType = banner.action_type ?? "";

        packages[`${letter.toLowerCase()}${j + 1}`] = {
          action_param: actionParam,
          action_type: actionType,
        };

        console.log(`  ${letter}${j + 1}. ${familyName} - ${title}`);
        console.log(`     Price: Rp${discountedPrice}`);
        console.log(`     Validity: ${validity}`);
        console.log("-".repeat(WIDTH));
        j += 1;
      }
      i += 1;
    }

    console.log("00. Back to Main Menu");
    console.log("=".repeat(WIDTH));
    const choice = await ask("Enter your choice to view package details (e.g., A1, B2): ");
    if (choice === "00") {
      inStoreSegmentsMenu = false;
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

    if (actionType === "PDP") {
      await showPackageDetails(apiKey, tokens, actionParam, isEnterprise);
    } else {
      console.log("=".repeat(WIDTH));
      console.log("Unhandled Action Type");
      console.log(`Action type: ${actionType}\nParam: ${actionParam}`);
      await pause();
    }
  }
}
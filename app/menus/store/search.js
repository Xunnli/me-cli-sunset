// Port of app/menus/store/search.py
import { getFamilyList, getStorePackages } from "../../client/store/search.js";
import { getPackagesByFamily, showPackageDetails } from "../package.js";
import { clearScreen, pause } from "../util.js";
import { AuthInstance } from "../../service/auth.js";
import { ask } from "../../../lib/input.js";

const WIDTH = 55;

export async function showFamilyListMenu(subsType = "PREPAID", isEnterprise = false) {
  let inFamilyListMenu = true;
  while (inFamilyListMenu) {
    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();

    console.log("Fetching family list...");
    const familyListRes = await getFamilyList(apiKey, tokens, subsType, isEnterprise);
    if (!familyListRes) {
      console.log("No family list found.");
      inFamilyListMenu = false;
      continue;
    }

    const familyList = familyListRes?.data?.results ?? [];

    clearScreen();

    console.log("=".repeat(WIDTH));
    console.log("Family List:");
    console.log("=".repeat(WIDTH));

    let i = 0;
    for (const family of familyList) {
      const familyName = family.label ?? "N/A";
      const familyCode = family.id ?? "N/A";

      console.log(`${i + 1}. ${familyName}`);
      console.log(`   Family code: ${familyCode}`);
      console.log("-".repeat(WIDTH));
      i += 1;
    }

    console.log("00. Back to Main Menu");
    console.log("Input the number to view packages in that family.");
    const choice = await ask("Enter your choice: ");
    if (choice === "00") {
      inFamilyListMenu = false;
    }

    if (/^\d+$/.test(choice) && parseInt(choice, 10) > 0 && parseInt(choice, 10) <= familyList.length) {
      const selectedFamily = familyList[parseInt(choice, 10) - 1];
      const familyCode = selectedFamily.id ?? "";
      const familyName = selectedFamily.label ?? "N/A";

      console.log(`Fetching packages for family: ${familyName}...`);
      await getPackagesByFamily(familyCode);
    }
  }

  await pause();
}

export async function showStorePackagesMenu(subsType = "PREPAID", isEnterprise = false) {
  let inStorePackagesMenu = true;
  while (inStorePackagesMenu) {
    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();

    console.log("Fetching store packages...");
    const storePackagesRes = await getStorePackages(apiKey, tokens, subsType, isEnterprise);
    if (!storePackagesRes) {
      console.log("No store packages found.");
      inStorePackagesMenu = false;
      continue;
    }

    const storePackages = storePackagesRes?.data?.results_price_only ?? [];

    clearScreen();

    console.log("=".repeat(WIDTH));
    console.log("Store Packages:");
    console.log("=".repeat(WIDTH));

    const packages = {};
    let i = 0;
    for (const pkg of storePackages) {
      const title = pkg.title ?? "N/A";

      const originalPrice = pkg.original_price ?? 0;
      const discountedPrice = pkg.discounted_price ?? 0;

      let price = originalPrice;
      if (discountedPrice > 0) {
        price = discountedPrice;
      }

      const validity = pkg.validity ?? "N/A";
      const familyName = pkg.family_name ?? "N/A";

      const actionType = pkg.action_type ?? "";
      const actionParam = pkg.action_param ?? "";

      packages[`${i + 1}`] = {
        action_type: actionType,
        action_param: actionParam,
      };

      console.log(`${i + 1}. ${title}`);
      console.log(`   Family: ${familyName}`);
      console.log(`   Price: Rp${price}`);
      console.log(`   Validity: ${validity}`);
      console.log("-".repeat(WIDTH));
      i += 1;
    }

    console.log("00. Back to Main Menu");
    console.log("Input the number to view package details.");
    const choice = await ask("Enter your choice: ");
    if (choice === "00") {
      inStorePackagesMenu = false;
    } else if (choice in packages) {
      const selectedPackage = packages[choice];

      const actionType = selectedPackage.action_type;
      const actionParam = selectedPackage.action_param;

      if (actionType === "PDP") {
        await showPackageDetails(apiKey, tokens, actionParam, isEnterprise);
      } else {
        console.log("=".repeat(WIDTH));
        console.log("Unhandled Action Type");
        console.log(`Action type: ${actionType}\nParam: ${actionParam}`);
        await pause();
      }
    } else {
      console.log("Invalid choice. Please enter a valid package number.");
      await pause();
    }
  }
}
// Port of main.py
import "dotenv/config";

import { checkForUpdates } from "./app/service/git.js";
import { clearScreen, pause } from "./app/menus/util.js";
import { getBalance, getTieringInfo } from "./app/client/engsel.js";
import { validateMsisdn } from "./app/client/famplan.js";
import { showTransactionHistory } from "./app/menus/payment.js";
import { AuthInstance } from "./app/service/auth.js";
import { showBookmarkMenu } from "./app/menus/bookmark.js";
import { showAccountMenu } from "./app/menus/account.js";
import {
  fetchMyPackages,
  getPackagesByFamily,
  showPackageDetails,
} from "./app/menus/package.js";
import { showHotMenu, showHotMenu2 } from "./app/menus/hot.js";
import { showFamilyCodesMenu } from "./app/menus/family_codes.js";
import { enterSentryMode } from "./app/service/sentry.js";
import { purchaseByFamily } from "./app/menus/purchase.js";
import { showFamilyInfo } from "./app/menus/famplan.js";
import { showCircleInfo } from "./app/menus/circle.js";
import { showNotificationMenu } from "./app/menus/notification.js";
import { showStoreSegmentsMenu } from "./app/menus/store/segments.js";
import { showFamilyListMenu, showStorePackagesMenu } from "./app/menus/store/search.js";
import { showRedeemablesMenu } from "./app/menus/store/redemables.js";
import { dukcapil } from "./app/client/registration.js";

import { ask, closeInput, EOFError } from "./lib/input.js";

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

function showMainMenu(profile) {
  clearScreen();
  console.log("=".repeat(WIDTH));
  const expiredAtDt = ymd(profile.balance_expired_at);
  console.log(center(`Nomor: ${profile.number} | Type: ${profile.subscription_type}`));
  console.log(center(`Pulsa: Rp ${profile.balance} | Aktif sampai: ${expiredAtDt}`));
  console.log(center(`${profile.point_info}`));
  console.log("=".repeat(WIDTH));
  console.log("Menu:");
  console.log("1. Login/Ganti akun");
  console.log("2. Lihat Paket Saya");
  console.log("3. Beli Paket 🔥 HOT 🔥");
  console.log("4. Beli Paket 🔥 HOT-2 🔥");
  console.log("5. Beli Paket Berdasarkan Option Code");
  console.log("6. Beli Paket Berdasarkan Family Code");
  console.log("7. Beli Semua Paket di Family Code (loop)");
  console.log("8. Riwayat Transaksi");
  console.log("9. Family Plan/Akrab Organizer");
  console.log("10. Circle");
  console.log("11. Store Segments");
  console.log("12. Store Family List");
  console.log("13. Store Packages");
  console.log("14. Redemables");
  console.log("15. Family Codes");
  console.log("R. Register");
  console.log("N. Notifikasi");
  console.log("V. Validate msisdn");
  console.log("00. Bookmark Paket");
  console.log("99. Tutup aplikasi");
  console.log("-------------------------------------------------------");
}

async function main() {
  while (true) {
    const activeUser = await AuthInstance.getActiveUser();

    // Logged in
    if (activeUser !== null) {
      const balance = await getBalance(AuthInstance.apiKey, activeUser.tokens.id_token);
      const balanceRemaining = balance.remaining;
      const balanceExpiredAt = balance.expired_at;

      let pointInfo = "Points: N/A | Tier: N/A";

      if (activeUser.subscription_type === "PREPAID") {
        const tieringData = await getTieringInfo(AuthInstance.apiKey, activeUser.tokens);
        const tier = tieringData.tier ?? 0;
        const currentPoint = tieringData.current_point ?? 0;
        pointInfo = `Points: ${currentPoint} | Tier: ${tier}`;
      }

      const profile = {
        number: activeUser.number,
        subscriber_id: activeUser.subscriber_id,
        subscription_type: activeUser.subscription_type,
        balance: balanceRemaining,
        balance_expired_at: balanceExpiredAt,
        point_info: pointInfo,
      };

      showMainMenu(profile);

      const choice = await ask("Pilih menu: ");
      // stdin closed (Ctrl-D / piped EOF): exit gracefully like Python.
      if (choice === null) {
        console.log("\nExiting the application.");
        closeInput();
        process.exit(0);
      }
      // Testing shortcuts
      if (choice.toLowerCase() === "t") {
        await pause();
      } else if (choice === "1") {
        const selectedUserNumber = await showAccountMenu();
        if (selectedUserNumber) {
          await AuthInstance.setActiveUser(selectedUserNumber);
        } else {
          console.log("No user selected or failed to load user.");
        }
        continue;
      } else if (choice === "2") {
        await fetchMyPackages();
        continue;
      } else if (choice === "3") {
        await showHotMenu();
      } else if (choice === "4") {
        await showHotMenu2();
      } else if (choice === "5") {
        const optionCode = await ask("Enter option code (or '99' to cancel): ");
        if (optionCode === "99") {
          continue;
        }
        await showPackageDetails(
          AuthInstance.apiKey,
          activeUser.tokens,
          optionCode,
          false,
        );
      } else if (choice === "6") {
        const familyCode = await ask("Enter family code (or '99' to cancel): ");
        if (familyCode === "99") {
          continue;
        }
        await getPackagesByFamily(familyCode);
      } else if (choice === "15") {
        await showFamilyCodesMenu();
      } else if (choice === "7") {
        const familyCode = await ask("Enter family code (or '99' to cancel): ");
        if (familyCode === "99") {
          continue;
        }

        const startFromOptionRaw = await ask("Start purchasing from option number (default 1): ");
        let startFromOption = parseInt(startFromOptionRaw, 10);
        if (Number.isNaN(startFromOption)) {
          startFromOption = 1;
        }

        const useDecoy = (await ask("Use decoy package? (y/n): ")).toLowerCase() === "y";
        const pauseOnSuccess =
          (await ask("Pause on each successful purchase? (y/n): ")).toLowerCase() === "y";
        const delaySecondsRaw = await ask("Delay seconds between purchases (0 for no delay): ");
        let delaySeconds = parseInt(delaySecondsRaw, 10);
        if (Number.isNaN(delaySeconds)) {
          delaySeconds = 0;
        }
        await purchaseByFamily(
          familyCode,
          useDecoy,
          pauseOnSuccess,
          delaySeconds,
          startFromOption,
        );
      } else if (choice === "8") {
        await showTransactionHistory(AuthInstance.apiKey, activeUser.tokens);
      } else if (choice === "9") {
        await showFamilyInfo(AuthInstance.apiKey, activeUser.tokens);
      } else if (choice === "10") {
        await showCircleInfo(AuthInstance.apiKey, activeUser.tokens);
      } else if (choice === "11") {
        const input11 = (await ask("Is enterprise store? (y/n): ")).toLowerCase();
        const isEnterprise = input11 === "y";
        await showStoreSegmentsMenu(isEnterprise);
      } else if (choice === "12") {
        const input121 = (await ask("Is enterprise? (y/n): ")).toLowerCase();
        const isEnterprise = input121 === "y";
        await showFamilyListMenu(profile.subscription_type, isEnterprise);
      } else if (choice === "13") {
        const input131 = (await ask("Is enterprise? (y/n): ")).toLowerCase();
        const isEnterprise = input131 === "y";

        await showStorePackagesMenu(profile.subscription_type, isEnterprise);
      } else if (choice === "14") {
        const input141 = (await ask("Is enterprise? (y/n): ")).toLowerCase();
        const isEnterprise = input141 === "y";

        await showRedeemablesMenu(isEnterprise);
      } else if (choice === "00") {
        await showBookmarkMenu();
      } else if (choice === "99") {
        console.log("Exiting the application.");
        closeInput();
        process.exit(0);
      } else if (choice.toLowerCase() === "r") {
        const msisdn = await ask("Enter msisdn (628xxxx): ");
        const nik = await ask("Enter NIK: ");
        const kk = await ask("Enter KK: ");

        const res = await dukcapil(AuthInstance.apiKey, msisdn, kk, nik);
        console.log(JSON.stringify(res, null, 2));
        await pause();
      } else if (choice.toLowerCase() === "v") {
        const msisdn = await ask("Enter the msisdn to validate (628xxxx): ");
        const res = await validateMsisdn(AuthInstance.apiKey, activeUser.tokens, msisdn);
        console.log(JSON.stringify(res, null, 2));
        await pause();
      } else if (choice.toLowerCase() === "n") {
        await showNotificationMenu();
      } else if (choice === "s") {
        await enterSentryMode();
      } else {
        console.log("Invalid choice. Please try again.");
        await pause();
      }
    } else {
      // Not logged in
      const selectedUserNumber = await showAccountMenu();
      if (selectedUserNumber) {
        await AuthInstance.setActiveUser(selectedUserNumber);
      } else {
        console.log("No user selected or failed to load user.");
      }
    }
  }
}

process.on("SIGINT", () => {
  console.log("\nExiting the application.");
  closeInput();
  process.exit(0);
});

console.log("Checking for updates...");
const needUpdate = await checkForUpdates();
if (needUpdate) {
  await pause();
}

try {
  await main();
} catch (e) {
  if (e instanceof EOFError) {
    // stdin ended (Ctrl-D / piped input): behave like Python's KeyboardInterrupt path.
    console.log("\nExiting the application.");
    closeInput();
    process.exit(0);
  }
  throw e;
}
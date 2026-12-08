// Port of app/menus/package.js  (from app/menus/package.py)
import { AuthInstance } from "../service/auth.js";
import {
  getFamily,
  getPackage,
  getAddons,
  sendApiRequest,
  unsubscribe,
} from "../client/engsel.js";
import { BookmarkInstance } from "../service/bookmark.js";
import { settlementBounty, settlementLoyalty, bountyAllotment } from "../client/purchase/redeem.js";
import { clearScreen, pause, displayHtml, formatQuotaByte } from "./util.js";
import { showQrisPayment } from "../client/purchase/qris.js";
import { showMultipayment } from "../client/purchase/ewallet.js";
import { settlementBalance } from "../client/purchase/balance.js";
import { PaymentItem } from "../type_dict.js";
import { purchaseNTimesByOptionCode } from "./purchase.js";
import { DecoyInstance } from "../service/decoy.js";
import { ask } from "../../lib/input.js";

function pad2(n) {
  return String(n).padStart(2, "0");
}

export async function showPackageDetails(
  apiKey,
  tokens,
  packageOptionCode,
  isEnterprise,
  optionOrder = -1,
) {
  const activeUser = AuthInstance.activeUser;
  const subscriptionType = activeUser?.subscription_type ?? "";

  clearScreen();
  console.log("-------------------------------------------------------");
  console.log("Detail Paket");
  console.log("-------------------------------------------------------");
  const pkg = await getPackage(apiKey, tokens, packageOptionCode);
  if (!pkg) {
    console.log("Failed to load package details.");
    await pause();
    return false;
  }

  const price = pkg.package_option.price;
  const detail = displayHtml(pkg.package_option.tnc);
  const validity = pkg.package_option.validity;

  const optionName = pkg.package_option?.name ?? "";
  const familyName = pkg.package_family?.name ?? "";
  const variantName = (pkg.package_detail_variant ?? {}).name ?? "";

  const title = `${familyName} - ${variantName} - ${optionName}`.trim();

  const familyCode = pkg.package_family?.package_family_code ?? "";
  let parentCode = pkg.package_addon?.parent_code ?? "";
  if (parentCode === "") {
    parentCode = "N/A";
  }

  const tokenConfirmation = pkg.token_confirmation;
  const tsToSign = pkg.timestamp;
  let paymentFor = pkg.package_family.payment_for;

  const paymentItems = [
    PaymentItem({
      item_code: packageOptionCode,
      product_type: "",
      item_price: price,
      item_name: `${variantName} ${optionName}`.trim(),
      tax: 0,
      token_confirmation: tokenConfirmation,
    }),
  ];

  console.log("-------------------------------------------------------");
  console.log(`Nama: ${title}`);
  console.log(`Harga: Rp ${price}`);
  console.log(`Payment For: ${paymentFor}`);
  console.log(`Masa Aktif: ${validity}`);
  console.log(`Point: ${pkg.package_option.point}`);
  console.log(`Plan Type: ${pkg.package_family.plan_type}`);
  console.log("-------------------------------------------------------");
  console.log(`Family Code: ${familyCode}`);
  console.log(`Parent Code (for addon/dummy): ${parentCode}`);
  console.log("-------------------------------------------------------");
  const benefits = pkg.package_option.benefits;
  if (benefits && Array.isArray(benefits)) {
    console.log("Benefits:");
    for (const benefit of benefits) {
      console.log("-------------------------------------------------------");
      console.log(` Name: ${benefit.name}`);
      console.log(`  Item id: ${benefit.item_id}`);
      const dataType = benefit.data_type;
      if (dataType === "VOICE" && benefit.total > 0) {
        console.log(`  Total: ${benefit.total / 60} menit`);
      } else if (dataType === "TEXT" && benefit.total > 0) {
        console.log(`  Total: ${benefit.total} SMS`);
      } else if (dataType === "DATA" && benefit.total > 0) {
        if (benefit.total > 0) {
          const quota = parseInt(benefit.total, 10);
          if (quota >= 1_000_000_000) {
            const quotaGb = quota / 1024 ** 3;
            console.log(`  Quota: ${quotaGb.toFixed(2)} GB`);
          } else if (quota >= 1_000_000) {
            const quotaMb = quota / 1024 ** 2;
            console.log(`  Quota: ${quotaMb.toFixed(2)} MB`);
          } else if (quota >= 1_000) {
            const quotaKb = quota / 1024;
            console.log(`  Quota: ${quotaKb.toFixed(2)} KB`);
          } else {
            console.log(`  Total: ${quota}`);
          }
        }
      } else if (!["DATA", "VOICE", "TEXT"].includes(dataType)) {
        console.log(`  Total: ${benefit.total} (${dataType})`);
      }

      if (benefit.is_unlimited) {
        console.log("  Unlimited: Yes");
      }
    }
  }
  console.log("-------------------------------------------------------");
  const addons = await getAddons(apiKey, tokens, packageOptionCode);

  console.log(`Addons:\n${JSON.stringify(addons, null, 2)}`);
  console.log("-------------------------------------------------------");
  console.log(`SnK MyXL:\n${detail}`);
  console.log("-------------------------------------------------------");

  let inPackageDetailMenu = true;
  while (inPackageDetailMenu) {
    console.log("Options:");
    console.log("1. Beli dengan Pulsa");
    console.log("2. Beli dengan E-Wallet");
    console.log("3. Bayar dengan QRIS");
    console.log("4. Pulsa + Decoy");
    console.log("5. Pulsa + Decoy V2");
    console.log("6. QRIS + Decoy (+1K)");
    console.log("7. QRIS + Decoy V2");
    console.log("8. Pulsa N kali");

    // Sometimes payment_for is empty, so we set default to BUY_PACKAGE
    if (paymentFor === "") {
      paymentFor = "BUY_PACKAGE";
    }

    if (paymentFor === "REDEEM_VOUCHER") {
      console.log("B. Ambil sebagai bonus (jika tersedia)");
      console.log("BA. Kirim bonus (jika tersedia)");
      console.log("L. Beli dengan Poin (jika tersedia)");
    }

    if (optionOrder !== -1) {
      console.log("0. Tambah ke Bookmark");
    }
    console.log("00. Kembali ke daftar paket");

    const choice = await ask("Pilihan: ");
    if (choice === "00") {
      return false;
    } else if (choice === "0" && optionOrder !== -1) {
      // Add to bookmark
      const success = BookmarkInstance.addBookmark(
        pkg.package_family?.package_family_code ?? "",
        pkg.package_family?.name ?? "",
        isEnterprise,
        variantName,
        optionName,
        optionOrder,
      );
      if (success) {
        console.log("Paket berhasil ditambahkan ke bookmark.");
      } else {
        console.log("Paket sudah ada di bookmark.");
      }
      await pause();
      continue;
    } else if (choice === "1") {
      await settlementBalance(apiKey, tokens, paymentItems, paymentFor, true);
      await ask("Silahkan cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.");
      return true;
    } else if (choice === "2") {
      await showMultipayment(apiKey, tokens, paymentItems, paymentFor, true);
      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else if (choice === "3") {
      await showQrisPayment(apiKey, tokens, paymentItems, paymentFor, true);
      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else if (choice === "4") {
      // Balance with Decoy
      const decoy = await DecoyInstance.getDecoy("balance");

      const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

      if (!decoyPackageDetail) {
        console.log("Failed to load decoy package details.");
        await pause();
        return false;
      }

      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );

      const overwriteAmount = price + decoyPackageDetail.package_option.price;
      let res = await settlementBalance(
        apiKey,
        tokens,
        paymentItems,
        paymentFor,
        false,
        overwriteAmount,
      );

      if (res && (res.status ?? "") !== "SUCCESS") {
        let errorMsg = res.message ?? "Unknown error";
        if (errorMsg.includes("Bizz-err.Amount.Total")) {
          const errorMsgArr = errorMsg.split("=");
          const validAmount = parseInt(errorMsgArr[1].trim(), 10);

          console.log(`Adjusted total amount to: ${validAmount}`);
          res = await settlementBalance(
            apiKey,
            tokens,
            paymentItems,
            paymentFor,
            false,
            validAmount,
          );
          if (res && (res.status ?? "") === "SUCCESS") {
            console.log("Purchase successful!");
          }
        }
      } else {
        console.log("Purchase successful!");
      }
      await pause();
      return true;
    } else if (choice === "5") {
      // Balance with Decoy v2 (use token confirmation from decoy)
      const decoy = await DecoyInstance.getDecoy("balance");

      const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

      if (!decoyPackageDetail) {
        console.log("Failed to load decoy package details.");
        await pause();
        return false;
      }

      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );

      const overwriteAmount = price + decoyPackageDetail.package_option.price;
      let res = await settlementBalance(
        apiKey,
        tokens,
        paymentItems,
        "🤫",
        false,
        overwriteAmount,
        1,
      );

      if (res && (res.status ?? "") !== "SUCCESS") {
        const errorMsg = res.message ?? "Unknown error";
        if (errorMsg.includes("Bizz-err.Amount.Total")) {
          const errorMsgArr = errorMsg.split("=");
          const validAmount = parseInt(errorMsgArr[1].trim(), 10);

          console.log(`Adjusted total amount to: ${validAmount}`);
          res = await settlementBalance(
            apiKey,
            tokens,
            paymentItems,
            "🤫",
            false,
            validAmount,
            -1,
          );
          if (res && (res.status ?? "") === "SUCCESS") {
            console.log("Purchase successful!");
          }
        }
      } else {
        console.log("Purchase successful!");
      }
      await pause();
      return true;
    } else if (choice === "6") {
      // QRIS decoy + Rpx
      const decoy = await DecoyInstance.getDecoy("qris");

      const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

      if (!decoyPackageDetail) {
        console.log("Failed to load decoy package details.");
        await pause();
        return false;
      }

      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );

      console.log("-".repeat(55));
      console.log(`Harga Paket Utama: Rp ${price}`);
      console.log(`Harga Paket Decoy: Rp ${decoyPackageDetail.package_option.price}`);
      console.log("Silahkan sesuaikan amount (trial & error, 0 = malformed)");
      console.log("-".repeat(55));

      await showQrisPayment(apiKey, tokens, paymentItems, "SHARE_PACKAGE", true, -1, 1);

      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else if (choice === "7") {
      // QRIS decoy + Rp0
      const decoy = await DecoyInstance.getDecoy("qris0");

      const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

      if (!decoyPackageDetail) {
        console.log("Failed to load decoy package details.");
        await pause();
        return false;
      }

      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );

      console.log("-".repeat(55));
      console.log(`Harga Paket Utama: Rp ${price}`);
      console.log(`Harga Paket Decoy: Rp ${decoyPackageDetail.package_option.price}`);
      console.log("Silahkan sesuaikan amount (trial & error, 0 = malformed)");
      console.log("-".repeat(55));

      await showQrisPayment(apiKey, tokens, paymentItems, "SHARE_PACKAGE", true, -1, 1);

      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else if (choice === "8") {
      // Pulsa N kali
      const useDecoyForNTimes =
        (await ask("Use decoy package? (y/n): ")).trim().toLowerCase() === "y";
      const nTimesStr = (await ask("Enter number of times to purchase (e.g., 3): ")).trim();

      let delaySecondsStr = (
        await ask("Enter delay between purchases in seconds (e.g., 25): ")
      ).trim();
      if (!/^\d+$/.test(delaySecondsStr)) {
        delaySecondsStr = "0";
      }

      let nTimes;
      try {
        nTimes = parseInt(nTimesStr, 10);
        if (Number.isNaN(nTimes) || nTimes < 1) {
          throw new Error("Number must be at least 1.");
        }
      } catch (e) {
        console.log("Invalid number entered. Please enter a valid integer.");
        await pause();
        continue;
      }
      await purchaseNTimesByOptionCode(
        nTimes,
        packageOptionCode,
        useDecoyForNTimes,
        parseInt(delaySecondsStr, 10),
        false,
        1,
      );
    } else if (choice.toLowerCase() === "b") {
      await settlementBounty(
        apiKey,
        tokens,
        tokenConfirmation,
        tsToSign,
        packageOptionCode,
        price,
        variantName,
      );
      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else if (choice.toLowerCase() === "ba") {
      const destinationMsisdn = (
        await ask("Masukkan nomor tujuan bonus (mulai dengan 62): ")
      ).trim();
      await bountyAllotment(
        apiKey,
        tokens,
        tsToSign,
        destinationMsisdn,
        optionName,
        packageOptionCode,
        tokenConfirmation,
      );
      await pause();
      return true;
    } else if (choice.toLowerCase() === "l") {
      await settlementLoyalty(
        apiKey,
        tokens,
        tokenConfirmation,
        tsToSign,
        packageOptionCode,
        price,
      );
      await ask(
        "Silahkan lakukan pembayaran & cek hasil pembelian di aplikasi MyXL. Tekan Enter untuk kembali.",
      );
      return true;
    } else {
      console.log("Purchase cancelled.");
      return false;
    }
  }
  await pause();
  return false;
}

export async function getPackagesByFamily(
  familyCode,
  isEnterprise = null,
  migrationType = null,
) {
  const apiKey = AuthInstance.apiKey;
  const tokens = await AuthInstance.getActiveTokens();
  if (!tokens) {
    console.log("No active user tokens found.");
    await pause();
    return null;
  }

  const packages = [];

  const data = await getFamily(apiKey, tokens, familyCode, isEnterprise, migrationType);

  if (!data) {
    console.log("Failed to load family data.");
    await pause();
    return null;
  }
  let priceCurrency = "Rp";
  const rcBonusType = data.package_family?.rc_bonus_type ?? "";
  if (rcBonusType === "MYREWARDS") {
    priceCurrency = "Poin";
  }

  let inPackageMenu = true;
  while (inPackageMenu) {
    clearScreen();
    console.log("-------------------------------------------------------");
    console.log(`Family Name: ${data.package_family.name}`);
    console.log(`Family Code: ${familyCode}`);
    console.log(`Family Type: ${data.package_family.package_family_type}`);
    console.log(`Variant Count: ${(data.package_variants ?? []).length}`);
    console.log("-------------------------------------------------------");
    console.log("Paket Tersedia");
    console.log("-------------------------------------------------------");

    const packageVariants = data.package_variants ?? [];

    let optionNumber = 1;
    let variantNumber = 1;

    for (const variant of packageVariants) {
      const variantName = variant.name;
      const variantCode = variant.package_variant_code;
      console.log(` Variant ${variantNumber}: ${variantName}`);
      console.log(` Code: ${variantCode}`);
      for (const option of variant.package_options) {
        const optionName = option.name;

        packages.push({
          number: optionNumber,
          variant_name: variantName,
          option_name: optionName,
          price: option.price,
          code: option.package_option_code,
          option_order: option.order,
        });

        console.log(`   ${optionNumber}. ${optionName} - ${priceCurrency} ${option.price}`);

        optionNumber += 1;
      }

      if (variantNumber < packageVariants.length) {
        console.log("-------------------------------------------------------");
      }
      variantNumber += 1;
    }
    console.log("-------------------------------------------------------");

    console.log("00. Kembali ke menu utama");
    console.log("-------------------------------------------------------");
    const pkgChoice = await ask("Pilih paket (nomor): ");
    if (pkgChoice === "00") {
      inPackageMenu = false;
      return null;
    }

    if (!/^\d+$/.test(pkgChoice)) {
      console.log("Input tidak valid. Silakan masukan nomor paket.");
      continue;
    }

    const selectedPkg = packages.find((p) => p.number === parseInt(pkgChoice, 10)) ?? null;

    if (!selectedPkg) {
      console.log("Paket tidak ditemukan. Silakan masukan nomor yang benar.");
      continue;
    }

    await showPackageDetails(
      apiKey,
      tokens,
      selectedPkg.code,
      isEnterprise,
      selectedPkg.option_order,
    );
  }

  return packages;
}

export async function fetchMyPackages() {
  let inMyPackagesMenu = true;
  while (inMyPackagesMenu) {
    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();
    if (!tokens) {
      console.log("No active user tokens found.");
      await pause();
      return null;
    }

    const idToken = tokens.id_token ?? tokens.get?.("id_token");

    const path = "api/v8/packages/quota-details";

    const payload = {
      is_enterprise: false,
      lang: "en",
      family_member_id: "",
    };

    console.log("Fetching my packages...");
    const res = await sendApiRequest(apiKey, path, payload, idToken, "POST");
    if (res.status !== "SUCCESS") {
      console.log("Failed to fetch packages");
      console.log("Response:", res);
      await pause();
      return null;
    }

    const quotas = res.data.quotas;

    clearScreen();
    console.log("=======================================================");
    console.log("======================My Packages======================");
    console.log("=======================================================");
    const myPackages = [];
    let num = 1;
    for (const quota of quotas) {
      const quotaCode = quota.quota_code; // Can be used as option_code
      const groupCode = quota.group_code;
      const groupName = quota.group_name;
      const quotaName = quota.name;
      let familyCode = "N/A";

      const productSubscriptionType = quota.product_subscription_type ?? "";
      const productDomain = quota.product_domain ?? "";

      const benefitInfos = [];
      const benefits = quota.benefits ?? [];
      if (benefits.length > 0) {
        for (const benefit of benefits) {
          const benefitId = benefit.id ?? "";
          const name = benefit.name ?? "";
          const dataType = benefit.data_type ?? "N/A";
          let benefitInfo = "  -----------------------------------------------------\n";
          benefitInfo += `  ID    : ${benefitId}\n`;
          benefitInfo += `  Name  : ${name}\n`;
          benefitInfo += `  Type  : ${dataType}\n`;

          const remaining = benefit.remaining ?? 0;
          const total = benefit.total ?? 0;

          if (dataType === "DATA") {
            const remainingStr = formatQuotaByte(remaining);
            const totalStr = formatQuotaByte(total);

            benefitInfo += `  Kuota : ${remainingStr} / ${totalStr}`;
          } else if (dataType === "VOICE") {
            benefitInfo += `  Kuota : ${(remaining / 60).toFixed(2)} / ${(total / 60).toFixed(2)} menit`;
          } else if (dataType === "TEXT") {
            benefitInfo += `  Kuota : ${remaining} / ${total} SMS`;
          } else {
            benefitInfo += `  Kuota : ${remaining} / ${total}`;
          }

          benefitInfos.push(benefitInfo);
        }
      }

      console.log(`fetching package no. ${num} details...`);
      const packageDetails = await getPackage(apiKey, tokens, quotaCode);
      if (packageDetails) {
        familyCode = packageDetails.package_family.package_family_code;
      }

      console.log("=======================================================");
      console.log(`Package ${num}`);
      console.log(`Name: ${quotaName}`);
      console.log("Benefits:");
      if (benefitInfos.length > 0) {
        for (const bi of benefitInfos) {
          console.log(bi);
        }
        console.log("  -----------------------------------------------------");
      }
      console.log(`Group Name: ${groupName}`);
      console.log(`Quota Code: ${quotaCode}`);
      console.log(`Family Code: ${familyCode}`);
      console.log(`Group Code: ${groupCode}`);
      console.log("=======================================================");

      myPackages.push({
        number: num,
        name: quotaName,
        quota_code: quotaCode,
        product_subscription_type: productSubscriptionType,
        product_domain: productDomain,
      });

      num += 1;
    }

    console.log("Input package number to view detail.");
    console.log("Input del <package number> to unsubscribe from a package.");
    console.log("Input 00 to return to main menu.");
    const choice = await ask("Choice: ");
    if (choice === "00") {
      inMyPackagesMenu = false;
    }

    // Handle selecting package to view detail
    if (/^\d+$/.test(choice) && parseInt(choice, 10) > 0 && parseInt(choice, 10) <= myPackages.length) {
      const selectedPkg = myPackages.find((p) => p.number === parseInt(choice, 10)) ?? null;
      if (!selectedPkg) {
        console.log("Paket tidak ditemukan. Silakan masukan nomor yang benar.");
        await pause();
        continue;
      }

      await showPackageDetails(apiKey, tokens, selectedPkg.quota_code, false);
    } else if (choice.startsWith("del ")) {
      const delParts = choice.split(" ");
      if (delParts.length !== 2 || !/^\d+$/.test(delParts[1])) {
        console.log("Invalid input for delete command.");
        await pause();
        continue;
      }

      const delNumber = parseInt(delParts[1], 10);
      const delPkg = myPackages.find((p) => p.number === delNumber) ?? null;
      if (!delPkg) {
        console.log("Package not found for deletion.");
        await pause();
        continue;
      }

      const confirm = await ask(
        `Are you sure you want to unsubscribe from package  ${delNumber}. ${delPkg.name}? (y/n): `,
      );
      if (confirm.toLowerCase() === "y") {
        console.log(`Unsubscribing from package number ${delPkg.name}...`);
        const success = await unsubscribe(
          apiKey,
          tokens,
          delPkg.quota_code,
          delPkg.product_subscription_type,
          delPkg.product_domain,
        );
        if (success) {
          console.log("Successfully unsubscribed from the package.");
        } else {
          console.log("Failed to unsubscribe from the package.");
        }
      } else {
        console.log("Unsubscribe cancelled.");
      }
      await pause();
    }
  }
  return null;
}
// Port of app/menus/hot.py
import fs from "fs";
import { getFamily, getPackageDetails } from "../client/engsel.js";
import { showPackageDetails } from "./package.js";
import { AuthInstance } from "../service/auth.js";
import { clearScreen, formatQuotaByte, pause, displayHtml } from "./util.js";
import { showMultipayment } from "../client/purchase/ewallet.js";
import { showQrisPayment } from "../client/purchase/qris.js";
import { settlementBalance } from "../client/purchase/balance.js";
import { PaymentItem } from "../type_dict.js";
import { ask } from "../../lib/input.js";

const WIDTH = 55;

function center(text, width = WIDTH) {
  const len = [...text].length;
  if (len >= width) return text;
  const total = width - len;
  const left = Math.floor(total / 2);
  return " ".repeat(left) + text + " ".repeat(total - left);
}

export async function showHotMenu() {
  const apiKey = AuthInstance.apiKey;

  let inBookmarkMenu = true;
  while (inBookmarkMenu) {
    const tokens = await AuthInstance.getActiveTokens();
    clearScreen();
    console.log("=".repeat(WIDTH));
    console.log(center("🔥 Paket  Hot 🔥"));
    console.log("=".repeat(WIDTH));

    const hotPackages = JSON.parse(fs.readFileSync("hot_data/hot.json", "utf-8"));

    let idx = 0;
    for (const p of hotPackages) {
      console.log(`${idx + 1}. ${p.family_name} - ${p.variant_name} - ${p.option_name}`);
      console.log("-".repeat(WIDTH));
      idx += 1;
    }

    console.log("00. Kembali ke menu utama");
    console.log("-".repeat(WIDTH));
    const choice = await ask("Pilih paket (nomor): ");
    if (choice === "00") {
      inBookmarkMenu = false;
      return null;
    }
    if (/^\d+$/.test(choice) && parseInt(choice, 10) >= 1 && parseInt(choice, 10) <= hotPackages.length) {
      const selectedBm = hotPackages[parseInt(choice, 10) - 1];
      const familyCode = selectedBm.family_code;
      const isEnterprise = selectedBm.is_enterprise;

      const familyData = await getFamily(apiKey, tokens, familyCode, isEnterprise);
      if (!familyData) {
        console.log("Gagal mengambil data family.");
        await pause();
        continue;
      }

      const packageVariants = familyData.package_variants;
      let optionCode = null;
      for (const variant of packageVariants) {
        if (variant.name === selectedBm.variant_name) {
          const selectedVariant = variant;

          const packageOptions = selectedVariant.package_options;
          for (const option of packageOptions) {
            if (option.order === selectedBm.order) {
              const selectedOption = option;
              optionCode = selectedOption.package_option_code;
              break;
            }
          }
        }
      }

      if (optionCode) {
        console.log(`${optionCode}`);
        await showPackageDetails(apiKey, tokens, optionCode, isEnterprise);
      }
    } else {
      console.log("Input tidak valid. Silahkan coba lagi.");
      await pause();
      continue;
    }
  }
  return null;
}

export async function showHotMenu2() {
  const apiKey = AuthInstance.apiKey;

  let inBookmarkMenu = true;
  while (inBookmarkMenu) {
    const tokens = await AuthInstance.getActiveTokens();
    clearScreen();
    let mainPackageDetail = {};
    console.log("=".repeat(WIDTH));
    console.log(center("🔥 Paket  Hot 2 🔥"));
    console.log("=".repeat(WIDTH));

    const hotPackages = JSON.parse(fs.readFileSync("hot_data/hot2.json", "utf-8"));

    let idx = 0;
    for (const p of hotPackages) {
      console.log(`${idx + 1}. ${p.name}\n   Harga: ${p.price}`);
      console.log("-".repeat(WIDTH));
      idx += 1;
    }

    console.log("00. Kembali ke menu utama");
    console.log("-".repeat(WIDTH));
    const choice = await ask("Pilih paket (nomor): ");
    if (choice === "00") {
      inBookmarkMenu = false;
      return null;
    }
    if (/^\d+$/.test(choice) && parseInt(choice, 10) >= 1 && parseInt(choice, 10) <= hotPackages.length) {
      const selectedPackage = hotPackages[parseInt(choice, 10) - 1];
      const packages = selectedPackage.packages ?? [];
      if (packages.length === 0) {
        console.log("Paket tidak tersedia.");
        await pause();
        continue;
      }

      const paymentItems = [];
      let first = true;
      for (const packageItem of packages) {
        const packageDetail = await getPackageDetails(
          apiKey,
          tokens,
          packageItem.family_code,
          packageItem.variant_code,
          packageItem.order,
          packageItem.is_enterprise,
          packageItem.migration_type,
        );

        if (first) {
          mainPackageDetail = packageDetail;
          first = false;
        }

        // Force failed when one of the package detail is None
        if (!packageDetail) {
          console.log(`Gagal mengambil detail paket untuk ${packageItem.family_code}.`);
          return null;
        }

        paymentItems.push(
          PaymentItem({
            item_code: packageDetail.package_option.package_option_code,
            product_type: "",
            item_price: packageDetail.package_option.price,
            item_name: packageDetail.package_option.name,
            tax: 0,
            token_confirmation: packageDetail.token_confirmation,
          }),
        );
      }

      clearScreen();
      console.log("=".repeat(WIDTH));
      console.log(`Name: ${selectedPackage.name}`);
      console.log(`Price: ${selectedPackage.price}`);
      console.log(`Detail: ${selectedPackage.detail}`);
      console.log("=".repeat(WIDTH));
      console.log(center("Main Package Details:"));
      console.log("-".repeat(WIDTH));

      const price = mainPackageDetail.package_option.price;
      const detail = displayHtml(mainPackageDetail.package_option.tnc);
      const validity = mainPackageDetail.package_option.validity;

      const optionName = mainPackageDetail.package_option?.name ?? "";
      const familyName = mainPackageDetail.package_family?.name ?? "";
      const variantName = (mainPackageDetail.package_detail_variant ?? {}).name ?? "";

      const title = `${familyName} - ${variantName} - ${optionName}`.trim();

      const familyCode = mainPackageDetail.package_family?.package_family_code ?? "";
      let parentCode = mainPackageDetail.package_addon?.parent_code ?? "";
      if (parentCode === "") {
        parentCode = "N/A";
      }

      let paymentFor = mainPackageDetail.package_family.payment_for;

      console.log(`Nama: ${title}`);
      console.log(`Harga: Rp ${price}`);
      console.log(`Payment For: ${paymentFor}`);
      console.log(`Masa Aktif: ${validity}`);
      console.log(`Point: ${mainPackageDetail.package_option.point}`);
      console.log(`Plan Type: ${mainPackageDetail.package_family.plan_type}`);
      console.log("-".repeat(WIDTH));
      console.log(`Family Code: ${familyCode}`);
      console.log(`Parent Code (for addon/dummy): ${parentCode}`);
      console.log("-".repeat(WIDTH));
      const benefits = mainPackageDetail.package_option.benefits;
      if (benefits && Array.isArray(benefits)) {
        console.log("Benefits:");
        for (const benefit of benefits) {
          console.log("-".repeat(WIDTH));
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
              const quotaFormatted = formatQuotaByte(quota);
              console.log(`  Total: ${quotaFormatted} (${dataType})`);
            }
          } else if (!["DATA", "VOICE", "TEXT"].includes(dataType)) {
            console.log(`  Total: ${benefit.total} (${dataType})`);
          }

          if (benefit.is_unlimited) {
            console.log("  Unlimited: Yes");
          }
        }
      }

      console.log("-".repeat(WIDTH));
      console.log(`SnK MyXL:\n${detail}`);
      console.log("-".repeat(WIDTH));

      console.log("=".repeat(WIDTH));

      paymentFor = selectedPackage.payment_for ?? "BUY_PACKAGE";
      const askOverwrite = selectedPackage.ask_overwrite ?? false;
      const overwriteAmount = selectedPackage.overwrite_amount ?? -1;
      const tokenConfirmationIdx = selectedPackage.token_confirmation_idx ?? 0;
      const amountIdx = selectedPackage.amount_idx ?? -1;

      let inPaymentMenu = true;
      while (inPaymentMenu) {
        console.log("Pilih Metode Pembelian:");
        console.log("1. Balance");
        console.log("2. E-Wallet");
        console.log("3. QRIS");
        console.log("00. Kembali ke menu sebelumnya");

        const inputMethod = await ask("Pilih metode (nomor): ");
        if (inputMethod === "1") {
          if (overwriteAmount === -1) {
            console.log(
              `Pastikan sisa balance KURANG DARI Rp${paymentItems[paymentItems.length - 1].item_price}!!!`,
            );
            const balanceAnswer = await ask(
              "Apakah anda yakin ingin melanjutkan pembelian? (y/n): ",
            );
            if (balanceAnswer.toLowerCase() !== "y") {
              console.log("Pembelian dibatalkan oleh user.");
              await pause();
              inPaymentMenu = false;
              continue;
            }
          }

          await settlementBalance(
            apiKey,
            tokens,
            paymentItems,
            paymentFor,
            askOverwrite,
            overwriteAmount,
            tokenConfirmationIdx,
            amountIdx,
          );
          await ask("Tekan enter untuk kembali...");
          inPaymentMenu = false;
          inBookmarkMenu = false;
        } else if (inputMethod === "2") {
          await showMultipayment(
            apiKey,
            tokens,
            paymentItems,
            paymentFor,
            askOverwrite,
            overwriteAmount,
            tokenConfirmationIdx,
            amountIdx,
          );
          await ask("Tekan enter untuk kembali...");
          inPaymentMenu = false;
          inBookmarkMenu = false;
        } else if (inputMethod === "3") {
          await showQrisPayment(
            apiKey,
            tokens,
            paymentItems,
            paymentFor,
            askOverwrite,
            overwriteAmount,
            tokenConfirmationIdx,
            amountIdx,
          );

          await ask("Tekan enter untuk kembali...");
          inPaymentMenu = false;
          inBookmarkMenu = false;
        } else if (inputMethod === "00") {
          inPaymentMenu = false;
          continue;
        } else {
          console.log("Metode tidak valid. Silahkan coba lagi.");
          await pause();
          continue;
        }
      }
    } else {
      console.log("Input tidak valid. Silahkan coba lagi.");
      await pause();
      continue;
    }
  }
  return null;
}
// Port of app/menus/purchase.py
import { getFamily, getPackageDetails, getPackage } from "../client/engsel.js";
import { pause } from "./util.js";
import { AuthInstance } from "../service/auth.js";
import { DecoyInstance } from "../service/decoy.js";
import { PaymentItem } from "../type_dict.js";
import { settlementBalance } from "../client/purchase/balance.js";
import { ask } from "../../lib/input.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// Purchase
export async function purchaseByFamily(
  familyCode,
  useDecoy,
  pauseOnSuccess = true,
  delaySeconds = 0,
  startFromOption = 1,
) {
  const apiKey = AuthInstance.apiKey;
  let tokens = (await AuthInstance.getActiveTokens()) ?? {};

  if (useDecoy) {
    const decoy = await DecoyInstance.getDecoy("balance");

    const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

    if (!decoyPackageDetail) {
      console.log("Failed to load decoy package details.");
      await pause();
      return false;
    }

    const balanceTreshold = decoyPackageDetail.package_option.price;
    console.log(`Pastikan sisa balance KURANG DARI Rp${balanceTreshold}!!!`);
    const balanceAnswer = await ask("Apakah anda yakin ingin melanjutkan pembelian? (y/n): ");
    if (balanceAnswer.toLowerCase() !== "y") {
      console.log("Pembelian dibatalkan oleh user.");
      await pause();
      return null;
    }
  }

  const familyData = await getFamily(apiKey, tokens, familyCode);
  if (!familyData) {
    console.log(`Failed to get family data for code: ${familyCode}.`);
    await pause();
    return null;
  }

  const familyName = familyData.package_family.name;
  const variants = familyData.package_variants;

  console.log("-------------------------------------------------------");
  const successfulPurchases = [];
  let packagesCount = 0;
  for (const variant of variants) {
    packagesCount += variant.package_options.length;
  }

  let purchaseCount = 0;
  let startBuying = false;
  if (startFromOption <= 1) {
    startBuying = true;
  }

  for (const variant of variants) {
    const variantName = variant.name;
    for (const option of variant.package_options) {
      tokens = await AuthInstance.getActiveTokens();
      const optionOrder = option.order;
      if (!startBuying && optionOrder === startFromOption) {
        startBuying = true;
      }
      if (!startBuying) {
        console.log(`Skipping option ${optionOrder}. ${option.name}`);
        continue;
      }

      const optionName = option.name;
      const optionPrice = option.price;

      purchaseCount += 1;
      console.log(`Pruchase ${purchaseCount} of ${packagesCount}...`);
      console.log(
        `Trying to buy: ${variantName} - ${optionOrder}. ${optionName} - ${option.price}`,
      );

      const paymentItems = [];

      let targetPackageDetail = null;
      let decoyPackageDetail = null;
      try {
        if (useDecoy) {
          const decoy = await DecoyInstance.getDecoy("balance");

          decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

          if (!decoyPackageDetail) {
            console.log("Failed to load decoy package details.");
            await pause();
            return false;
          }
        }

        targetPackageDetail = await getPackageDetails(
          apiKey,
          tokens,
          familyCode,
          variant.package_variant_code,
          option.order,
          null,
        );
      } catch (e) {
        console.log(`Exception occurred while fetching package details: ${e.message ?? e}`);
        console.log(
          `Failed to get package details for ${variantName} - ${optionName}. Skipping.`,
        );
        continue;
      }

      paymentItems.push(
        PaymentItem({
          item_code: targetPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: targetPackageDetail.package_option.price,
          item_name:
            String(randint(1000, 9999)) + " " + targetPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: targetPackageDetail.token_confirmation,
        }),
      );

      if (useDecoy) {
        paymentItems.push(
          PaymentItem({
            item_code: decoyPackageDetail.package_option.package_option_code,
            product_type: "",
            item_price: decoyPackageDetail.package_option.price,
            item_name: String(randint(1000, 9999)) + " " + decoyPackageDetail.package_option.name,
            tax: 0,
            token_confirmation: decoyPackageDetail.token_confirmation,
          }),
        );
      }

      let res = null;

      let overwriteAmount = targetPackageDetail.package_option.price;
      if (useDecoy || overwriteAmount === 0) {
        overwriteAmount += decoyPackageDetail.package_option.price;
      }

      let errorMsg = "";

      try {
        res = await settlementBalance(apiKey, tokens, paymentItems, "🤑", false, overwriteAmount, 1);

        if (res && (res.status ?? "") !== "SUCCESS") {
          errorMsg = res.message ?? "";
          if (errorMsg.includes("Bizz-err.Amount.Total")) {
            const errorMsgArr = errorMsg.split("=");
            const validAmount = parseInt(errorMsgArr[1].trim(), 10);

            console.log(`Adjusted total amount to: ${validAmount}`);
            res = await settlementBalance(
              apiKey,
              tokens,
              paymentItems,
              "SHARE_PACKAGE",
              false,
              validAmount,
              -1,
            );
            if (res && (res.status ?? "") === "SUCCESS") {
              errorMsg = "";
              successfulPurchases.push(
                `${variantName}|${optionOrder}. ${optionName} - ${optionPrice}`,
              );

              if (pauseOnSuccess) {
                console.log("Purchase successful!");
                await pause();
              } else {
                console.log("Purchase successful!");
              }
            } else {
              errorMsg = res.message ?? "";
            }
          }
        } else {
          successfulPurchases.push(`${variantName}|${optionOrder}. ${optionName} - ${optionPrice}`);
          if (pauseOnSuccess) {
            console.log("Purchase successful!");
            await pause();
          } else {
            console.log("Purchase successful!");
          }
        }
      } catch (e) {
        console.log(`Exception occurred while creating order: ${e.message ?? e}`);
        res = null;
      }
      console.log("-------------------------------------------------------");
      const shouldDelay = errorMsg === "" || errorMsg.includes("Failed call ipaas purchase");
      if (delaySeconds > 0 && shouldDelay) {
        console.log(`Waiting for ${delaySeconds} seconds before next purchase...`);
        await sleep(delaySeconds * 1000);
      }
    }
  }

  console.log(`Family: ${familyName}\nSuccessful: ${successfulPurchases.length}`);
  if (successfulPurchases.length > 0) {
    console.log("-".repeat(55));
    console.log("Successful purchases:");
    for (const purchase of successfulPurchases) {
      console.log(`- ${purchase}`);
    }
  }
  console.log("-".repeat(55));
  await pause();
  return true;
}

export async function purchaseNTimes(
  n,
  familyCode,
  variantCode,
  optionOrder,
  useDecoy,
  delaySeconds = 0,
  pauseOnSuccess = false,
  tokenConfirmationIdx = 0,
) {
  const apiKey = AuthInstance.apiKey;
  let tokens = (await AuthInstance.getActiveTokens()) ?? {};

  if (useDecoy) {
    const decoy = await DecoyInstance.getDecoy("balance");

    const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

    if (!decoyPackageDetail) {
      console.log("Failed to load decoy package details.");
      await pause();
      return false;
    }

    const balanceTreshold = decoyPackageDetail.package_option.price;
    console.log(`Pastikan sisa balance KURANG DARI Rp${balanceTreshold}!!!`);
    const balanceAnswer = await ask("Apakah anda yakin ingin melanjutkan pembelian? (y/n): ");
    if (balanceAnswer.toLowerCase() !== "y") {
      console.log("Pembelian dibatalkan oleh user.");
      await pause();
      return null;
    }
  }

  const familyData = await getFamily(apiKey, tokens, familyCode);
  if (!familyData) {
    console.log(`Failed to get family data for code: ${familyCode}.`);
    await pause();
    return null;
  }
  const familyName = familyData.package_family.name;
  const variants = familyData.package_variants;

  let targetVariant = null;
  for (const variant of variants) {
    if (variant.package_variant_code === variantCode) {
      targetVariant = variant;
      break;
    }
  }
  if (!targetVariant) {
    console.log(`Variant code ${variantCode} not found in family ${familyName}.`);
    await pause();
    return null;
  }

  let targetOption = null;
  for (const option of targetVariant.package_options) {
    if (option.order === optionOrder) {
      targetOption = option;
      break;
    }
  }
  if (!targetOption) {
    console.log(`Option order ${optionOrder} not found in variant ${targetVariant.name}.`);
    await pause();
    return null;
  }
  const optionName = targetOption.name;
  const optionPrice = targetOption.price;
  console.log("-------------------------------------------------------");
  const successfulPurchases = [];

  for (let i = 0; i < n; i++) {
    console.log(`Pruchase ${i + 1} of ${n}...`);
    console.log(
      `Trying to buy: ${targetVariant.name} - ${optionOrder}. ${optionName} - ${optionPrice}`,
    );

    tokens = (await AuthInstance.getActiveTokens()) ?? {};

    const paymentItems = [];

    let targetPackageDetail = null;
    let decoyPackageDetail = null;
    try {
      if (useDecoy) {
        const decoy = await DecoyInstance.getDecoy("balance");

        decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

        if (!decoyPackageDetail) {
          console.log("Failed to load decoy package details.");
          await pause();
          return false;
        }
      }

      targetPackageDetail = await getPackageDetails(
        apiKey,
        tokens,
        familyCode,
        targetVariant.package_variant_code,
        targetOption.order,
        null,
      );
    } catch (e) {
      console.log(`Exception occurred while fetching package details: ${e.message ?? e}`);
      console.log(`Failed to get package details for ${targetVariant.name} - ${optionName}. Skipping.`);
      continue;
    }

    paymentItems.push(
      PaymentItem({
        item_code: targetPackageDetail.package_option.package_option_code,
        product_type: "",
        item_price: targetPackageDetail.package_option.price,
        item_name: String(randint(1000, 9999)) + " " + targetPackageDetail.package_option.name,
        tax: 0,
        token_confirmation: targetPackageDetail.token_confirmation,
      }),
    );

    if (useDecoy) {
      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: String(randint(1000, 9999)) + " " + decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );
    }

    let res = null;

    let overwriteAmount = targetPackageDetail.package_option.price;
    if (useDecoy) {
      overwriteAmount += decoyPackageDetail.package_option.price;
    }

    try {
      res = await settlementBalance(
        apiKey,
        tokens,
        paymentItems,
        "🤫",
        false,
        overwriteAmount,
        tokenConfirmationIdx,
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
            tokenConfirmationIdx,
          );
          if (res && (res.status ?? "") === "SUCCESS") {
            successfulPurchases.push(
              `${targetVariant.name}|${optionOrder}. ${optionName} - ${optionPrice}`,
            );

            if (pauseOnSuccess) {
              console.log("Purchase successful!");
              await pause();
            } else {
              console.log("Purchase successful!");
            }
          }
        }
      } else {
        successfulPurchases.push(
          `${targetVariant.name}|${optionOrder}. ${optionName} - ${optionPrice}`,
        );
        if (pauseOnSuccess) {
          console.log("Purchase successful!");
          await pause();
        } else {
          console.log("Purchase successful!");
        }
      }
    } catch (e) {
      console.log(`Exception occurred while creating order: ${e.message ?? e}`);
      res = null;
    }
    console.log("-------------------------------------------------------");

    if (delaySeconds > 0 && i < n - 1) {
      console.log(`Waiting for ${delaySeconds} seconds before next purchase...`);
      await sleep(delaySeconds * 1000);
    }
  }

  console.log(
    `Total successful purchases ${successfulPurchases.length}/${n} for:\nFamily: ${familyName}\nVariant: ${targetVariant.name}\nOption: ${optionOrder}. ${optionName} - ${optionPrice}`,
  );
  if (successfulPurchases.length > 0) {
    console.log("-------------------------------------------------------");
    console.log("Successful purchases:");
    let idx = 1;
    for (const purchase of successfulPurchases) {
      console.log(`${idx}. ${purchase}`);
      idx += 1;
    }
  }
  console.log("-------------------------------------------------------");
  await pause();
  return true;
}

export async function purchaseNTimesByOptionCode(
  n,
  optionCode,
  useDecoy,
  delaySeconds = 0,
  pauseOnSuccess = false,
  tokenConfirmationIdx = 0,
) {
  const apiKey = AuthInstance.apiKey;
  let tokens = (await AuthInstance.getActiveTokens()) ?? {};

  if (useDecoy) {
    const decoy = await DecoyInstance.getDecoy("balance");

    const decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

    if (!decoyPackageDetail) {
      console.log("Failed to load decoy package details.");
      await pause();
      return false;
    }

    const balanceTreshold = decoyPackageDetail.package_option.price;
    console.log(`Pastikan sisa balance KURANG DARI Rp${balanceTreshold}!!!`);
    const balanceAnswer = await ask("Apakah anda yakin ingin melanjutkan pembelian? (y/n): ");
    if (balanceAnswer.toLowerCase() !== "y") {
      console.log("Pembelian dibatalkan oleh user.");
      await pause();
      return null;
    }
  }

  console.log("-------------------------------------------------------");
  const successfulPurchases = [];

  for (let i = 0; i < n; i++) {
    console.log(`Pruchase ${i + 1} of ${n}...`);

    tokens = (await AuthInstance.getActiveTokens()) ?? {};

    const paymentItems = [];

    let targetPackageDetail = null;
    let decoyPackageDetail = null;
    try {
      if (useDecoy) {
        const decoy = await DecoyInstance.getDecoy("balance");

        decoyPackageDetail = await getPackage(apiKey, tokens, decoy.option_code);

        if (!decoyPackageDetail) {
          console.log("Failed to load decoy package details.");
          await pause();
          return false;
        }
      }

      targetPackageDetail = await getPackage(apiKey, tokens, optionCode);
    } catch (e) {
      console.log(`Exception occurred while fetching package details: ${e.message ?? e}`);
      continue;
    }

    paymentItems.push(
      PaymentItem({
        item_code: targetPackageDetail.package_option.package_option_code,
        product_type: "",
        item_price: targetPackageDetail.package_option.price,
        item_name: String(randint(1000, 9999)) + " " + targetPackageDetail.package_option.name,
        tax: 0,
        token_confirmation: targetPackageDetail.token_confirmation,
      }),
    );

    if (useDecoy) {
      paymentItems.push(
        PaymentItem({
          item_code: decoyPackageDetail.package_option.package_option_code,
          product_type: "",
          item_price: decoyPackageDetail.package_option.price,
          item_name: String(randint(1000, 9999)) + " " + decoyPackageDetail.package_option.name,
          tax: 0,
          token_confirmation: decoyPackageDetail.token_confirmation,
        }),
      );
    }

    let res = null;

    let overwriteAmount = targetPackageDetail.package_option.price;
    if (useDecoy) {
      overwriteAmount += decoyPackageDetail.package_option.price;
    }

    try {
      res = await settlementBalance(
        apiKey,
        tokens,
        paymentItems,
        "🤫",
        false,
        overwriteAmount,
        tokenConfirmationIdx,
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
            tokenConfirmationIdx,
          );
          if (res && (res.status ?? "") === "SUCCESS") {
            successfulPurchases.push(`Purchase ${i + 1}`);

            if (pauseOnSuccess) {
              console.log("Purchase successful!");
              await pause();
            } else {
              console.log("Purchase successful!");
            }
          }
        }
      } else {
        successfulPurchases.push(`Purchase ${i + 1}`);
        if (pauseOnSuccess) {
          console.log("Purchase successful!");
          await pause();
        } else {
          console.log("Purchase successful!");
        }
      }
    } catch (e) {
      console.log(`Exception occurred while creating order: ${e.message ?? e}`);
      res = null;
    }
    console.log("-------------------------------------------------------");

    if (delaySeconds > 0 && i < n - 1) {
      console.log(`Waiting for ${delaySeconds} seconds before next purchase...`);
      await sleep(delaySeconds * 1000);
    }
  }

  console.log(`Total successful purchases ${successfulPurchases.length}/${n}`);
  if (successfulPurchases.length > 0) {
    console.log("-------------------------------------------------------");
    console.log("Successful purchases:");
    let idx = 1;
    for (const purchase of successfulPurchases) {
      console.log(`${idx}. ${purchase}`);
      idx += 1;
    }
  }
  console.log("-------------------------------------------------------");
  await pause();
  return true;
}
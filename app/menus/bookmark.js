// Port of app/menus/bookmark.py
import { showPackageDetails } from "./package.js";
import { AuthInstance } from "../service/auth.js";
import { clearScreen, pause } from "./util.js";
import { BookmarkInstance } from "../service/bookmark.js";
import { getFamily } from "../client/engsel.js";
import { ask } from "../../lib/input.js";

export async function showBookmarkMenu() {
  const apiKey = AuthInstance.apiKey;

  let inBookmarkMenu = true;
  while (inBookmarkMenu) {
    const tokens = await AuthInstance.getActiveTokens();
    clearScreen();
    console.log("-------------------------------------------------------");
    console.log("Bookmark Paket");
    console.log("-------------------------------------------------------");
    const bookmarks = BookmarkInstance.getBookmarks();
    if (!bookmarks || bookmarks.length === 0) {
      console.log("Tidak ada bookmark tersimpan.");
      await pause();
      return null;
    }

    let idx = 0;
    for (const bm of bookmarks) {
      console.log(`${idx + 1}. ${bm.family_name} - ${bm.variant_name} - ${bm.option_name}`);
      idx += 1;
    }

    console.log("00. Kembali ke menu utama");
    console.log("000. Hapus Bookmark");
    console.log("-------------------------------------------------------");
    const choice = await ask("Pilih bookmark (nomor): ");
    if (choice === "00") {
      inBookmarkMenu = false;
      return null;
    } else if (choice === "000") {
      const delChoice = await ask("Masukan nomor bookmark yang ingin dihapus: ");
      if (
        /^\d+$/.test(delChoice) &&
        parseInt(delChoice, 10) >= 1 &&
        parseInt(delChoice, 10) <= bookmarks.length
      ) {
        const delBm = bookmarks[parseInt(delChoice, 10) - 1];
        BookmarkInstance.removeBookmark(
          delBm.family_code,
          delBm.is_enterprise,
          delBm.variant_name,
          delBm.order,
        );
      } else {
        console.log("Input tidak valid. Silahkan coba lagi.");
        await pause();
      }
      continue;
    }
    if (
      /^\d+$/.test(choice) &&
      parseInt(choice, 10) >= 1 &&
      parseInt(choice, 10) <= bookmarks.length
    ) {
      const selectedBm = bookmarks[parseInt(choice, 10) - 1];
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
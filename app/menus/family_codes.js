// Port of app/menus/family_codes.py
import { FamilyCodesInstance } from "../service/family_codes.js";
import { AuthInstance } from "../service/auth.js";
import { getPackagesByFamily } from "./package.js";
import { clearScreen, pause } from "./util.js";
import { ask } from "../../lib/input.js";

export async function showFamilyCodesMenu() {
  const apiKey = AuthInstance.apiKey;

  let inMenu = true;
  while (inMenu) {
    const tokens = await AuthInstance.getActiveTokens();
    clearScreen();
    console.log("=== Family Codes Saved ===");
    const codes = FamilyCodesInstance.list();
    if (!codes || codes.length === 0) {
      console.log("(no family codes saved)");
    } else {
      let idx = 1;
      for (const c of codes) {
        const name = c.name ?? "";
        const ent = c.is_enterprise ?? false ? "Enterprise" : "Consumer";
        console.log(`${idx}. ${name ? name : ""}`);
        idx += 1;
      }
    }

    console.log("---------------------------");
    console.log("00. Kembali ke menu utama");
    console.log("Pilih nomor untuk membuka paket dari family code");

    const choice = await ask("Pilihan: ");
    if (choice === "00") {
      inMenu = false;
      return null;
    }

    // select by number
    if (/^\d+$/.test(choice)) {
      const idx = parseInt(choice, 10);
      if (idx < 1 || idx > codes.length) {
        console.log("Nomor tidak valid.");
        await pause();
        continue;
      }
      const selected = codes[idx - 1];
      await getPackagesByFamily(selected.family_code, selected.is_enterprise ?? false);
      inMenu = false;
      return null;
    }

    console.log("Pilihan tidak valid.");
    await pause();
  }
  return null;
}
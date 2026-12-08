// Port of app/menus/account.py
import { getOtp, submitOtp } from "../client/ciam.js";
import { clearScreen, pause } from "./util.js";
import { AuthInstance } from "../service/auth.js";
import { ask } from "../../lib/input.js";

export function showLoginMenu() {
  clearScreen();
  console.log("-------------------------------------------------------");
  console.log("Login ke MyXL");
  console.log("-------------------------------------------------------");
  console.log("1. Request OTP");
  console.log("2. Submit OTP");
  console.log("99. Tutup aplikasi");
  console.log("-------------------------------------------------------");
}

export async function loginPrompt(apiKey) {
  clearScreen();
  console.log("-------------------------------------------------------");
  console.log("Login ke MyXL");
  console.log("-------------------------------------------------------");
  console.log("Masukan nomor XL (Contoh 6281234567890):");
  const phoneNumber = await ask("Nomor: ");

  if (!phoneNumber.startsWith("628") || phoneNumber.length < 10 || phoneNumber.length > 14) {
    console.log(
      "Nomor tidak valid. Pastikan nomor diawali dengan '628' dan memiliki panjang yang benar.",
    );
    return [null, null];
  }

  try {
    const subscriberId = await getOtp(phoneNumber);
    if (!subscriberId) {
      return [null, null];
    }
    console.log("OTP Berhasil dikirim ke nomor Anda.");

    let tryCount = 5;
    while (tryCount > 0) {
      console.log(`Sisa percobaan: ${tryCount}`);
      const otp = await ask("Masukkan OTP yang telah dikirim: ");
      if (!/^\d+$/.test(otp) || otp.length !== 6) {
        console.log("OTP tidak valid. Pastikan OTP terdiri dari 6 digit angka.");
        continue;
      }

      const tokens = await submitOtp(apiKey, "SMS", phoneNumber, otp);
      if (!tokens) {
        console.log("OTP salah. Silahkan coba lagi.");
        tryCount -= 1;
        continue;
      }

      console.log("Berhasil login!");
      return [phoneNumber, tokens.refresh_token];
    }

    console.log("Gagal login setelah beberapa percobaan. Silahkan coba lagi nanti.");
    return [null, null];
  } catch (e) {
    console.log(`Gagal login: ${e.message ?? e}`);
    return [null, null];
  }
}

export async function showAccountMenu() {
  clearScreen();
  AuthInstance.loadTokens();
  let users = AuthInstance.refreshTokens;
  let activeUser = await AuthInstance.getActiveUser();

  let inAccountMenu = true;
  let addUser = false;
  while (inAccountMenu) {
    clearScreen();
    console.log("-------------------------------------------------------");
    if ((await AuthInstance.getActiveUser()) === null || addUser) {
      const [number, refreshToken] = await loginPrompt(AuthInstance.apiKey);
      if (!refreshToken) {
        console.log("Gagal menambah akun. Silahkan coba lagi.");
        await pause();
        continue;
      }

      await AuthInstance.addRefreshToken(parseInt(number, 10), refreshToken);
      AuthInstance.loadTokens();
      users = AuthInstance.refreshTokens;
      activeUser = await AuthInstance.getActiveUser();

      if (addUser) {
        addUser = false;
      }
      continue;
    }

    console.log("Akun Tersimpan:");
    if (!users || users.length === 0) {
      console.log("Tidak ada akun tersimpan.");
    }

    let idx = 0;
    for (const user of users) {
      const isActive = activeUser && user.number === activeUser.number;
      const activeMarker = isActive ? "✅" : "";

      let number = String(user.number ?? "");
      number = number + " ".repeat(Math.max(0, 14 - number.length));

      const subType = center(user.subscription_type ?? "", 12);
      console.log(`${idx + 1}. ${number} [${subType}] ${activeMarker}`);
      idx += 1;
    }

    console.log("-".repeat(55));
    console.log("Command:");
    console.log("0: Tambah Akun");
    console.log("Masukan nomor urut akun untuk berganti.");
    console.log("Masukan del <nomor urut> untuk menghapus akun tertentu.");
    console.log("00: Kembali ke menu utama");
    console.log("-".repeat(55));
    const inputStr = await ask("Pilihan:");
    if (inputStr === "00") {
      inAccountMenu = false;
      return activeUser ? activeUser.number : null;
    } else if (inputStr === "0") {
      addUser = true;
      continue;
    } else if (/^\d+$/.test(inputStr) && parseInt(inputStr, 10) >= 1 && parseInt(inputStr, 10) <= users.length) {
      const selectedUser = users[parseInt(inputStr, 10) - 1];
      return selectedUser.number;
    } else if (inputStr.startsWith("del ")) {
      const parts = inputStr.split(/\s+/);
      if (parts.length === 2 && /^\d+$/.test(parts[1])) {
        const delIndex = parseInt(parts[1], 10);

        if (activeUser && users[delIndex - 1] && users[delIndex - 1].number === activeUser.number) {
          console.log(
            "Tidak dapat menghapus akun aktif. Silahkan ganti akun terlebih dahulu.",
          );
          await pause();
          continue;
        }

        if (delIndex >= 1 && delIndex <= users.length) {
          const userToDelete = users[delIndex - 1];
          const confirm = await ask(
            `Yakin ingin menghapus akun ${userToDelete.number}? (y/n): `,
          );
          if (confirm.toLowerCase() === "y") {
            await AuthInstance.removeRefreshToken(userToDelete.number);
            users = AuthInstance.refreshTokens;
            activeUser = await AuthInstance.getActiveUser();
            console.log("Akun berhasil dihapus.");
            await pause();
          } else {
            console.log("Penghapusan akun dibatalkan.");
            await pause();
          }
        } else {
          console.log("Nomor urut tidak valid.");
          await pause();
        }
      } else {
        console.log("Perintah tidak valid. Gunakan format: del <nomor urut>");
        await pause();
      }
      continue;
    } else {
      console.log("Input tidak valid. Silahkan coba lagi.");
      await pause();
      continue;
    }
  }
}

function center(s, width) {
  if (s.length >= width) return s;
  const total = width - s.length;
  const left = Math.floor(total / 2);
  return " ".repeat(left) + s + " ".repeat(total - left);
}
// Port of app/menus/payment.py
import { getTransactionHistory } from "../client/engsel.js";
import { clearScreen } from "./util.js";
import { ask } from "../../lib/input.js";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatWib(ts) {
  // Python: datetime.fromtimestamp(ts) then subtract 7 hours.
  const d = new Date(ts * 1000);
  const dtJakarta = new Date(d.getTime() - 7 * 3600 * 1000);
  const dd = String(dtJakarta.getUTCDate()).padStart(2, "0");
  const month = MONTHS[dtJakarta.getUTCMonth()];
  const yyyy = dtJakarta.getUTCFullYear();
  const hh = String(dtJakarta.getUTCHours()).padStart(2, "0");
  const mm = String(dtJakarta.getUTCMinutes()).padStart(2, "0");
  return `${dd} ${month} ${yyyy} | ${hh}:${mm} WIB`;
}

export async function showTransactionHistory(apiKey, tokens) {
  let inTransactionMenu = true;

  while (inTransactionMenu) {
    clearScreen();
    console.log("-------------------------------------------------------");
    console.log("Riwayat Transaksi");
    console.log("-------------------------------------------------------");

    let history = [];
    try {
      const data = await getTransactionHistory(apiKey, tokens);
      history = data.list ?? [];
    } catch (e) {
      console.log(`Gagal mengambil riwayat transaksi: ${e.message ?? e}`);
      history = [];
    }

    if (history.length === 0) {
      console.log("Tidak ada riwayat transaksi.");
    }

    let idx = 1;
    for (const transaction of history) {
      const transactionTimestamp = transaction.timestamp ?? 0;
      const formattedTime = formatWib(transactionTimestamp);

      console.log(`${idx}. ${transaction.title} - ${transaction.price}`);
      console.log(`   Tanggal: ${formattedTime}`);
      console.log(`   Metode Pembayaran: ${transaction.payment_method_label}`);
      console.log(`   Status Transaksi: ${transaction.status}`);
      console.log(`   Status Pembayaran: ${transaction.payment_status}`);
      console.log("-------------------------------------------------------");
      idx += 1;
    }

    console.log("0. Refresh");
    console.log("00. Kembali ke Menu Utama");
    const choice = await ask("Pilih opsi: ");
    if (choice === "0") {
      continue;
    } else if (choice === "00") {
      inTransactionMenu = false;
    } else {
      console.log("Opsi tidak valid. Silakan coba lagi.");
    }
  }
}
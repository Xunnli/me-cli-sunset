// Port of app/menus/notification.py
import { clearScreen } from "./util.js";
import { getNotificationDetail, dashboardSegments } from "../client/engsel.js";
import { AuthInstance } from "../service/auth.js";
import { ask } from "../../lib/input.js";

const WIDTH = 55;

export async function showNotificationMenu() {
  let inNotificationMenu = true;
  while (inNotificationMenu) {
    clearScreen();
    console.log("Fetching notifications...");

    const apiKey = AuthInstance.apiKey;
    const tokens = await AuthInstance.getActiveTokens();

    const notificationsRes = await dashboardSegments(apiKey, tokens);
    if (!notificationsRes) {
      console.log("No notifications found.");
      return;
    }

    const notifications =
      notificationsRes?.data?.notification?.data ?? [];
    if (!notifications || notifications.length === 0) {
      console.log("No notifications available.");
      return;
    }

    console.log("=".repeat(WIDTH));
    console.log("Notifications:");
    console.log("=".repeat(WIDTH));
    let unreadCount = 0;
    let idx = 0;
    for (const notification of notifications) {
      const isRead = notification.is_read ?? false;
      const fullMessage = notification.full_message ?? "";
      const briefMessage = notification.brief_message ?? "";
      const time = notification.timestamp ?? "";

      let status = "";
      if (isRead) {
        status = "READ";
      } else {
        status = "UNREAD";
        unreadCount += 1;
      }

      console.log(`${idx + 1}. [${status}] ${briefMessage}`);
      console.log(`- Time: ${time}`);
      console.log(`- ${fullMessage}`);
      console.log("-".repeat(WIDTH));
      idx += 1;
    }
    console.log(`Total notifications: ${notifications.length} | Unread: ${unreadCount}`);
    console.log("=".repeat(WIDTH));
    console.log("1. Read All Unread Notifications");
    console.log("00. Back to Main Menu");
    console.log("=".repeat(WIDTH));
    const choice = await ask("Enter your choice: ");
    if (choice === "1") {
      for (const notification of notifications) {
        if (notification.is_read ?? false) {
          continue;
        }
        const notificationId = notification.notification_id;
        const detail = await getNotificationDetail(apiKey, tokens, notificationId);
        if (detail) {
          console.log(`Mark as READ notification ID: ${notificationId}`);
        }
      }
      await ask("Press Enter to return to the notification menu...");
    } else if (choice === "00") {
      inNotificationMenu = false;
    } else {
      console.log("Invalid choice. Please try again.");
    }
  }
}
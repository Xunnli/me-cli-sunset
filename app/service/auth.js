// Port of app/service/auth.py
import fs from "fs";
import { getNewToken } from "../client/ciam.js";
import { getProfile } from "../client/engsel.js";
import { ensureApiKey } from "../util.js";
import { ask } from "../../lib/input.js";

class Auth {
  constructor() {
    this.apiKey = "";
    this.refreshTokens = [];
    this.activeUser = null;
    this.lastRefreshTime = null;

    this.apiKey = ensureApiKey();

    if (fs.existsSync("refresh-tokens.json")) {
      this.loadTokens();
    } else {
      fs.writeFileSync("refresh-tokens.json", JSON.stringify([], null, 4));
    }

    this.loadActiveNumber();
    this.lastRefreshTime = Math.floor(Date.now() / 1000);
  }

  loadTokens() {
    const refreshTokens = JSON.parse(fs.readFileSync("refresh-tokens.json", "utf-8"));

    if (refreshTokens.length !== 0) {
      this.refreshTokens = [];
    }

    for (const rt of refreshTokens) {
      if ("number" in rt && "refresh_token" in rt) {
        this.refreshTokens.push(rt);
      } else {
        console.log(`Invalid token entry: ${JSON.stringify(rt)}`);
      }
    }
  }

  async addRefreshToken(number, refreshToken) {
    const existing = this.refreshTokens.find((rt) => rt.number === number) ?? null;
    if (existing) {
      existing.refresh_token = refreshToken;
    } else {
      const tokens = await getNewToken(this.apiKey, refreshToken, "");
      const profileData = await getProfile(this.apiKey, tokens.access_token, tokens.id_token);
      const subId = profileData.profile.subscriber_id;
      const subType = profileData.profile.subscription_type;

      this.refreshTokens.push({
        number: parseInt(number, 10),
        subscriber_id: subId,
        subscription_type: subType,
        refresh_token: refreshToken,
      });
    }

    this.writeTokensToFile();

    await this.setActiveUser(number);
  }

  async removeRefreshToken(number) {
    this.refreshTokens = this.refreshTokens.filter((rt) => rt.number !== number);

    fs.writeFileSync("refresh-tokens.json", JSON.stringify(this.refreshTokens, null, 4));

    if (this.activeUser && this.activeUser.number === number) {
      if (this.refreshTokens.length !== 0) {
        const firstRt = this.refreshTokens[0];
        const tokens = await getNewToken(
          this.apiKey,
          firstRt.refresh_token,
          firstRt.subscriber_id ?? "",
        );
        if (tokens) {
          await this.setActiveUser(firstRt.number);
        }
      } else {
        await ask("No users left. Press Enter to continue...");
        this.activeUser = null;
      }
    }
  }

  async setActiveUser(number) {
    const rtEntry = this.refreshTokens.find((rt) => rt.number === number) ?? null;
    if (!rtEntry) {
      console.log(`No refresh token found for number: ${number}`);
      await ask("Press Enter to continue...");
      return false;
    }

    const tokens = await getNewToken(this.apiKey, rtEntry.refresh_token, rtEntry.subscriber_id ?? "");
    if (!tokens) {
      console.log(
        `Failed to get tokens for number: ${number}. The refresh token might be invalid or expired.`,
      );
      await ask("Press Enter to continue...");
      return false;
    }

    const profileData = await getProfile(this.apiKey, tokens.access_token, tokens.id_token);
    const subscriberId = profileData.profile.subscriber_id;
    const subscriptionType = profileData.profile.subscription_type;

    this.activeUser = {
      number: parseInt(number, 10),
      subscriber_id: subscriberId,
      subscription_type: subscriptionType,
      tokens,
    };

    rtEntry.subscriber_id = subscriberId;
    rtEntry.subscription_type = subscriptionType;

    rtEntry.refresh_token = tokens.refresh_token;
    this.writeTokensToFile();

    this.lastRefreshTime = Math.floor(Date.now() / 1000);

    this.writeActiveNumber();
    return true;
  }

  async renewActiveUserToken() {
    if (this.activeUser) {
      const tokens = await getNewToken(
        this.apiKey,
        this.activeUser.tokens.refresh_token,
        this.activeUser.subscriber_id,
      );
      if (tokens) {
        this.activeUser.tokens = tokens;
        this.lastRefreshTime = Math.floor(Date.now() / 1000);
        await this.addRefreshToken(this.activeUser.number, this.activeUser.tokens.refresh_token);

        console.log("Active user token renewed successfully.");
        return true;
      } else {
        console.log("Failed to renew active user token.");
        await ask("Press Enter to continue...");
      }
    } else {
      console.log("No active user set or missing refresh token.");
      await ask("Press Enter to continue...");
    }
    return false;
  }

  async getActiveUser() {
    if (!this.activeUser) {
      if (this.refreshTokens.length !== 0) {
        const firstRt = this.refreshTokens[0];
        const tokens = await getNewToken(
          this.apiKey,
          firstRt.refresh_token,
          firstRt.subscriber_id ?? "",
        );
        if (tokens) {
          await this.setActiveUser(firstRt.number);
        }
      }
      return null;
    }

    if (
      this.lastRefreshTime === null ||
      Math.floor(Date.now() / 1000) - this.lastRefreshTime > 300
    ) {
      await this.renewActiveUserToken();
      this.lastRefreshTime = Math.floor(Date.now() / 1000);
    }

    return this.activeUser;
  }

  async getActiveTokens() {
    const activeUser = await this.getActiveUser();
    return activeUser ? activeUser.tokens : null;
  }

  writeTokensToFile() {
    fs.writeFileSync("refresh-tokens.json", JSON.stringify(this.refreshTokens, null, 4));
  }

  writeActiveNumber() {
    if (this.activeUser) {
      fs.writeFileSync("active.number", String(this.activeUser.number));
    } else {
      if (fs.existsSync("active.number")) {
        fs.unlinkSync("active.number");
      }
    }
  }

  async loadActiveNumber() {
    if (fs.existsSync("active.number")) {
      const numberStr = fs.readFileSync("active.number", "utf-8").trim();
      if (/^\d+$/.test(numberStr)) {
        const number = parseInt(numberStr, 10);
        await this.setActiveUser(number);
      }
    }
  }
}

export const AuthInstance = new Auth();
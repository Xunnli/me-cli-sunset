// Port of app/service/decoy.py
import fs from "fs";
import { getPackageDetails } from "../client/engsel.js";
import { AuthInstance } from "./auth.js";

class DecoyPackage {
  constructor() {
    this.decoyBasePath = "decoy_data/decoy-";
    this.subscriberId = null;
    this.subscriptionType = null;

    this.needPrioDecoys = ["PRIORITAS", "PRIOHYBRID", "GO"];
    this.prefix = "default-";

    this.supportedPaymentTypes = ["balance", "qris", "qris0"];

    this.initialDecoys = {
      "default-balance": { option_code: "", price: 0, last_fetched_at: 0 },
      "default-qris": { option_code: "", price: 0, last_fetched_at: 0 },
      "default-qris0": { option_code: "", price: 0, last_fetched_at: 0 },
      "prio-balance": { option_code: "", price: 0, last_fetched_at: 0 },
      "prio-qris": { option_code: "", price: 0, last_fetched_at: 0 },
      "prio-qris0": { option_code: "", price: 0, last_fetched_at: 0 },
    };

    this.decoys = { ...this.initialDecoys };
  }

  async checkSubscriberChange() {
    const activeUser = await AuthInstance.getActiveUser();
    if (activeUser === null) {
      return;
    }

    const currentSubscriberId = activeUser.subscriber_id ?? "";
    const currentSubscriptionType = activeUser.subscription_type ?? "";
    if (this.subscriberId !== currentSubscriberId) {
      console.log(
        `Subscriber ID changed from ${this.subscriberId} to ${currentSubscriberId}. Resetting decoy data.`,
      );
      this.resetDecoys();
      this.subscriberId = currentSubscriberId;
      this.subscriptionType = currentSubscriptionType;

      if (this.needPrioDecoys.includes(currentSubscriptionType)) {
        this.prefix = "prio-";
      } else {
        this.prefix = "default-";
      }
    }
  }

  async fetchDecoyData(decoyName) {
    const activeUser = await AuthInstance.getActiveUser();
    if (activeUser === null) {
      console.log("No active user. Cannot fetch decoy package.");
      return null;
    }

    const apiKey = AuthInstance.apiKey;
    const tokens = activeUser.tokens;

    const path = this.decoyBasePath + decoyName + ".json";

    try {
      console.log(`Refreshing decoy data for: ${decoyName}`);

      let decoy = {};
      decoy = JSON.parse(fs.readFileSync(path, "utf-8"));

      const decoyData = decoy;
      const decoyPackageDetail = await getPackageDetails(
        apiKey,
        tokens,
        decoyData.family_code,
        decoyData.variant_code,
        decoyData.order,
        decoyData.is_enterprise,
        decoyData.migration_type,
      );

      this.decoys[decoyName] = {
        option_code: decoyPackageDetail.package_option.package_option_code,
        last_fetched_at: Math.floor(Date.now() / 1000),
        price: decoyData.price,
      };

      console.log(`Decoy data for ${decoyName} refreshed successfully.`);
    } catch (e) {
      console.log(`Error fetching decoy data: ${e.message ?? e}`);
    }
  }

  async getDecoy(paymentType) {
    await this.checkSubscriberChange();

    if (!this.supportedPaymentTypes.includes(paymentType)) {
      console.log(`Unsupported payment type: ${paymentType}`);
      return null;
    }

    const decoyName = this.prefix + paymentType;

    let selectedDecoy = this.decoys[decoyName] ?? null;
    if (selectedDecoy === null) {
      return null;
    }

    if (Math.floor(Date.now() / 1000) - selectedDecoy.last_fetched_at > 300) {
      await this.fetchDecoyData(decoyName);
      selectedDecoy = this.decoys[decoyName] ?? null;
    }

    return selectedDecoy;
  }

  resetDecoys() {
    this.decoys = { ...this.initialDecoys };
  }
}

export const DecoyInstance = new DecoyPackage();
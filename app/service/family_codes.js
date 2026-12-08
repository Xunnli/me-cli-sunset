// Port of app/service/family_codes.py
import fs from "fs";

class FamilyCodes {
  constructor() {
    this.codes = [];
    this.filepath = "hot_data/family_codes.json";

    if (fs.existsSync(this.filepath)) {
      this.load();
    } else {
      this._save([]);
    }
  }

  _save(data) {
    for (const c of data) {
      c.is_enterprise = null;
    }
    fs.writeFileSync(this.filepath, JSON.stringify(data, null, 4));
  }

  load() {
    this.codes = JSON.parse(fs.readFileSync(this.filepath, "utf-8"));
    for (const c of this.codes) {
      c.is_enterprise = null;
    }
  }

  save() {
    this._save(this.codes);
  }

  add(familyCode, name = "") {
    if (this.codes.some((c) => c.family_code === familyCode)) {
      console.log("Family code already exists.");
      return false;
    }
    this.codes.push({
      family_code: familyCode,
      is_enterprise: null,
      name,
    });
    this.save();
    console.log("Family code added.");
    return true;
  }

  remove(familyCode) {
    for (let i = 0; i < this.codes.length; i++) {
      if (this.codes[i].family_code === familyCode) {
        this.codes.splice(i, 1);
        this.save();
        console.log("Family code removed.");
        return true;
      }
    }
    console.log("Family code not found.");
    return false;
  }

  list() {
    return this.codes.map((c) => ({
      family_code: c.family_code,
      is_enterprise: null,
      name: c.name ?? "",
    }));
  }
}

export const FamilyCodesInstance = new FamilyCodes();
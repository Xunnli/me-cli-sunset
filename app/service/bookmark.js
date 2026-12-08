// Port of app/service/bookmark.py
import fs from "fs";

class Bookmark {
  constructor() {
    this.packages = [];
    this.filepath = "bookmark.json";

    if (fs.existsSync(this.filepath)) {
      this.loadBookmark();
    } else {
      this._save([]);
    }
  }

  _save(data) {
    fs.writeFileSync(this.filepath, JSON.stringify(data, null, 4));
  }

  _ensureSchema() {
    let updated = false;
    for (const p of this.packages) {
      if (!("family_name" in p)) {
        p.family_name = "";
        updated = true;
      }
      if (!("order" in p)) {
        p.order = 0;
        updated = true;
      }
    }
    if (updated) {
      this.saveBookmark();
    }
  }

  loadBookmark() {
    this.packages = JSON.parse(fs.readFileSync(this.filepath, "utf-8"));
    this._ensureSchema();
  }

  saveBookmark() {
    this._save(this.packages);
  }

  addBookmark(familyCode, familyName, isEnterprise, variantName, optionName, order) {
    const key = [familyCode, variantName, order];

    if (
      this.packages.some(
        (p) => p.family_code === key[0] && p.variant_name === key[1] && p.order === key[2],
      )
    ) {
      console.log("Bookmark already exists.");
      return false;
    }

    this.packages.push({
      family_name: familyName,
      family_code: familyCode,
      is_enterprise: isEnterprise,
      variant_name: variantName,
      option_name: optionName,
      order,
    });
    this.saveBookmark();
    console.log("Bookmark added.");
    return true;
  }

  removeBookmark(familyCode, isEnterprise, variantName, order) {
    for (let i = 0; i < this.packages.length; i++) {
      const p = this.packages[i];
      if (
        p.family_code === familyCode &&
        p.is_enterprise === isEnterprise &&
        p.variant_name === variantName &&
        p.order === order
      ) {
        this.packages.splice(i, 1);
        this.saveBookmark();
        console.log("Bookmark removed.");
        return true;
      }
    }
    console.log("Bookmark not found.");
    return false;
  }

  getBookmarks() {
    return [...this.packages];
  }
}

export const BookmarkInstance = new Bookmark();
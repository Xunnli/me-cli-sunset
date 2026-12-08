// Port of app/type_dict.py
// In Python these are TypedDicts (documentation only). In JS we provide factory
// helpers so callers build plain objects with the expected keys.

export function PaymentItem({
  item_code,
  product_type = "",
  item_price = 0,
  item_name = "",
  tax = 0,
  token_confirmation = "",
} = {}) {
  return { item_code, product_type, item_price, item_name, tax, token_confirmation };
}

export function PackageToBuy({
  family_code,
  is_enterprise,
  variant_name,
} = {}) {
  return { family_code, is_enterprise, variant_name };
}

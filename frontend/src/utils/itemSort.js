/**
 * Custom Line-Item Sorting Utility for SOFAST POS Bill Printing
 *
 * Line items are sorted in ascending alphabetical order (A to Z) based on the item/product name.
 * Items starting with 'A' appear at the top, followed by 'B', 'C', etc.
 *
 * Strict Priority Order for Print Output:
 * 1. Priority 1 (A–Z): Items starting with alphabetic characters 'A' through 'Z'
 *    (strictly excluding 'SF' prefix), sorted ascending (A to Z).
 * 2. Priority 2 (0–9): Items starting with numeric digits '0' through '9',
 *    sorted ascending (0 to 9).
 * 3. Priority 3 ('SF' Prefix): Any items starting with 'SF' (case-insensitive, e.g. SF, sf, Sf)
 *    must be isolated and appended at the bottom of the bill's item list, sorted ascending.
 * 4. Priority 4: Symbols / Other non-alphanumeric.
 * 5. Priority 5: Labour / Services / Non-material charges placed at the very end.
 *
 * Applies exclusively to print preview and physical print layout without altering
 * chronological database or scan order.
 */

export function cleanSortString(str) {
  const trimmed = String(str || '').trim();
  // Strip leading non-alphanumeric characters so quotes/symbols don't skew alphabetical sort
  const cleaned = trimmed.replace(/^[^a-zA-Z0-9]+/, '').trim();
  return cleaned || trimmed;
}

/**
 * Determine item priority based on sorting key:
 * Priority 1: A-Z (excluding SF)
 * Priority 2: 0-9
 * Priority 3: SF prefix (isolated at bottom)
 * Priority 4: Other / Symbols
 * Priority 5: Labour / Services
 */
export function getItemPriority(sortKey, item = null) {
  if (item && (item.jobType === 'Labour' || item.type === 'Labour' || Boolean(item.isService))) {
    return 5;
  }

  const cleaned = cleanSortString(sortKey);
  const code = item ? cleanSortString(item.code || item.itemCode || '') : '';

  // Priority 3: Items starting with 'SF' (case-insensitive) placed at bottom
  if (/^sf/i.test(cleaned) || /^sf/i.test(code)) {
    return 3;
  }

  if (!cleaned) return 4;

  const firstChar = cleaned.charAt(0);

  // Priority 1: Alphabetic characters A-Z (excluding SF)
  if (/[a-zA-Z]/.test(firstChar)) {
    return 1;
  }

  // Priority 2: Numeric digits 0-9
  if (/[0-9]/.test(firstChar)) {
    return 2;
  }

  return 4;
}

/**
 * Extract primary sorting string for an item
 * Prioritizes item/product name (description), falling back to code
 */
export function getItemSortString(item) {
  if (!item) return '';
  const isLabour = item.jobType === 'Labour' || item.type === 'Labour' || Boolean(item.isService);
  if (isLabour) {
    return (item.description || 'Delivery Charge').trim();
  }
  const desc = (item.description || item.name || item.itemName || '').trim();
  const code = (item.code || item.itemCode || '').trim();
  return desc || code || '';
}

/**
 * Natural alphanumeric comparator for strings within the same priority bucket
 */
export function compareStringsNatural(strA, strB) {
  const sA = cleanSortString(strA);
  const sB = cleanSortString(strB);

  if (!sA && !sB) return 0;
  if (!sA) return 1;
  if (!sB) return -1;

  return sA.localeCompare(sB, undefined, { sensitivity: 'base', numeric: true });
}

/**
 * Main comparator for sorting bill print line items:
 * Strict Priority Order: A-Z (excl. SF) -> 0-9 -> SF* (bottom) -> Labour/Services
 */
export function compareBillPrintItems(itemA, itemB) {
  const isLabourA = itemA && (itemA.jobType === 'Labour' || itemA.type === 'Labour' || Boolean(itemA.isService));
  const isLabourB = itemB && (itemB.jobType === 'Labour' || itemB.type === 'Labour' || Boolean(itemB.isService));
  if (isLabourA !== isLabourB) {
    return isLabourA ? 1 : -1;
  }

  const strA = getItemSortString(itemA);
  const strB = getItemSortString(itemB);

  const prioA = getItemPriority(strA, itemA);
  const prioB = getItemPriority(strB, itemB);

  // Different priority buckets: order by priority (1 -> 2 -> 3 -> 4 -> 5)
  if (prioA !== prioB) {
    return prioA - prioB;
  }

  // Same priority bucket: sort ascending naturally (A-Z, 0-9, etc.) by primary string (description)
  const cmp = compareStringsNatural(strA, strB);
  if (cmp !== 0) return cmp;

  // Secondary tie-breaker by code
  const codeA = String(itemA?.code || itemA?.itemCode || '').trim();
  const codeB = String(itemB?.code || itemB?.itemCode || '').trim();
  return compareStringsNatural(codeA, codeB);
}

export default compareBillPrintItems;

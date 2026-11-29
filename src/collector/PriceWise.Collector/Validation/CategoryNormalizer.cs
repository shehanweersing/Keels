using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PriceWise.Collector.Validation;

public static class CategoryNormalizer
{
    public static readonly IReadOnlyList<string> StandardCategories = new[]
    {
        "Fruits",
        "Vegetables",
        "Meat",
        "Seafood",
        "Dairy & Eggs",
        "Bakery",
        "Frozen Food",
        "Snacks & Confectionery",
        "Grocery",
        "Beverages",
        "Household",
        "Personal Care"
    };

    public record CategoryClassification(string Category, bool IsAmbiguous, string? Reason);

    // Explicit, trusted retailer category / sub-department names.
    // When a retailer explicitly assigns one of these, NEVER override it with naive ingredient keywords.
    private static readonly Dictionary<string, string> ExactCategoryMap = new(StringComparer.OrdinalIgnoreCase)
    {
        // Standard 12 names
        ["Fruits"] = "Fruits",
        ["Vegetables"] = "Vegetables",
        ["Meat"] = "Meat",
        ["Seafood"] = "Seafood",
        ["Dairy & Eggs"] = "Dairy & Eggs",
        ["Bakery"] = "Bakery",
        ["Frozen Food"] = "Frozen Food",
        ["Frozen Foods"] = "Frozen Food",
        ["Snacks & Confectionery"] = "Snacks & Confectionery",
        ["Grocery"] = "Grocery",
        ["Beverages"] = "Beverages",
        ["Household"] = "Household",
        ["Personal Care"] = "Personal Care",

        // Cargills MenuCategoryName mappings
        ["Meats"] = "Meat",
        ["Dairy"] = "Dairy & Eggs",
        ["Tea & Coffee"] = "Beverages",
        ["Health & Beauty"] = "Personal Care",
        ["Baby Products"] = "Personal Care",
        ["Food Cupboard"] = "Grocery",
        ["Cooking Essentials"] = "Grocery",
        ["Rice"] = "Grocery",
        ["Seeds & Spices"] = "Grocery",
        ["Desserts & Ingredients"] = "Grocery",
        ["Pet Products"] = "Household",
        ["Auto Care"] = "Household",
        ["Stationery"] = "Household",
        ["Party Shop"] = "Household",

        // Arpico OpenCart category mappings
        ["SEA FOOD"] = "Seafood",
        ["IMPORTED FRUITS"] = "Fruits",
        ["LOCAL FRUITS"] = "Fruits",
        ["ORGANIC FRUIT"] = "Fruits",
        ["LOW COUNTRY VEGETABLES"] = "Vegetables",
        ["UP COUNTRY VEGETABLES"] = "Vegetables",
        ["ORGANIC VEGETABLES"] = "Vegetables",
        ["CONVENIENCE PACKETS"] = "Vegetables",
        ["LEAVES"] = "Vegetables",
        ["POULTRY"] = "Meat",
        ["BEEF"] = "Meat",
        ["PORK"] = "Meat",
        ["MUTTON"] = "Meat",
        ["LAMB"] = "Meat",
        ["DUCK"] = "Meat",
        ["RABBIT"] = "Meat",
        ["PROCESSED MEAT"] = "Meat",
        ["VALUE ADDED MEAT"] = "Meat",
        ["SEASONAL MEAT"] = "Meat",
        ["EGGS"] = "Dairy & Eggs",
        ["FRESH MILK"] = "Dairy & Eggs",
        ["MILK FOOD"] = "Dairy & Eggs",
        ["EVAPORATED MILK"] = "Dairy & Eggs",
        ["BUTTER"] = "Dairy & Eggs",
        ["CHEESE"] = "Dairy & Eggs",
        ["DAIRY CREAM"] = "Dairy & Eggs",
        ["DAIRY DESSERTS"] = "Dairy & Eggs",
        ["DAIRY PROMOTIONAL"] = "Dairy & Eggs",
        ["MAGARINE & SPREADS"] = "Dairy & Eggs",
        ["MARGARINE & SPREADS"] = "Dairy & Eggs",
        ["BOTTLED JUICES"] = "Beverages",
        ["CARBONATED DRINKS"] = "Beverages",
        ["CORDIALS"] = "Beverages",
        ["CLEANING NEEDS"] = "Household",
        ["WASHING AIDS"] = "Household",
        ["PAPER PRODUCTS"] = "Household",
        ["PEST REPELLENT"] = "Household",
        ["AIR FRESHNERS"] = "Household",
        ["TOILETRY NEEDS"] = "Household",
        ["TOILETS NEEDS"] = "Household",
        ["BATTERIES"] = "Household",
        ["PET CARE"] = "Household",
        ["CAR CARE"] = "Household",
        ["GARDENS PRODUCTS"] = "Household",
        ["HOME & LIVING"] = "Household",
        ["PERSONAL NEEDS"] = "Personal Care",
        ["BEAUTY CARE"] = "Personal Care",
        ["CREAMS"] = "Personal Care",
        ["DEODARANTS"] = "Personal Care",
        ["DEODORANTS"] = "Personal Care",
        ["SANITARY NAPKIN"] = "Personal Care",
        ["SHAVING NEEDS"] = "Personal Care",
        ["BABY CARE"] = "Personal Care",
        ["BABY NEEDS"] = "Personal Care",
        ["PHARMACY"] = "Personal Care",
        ["BISCUITS"] = "Snacks & Confectionery",
        ["SNACKS"] = "Snacks & Confectionery",
        ["CONFECTIONERY"] = "Snacks & Confectionery",
        ["General Grocery"] = "Grocery",
        ["RICE AND GRAM"] = "Grocery",
        ["RICE & GRAM"] = "Grocery",
        ["SPICES"] = "Grocery",
        ["OIL"] = "Grocery",
        ["SUGAR"] = "Grocery",
        ["FLOUR"] = "Grocery",
        ["PASTA"] = "Grocery",
        ["CONDIMENTS"] = "Grocery",
        ["SOUPS"] = "Grocery",
        ["SOYA MEAT"] = "Grocery",
        ["BREAKFAST CEREAL"] = "Grocery",
        ["BAKING NEEDS"] = "Grocery",
        ["DESSERTS"] = "Grocery",
        ["JAMS AND SPREADS"] = "Grocery",
        ["CANNED FISH"] = "Seafood",
        ["DRYFISH"] = "Seafood",
        ["CANNED MEAT"] = "Meat",
        ["CANNED FRUIT"] = "Grocery",
        ["CANNED VEGTABLE"] = "Grocery",
        ["BABY FOOD"] = "Grocery",

        // Keells Department / SubDepartment mappings
        ["Chilled"] = "Dairy & Eggs",
        ["Yoghurts & Curd"] = "Dairy & Eggs",
        ["Cream"] = "Dairy & Eggs",
        ["Powdered & Liquid Milk"] = "Dairy & Eggs",
        ["Prepared Food"] = "Bakery",
        ["Tea"] = "Beverages",
        ["Coffee"] = "Beverages",
        ["Water"] = "Beverages",
        ["Malt & Chocolate Drinks"] = "Beverages",
        ["Family Consumption Beverages"] = "Beverages",
        ["Individual Consumption Beverages"] = "Beverages",
        ["Chilled Beverages"] = "Beverages",
        ["Frozen Cheese"] = "Frozen Food",
        ["Frozen Pastry Sheets & Dough"] = "Frozen Food",
        ["Frozen RTC Snacks"] = "Frozen Food",
        ["Processed Meats & Seafood"] = "Frozen Food",
        ["Desserts & Ice Cubes"] = "Frozen Food",
        ["RTC Breads & Wraps"] = "Frozen Food",
        ["Personal Care & Beauty"] = "Personal Care"
    };

    private static readonly Dictionary<string, string> KeellsDeptCodeMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["V"] = "Vegetables",
        ["F"] = "Fruits",
        ["M"] = "Meat",
        ["S"] = "Seafood",
        ["D"] = "Frozen Food",
        ["B"] = "Beverages",
        ["C"] = "Dairy & Eggs",
        ["K"] = "Bakery",
        ["G"] = "Grocery",
        ["H"] = "Household"
    };

    // Generic buckets where product-type classification can refine the category safely
    private static readonly HashSet<string> GenericBuckets = new(StringComparer.OrdinalIgnoreCase)
    {
        "Grocery",
        "General Grocery",
        "Food Cupboard"
    };

    public static string NormalizeCategory(
        string? rawCategory,
        string? productName = null,
        string? departmentCode = null,
        string? subDepartmentCode = null)
    {
        return Classify(rawCategory, productName, departmentCode, subDepartmentCode).Category;
    }

    public static CategoryClassification Classify(
        string? rawCategory,
        string? productName = null,
        string? departmentCode = null,
        string? subDepartmentCode = null)
    {
        var trimmedRaw = rawCategory?.Trim();

        // 1. Specific Keells sub-department overrides
        if (!string.IsNullOrWhiteSpace(subDepartmentCode))
        {
            var sub = subDepartmentCode.Trim().ToUpperInvariant();
            if (sub == "GC3") return new("Dairy & Eggs", false, null);
            if (sub is "KW2" or "GW2") return new("Bakery", false, null);
            if (sub == "B0G") return new("Dairy & Eggs", false, null);
            if (sub == "GBS" || sub == "GSN") return new("Snacks & Confectionery", false, null);
            if (sub.StartsWith("H2") || sub.StartsWith("HP")) return new("Personal Care", false, null);
        }

        // 2. Product-type overrides for known cross-category misplacements in retailer feeds
        //    (e.g., Herbal Teas or Infant Milk Formula inside Cargills "Health & Beauty", or Pet Food inside Keells "H")
        if (!string.IsNullOrWhiteSpace(productName))
        {
            var overrideCat = CheckUnambiguousProductTypeOverride(productName, trimmedRaw, departmentCode);
            if (overrideCat != null)
            {
                return new(overrideCat, false, null);
            }
        }

        // 3. Explicit retailer category match (trusted — never overridden by raw ingredient words)
        if (!string.IsNullOrWhiteSpace(trimmedRaw) && ExactCategoryMap.TryGetValue(trimmedRaw, out var mapped))
        {
            // Only refine when the retailer category itself is a generic bucket (e.g., "General Grocery" or Keells Dept "H")
            if (GenericBuckets.Contains(trimmedRaw) && !string.IsNullOrWhiteSpace(productName))
            {
                var inferred = InferProductTypeFromName(productName);
                if (inferred != null)
                {
                    return new(inferred, false, null);
                }
            }

            if (mapped == "Household" && !string.IsNullOrWhiteSpace(productName))
            {
                var inferred = InferProductTypeFromName(productName);
                if (inferred == "Personal Care" || inferred == "Beverages")
                {
                    return new(inferred, false, null);
                }
            }

            return new(mapped, false, null);
        }

        // 4. Keells departmentCode fallback
        if (!string.IsNullOrWhiteSpace(departmentCode) && KeellsDeptCodeMap.TryGetValue(departmentCode.Trim(), out var deptMapped))
        {
            if ((deptMapped == "Grocery" || deptMapped == "Household") && !string.IsNullOrWhiteSpace(productName))
            {
                var inferred = InferProductTypeFromName(productName);
                if (inferred != null)
                {
                    if (deptMapped == "Household" && inferred != "Personal Care")
                        return new(deptMapped, false, null);
                    return new(inferred, false, null);
                }
            }
            return new(deptMapped, false, null);
        }

        // 5. No specific retailer category — classify by product type, flagging ambiguity if unclear
        if (!string.IsNullOrWhiteSpace(productName))
        {
            var inferred = InferProductTypeFromName(productName);
            if (inferred != null)
            {
                return new(inferred, false, null);
            }
            return new("Grocery", true, "No explicit retailer category and product type could not be unambiguously inferred.");
        }

        return new("Grocery", true, "Missing both retailer category and product name.");
    }

    private static string? CheckUnambiguousProductTypeOverride(string productName, string? rawCategory, string? departmentCode)
    {
        var n = productName.ToLowerInvariant();

        // Pet food must always be Household, even if listed under Personal Care / Baby / Pharmacy
        if (Regex.IsMatch(n, @"\b(cat food|dog food|puppy.*food|kitten.*food|whiskas|pedigree|drools|let`s bite|lets bite)\b"))
            return "Household";

        // Herbal / slimming teas listed under Health & Beauty are Beverages
        if (Regex.IsMatch(n, @"\b(tea|tea bags|green tea|ranawara|koththamalli|kothala himbutu)\b") &&
            !Regex.IsMatch(n, @"\b(tea tree|soap|shampoo|cream|lotion|wash|biscuit|cake)\b"))
            return "Beverages";

        // Baby/toddler/adult milk powders & cereal listed under Health & Beauty or Personal Care
        if (string.Equals(rawCategory, "Personal Care", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(rawCategory, "Health & Beauty", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(rawCategory, "Baby Products", StringComparison.OrdinalIgnoreCase))
        {
            if (Regex.IsMatch(n, @"\b(milk powder|infant formula|cerelac|ensure|pediapro)\b"))
                return "Dairy & Eggs";
        }

        return null;
    }

    /// <summary>
    /// Classifies by finished product type FIRST, and only classifies raw produce as Fruits/Vegetables
    /// when no processed/packaged food indicators are present.
    /// </summary>
    public static string? InferProductTypeFromName(string productName)
    {
        if (string.IsNullOrWhiteSpace(productName))
            return null;

        var n = productName.ToLowerInvariant();

        // 1. Household & Personal Care MUST be checked BEFORE Snacks/Grocery
        //    so "Sensodyne Fresh Mint Toothpaste" -> Personal Care (not mint candy),
        //    and "Kumarika Hair Oil" / "Siddhalepa Peenas Oil" -> Personal Care (not cooking oil).
        if (Regex.IsMatch(n, @"\b(detergent|washing powder|dishwash|dish wash|floor cleaner|toilet cleaner|bleach|harpic|surf excel|sunlight|vim|fabric softener|tissue|toilet roll|serviette|mosquito|air freshener|air freshner|garbage bag|cat food|dog food|whiskas|pedigree|led bulb|lighter|punch machine)\b"))
            return "Household";

        if (Regex.IsMatch(n, @"\b(shampoo|conditioner|toothpaste|toothbrush|mouthwash|body wash|face wash|face cream|body lotion|body milk|hair oil|baby wash|deodorant|perfume|cologne|sanitary|razor|shaving|talc|lipstick|soap|sunscreen|moisturiz|balm|inhaler|cough syrup|cough lozenge|cough lozenges|peenas oil)\b")
            && !Regex.IsMatch(n, @"\b(dish|laundry|washing powder|floor|toilet)\b"))
            return "Personal Care";

        // 2. Flavoured Milk & Beverages (checked before Snacks/Grocery so "Chocolate Flavoured Milk"
        //    stays Dairy & Eggs/Beverages and "Sugar Free Energy Drink" stays Beverages)
        if (Regex.IsMatch(n, @"\b(flavoured milk|flavored milk|milk tetra)\b") && !Regex.IsMatch(n, @"\b(biscuit|cake|ice cream|pudding)\b"))
            return "Dairy & Eggs";

        // 3. Snacks & Confectionery MUST be checked BEFORE Fruits/Vegetables
        //    so "Onion Starz", "Onion Ringz", "Onion Biscuits", "Ginger Biscuit",
        //    "Potato Cracker", "Lemon Puff", "Strawberry Wafer" stay Snacks & Confectionery.
        if (Regex.IsMatch(n, @"\b(biscuit|biscuits|cookie|cookies|cracker|crackers|wafer|wafers|chips|crisps|snack|snacks|starz|ringz|murukku|mixture|popcorn|puff|chocolate|toffee|candy|candies|lollipop|chewing gum|gum|marshmallow|jujubes|mint|mints|sweets|bite|bytes|tipi tip)\b")
            && !Regex.IsMatch(n, @"\b(cat food|dog food|rice & curry|soap|cream|maldive fish|toothpaste|gel)\b"))
            return "Snacks & Confectionery";

        // 4. Frozen Food
        if (Regex.IsMatch(n, @"\b(ice cream|frozen|nuggets|french fries|paratha|ice cubes)\b"))
            return "Frozen Food";

        // 5. Pantry / Condiments / Cooking Ingredients (checked BEFORE raw Fruits/Vegetables/Meat)
        //    Note: exclude "sugar free" / "less sugar" / "zero sugar" from matching "sugar".
        var nForGrocery = Regex.Replace(n, @"\b(sugar free|less sugar|zero sugar|no added sugar)\b", " ");
        if (Regex.IsMatch(nForGrocery, @"\b(basmati|samba|nadu|kekulu|red rice|white rice|dhal|lentil|flour|oil|sugar|salt|vinegar|sauce|ketchup|chutney|pickle|sambol|jam|marmalade|puree|paste|curry mix|curry powder|masala|spice|noodles|pasta|spaghetti|macaroni|gnocchi|vermicelli|soup|stock cube|colouring|coloring|essence|yeast|honey|spread|cereal|oats|corn flakes|soya meat|margarine)\b"))
            return "Grocery";

        // 6. Beverages (checked before Dairy/Fruits so "Daily Milk Banana", "Orange Juice", "Ginger Tea" are handled properly)
        if (Regex.IsMatch(n, @"\b(tea|coffee|nescafe|dilmah|watawala|lipton|zesta|juice|nectar|cordial|cola|pepsi|sprite|fanta|necto|egb|ginger beer|soda|mineral water|drinking water|milo|nestomalt|horlicks|viva|energy drink|flavoured milk|flavored milk)\b")
            && !Regex.IsMatch(n, @"\b(ice cream|soap|shampoo)\b"))
            return "Beverages";

        // 7. Dairy & Eggs
        if (Regex.IsMatch(n, @"\b(fresh milk|uht milk|milk powder|condensed milk|yoghurt|yogurt|curd|cheese|butter|eggs|brown eggs|white eggs|quail eggs|whipping cream|dairy cream)\b")
            && !Regex.IsMatch(n, @"\b(body milk|coconut milk|soya milk)\b"))
            return "Dairy & Eggs";

        // 8. Bakery
        if (Regex.IsMatch(n, @"\b(bread|bun|buns|cake|pastry|croissant|muffin|donut|doughnut|rusk|sandwich)\b")
            && !Regex.IsMatch(n, @"\b(bread crumbs|breadcrumbs|cake mix)\b"))
            return "Bakery";

        // 9. Seafood
        if (Regex.IsMatch(n, @"\b(prawns|shrimp|tuna|salmon|mackerel|seer|thalapath|kelawalla|sprats|cuttlefish|crab|squid|dry fish|dryfish|maldive fish|canned fish)\b"))
            return "Seafood";

        // 10. Meat
        if (Regex.IsMatch(n, @"\b(chicken|beef|pork|mutton|lamb|duck|sausage|sausages|bockwurst|meatballs|meat balls|bacon|ham|salami)\b")
            && !Regex.IsMatch(n, @"\b(flavour|flavor|soya|cat food|dog food)\b"))
            return "Meat";

        // 11. Raw Fruits & Vegetables (ONLY when none of the processed-food rules matched)
        if (Regex.IsMatch(n, @"\b(apple|banana|plantain|orange|mandarin|mango|papaya|pineapple|watermelon|grapes|pear|kiwi|strawberry|avocado|guava|wood apple|woodapple|pomegranate|lemon|lime|passion fruit|rambutan|mangosteen)\b"))
            return "Fruits";

        if (Regex.IsMatch(n, @"\b(tomato|potato|potatoes|sweet potato|sweet potatoes|onion|big onion|red onion|spring onion|carrot|cabbage|leeks|beans|green beans|butter beans|brinjal|thalana batu|okra|pumpkin|beetroot|broccoli|lettuce|cucumber|capsicum|garlic|ginger|curry leaves|spinach|gotukola|mukunuwenna|bitter gourd|snake gourd|drumstick|kohila|lotus root|batana)\b"))
            return "Vegetables";

        return null;
    }
}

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
        "Grocery",
        "Beverages",
        "Household",
        "Personal Care"
    };

    private static readonly Dictionary<string, string> ExactCategoryMap = new(StringComparer.OrdinalIgnoreCase)
    {
        // Standard names
        ["Fruits"] = "Fruits",
        ["Vegetables"] = "Vegetables",
        ["Meat"] = "Meat",
        ["Seafood"] = "Seafood",
        ["Dairy & Eggs"] = "Dairy & Eggs",
        ["Bakery"] = "Bakery",
        ["Frozen Food"] = "Frozen Food",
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
        ["Snacks & Confectionery"] = "Grocery",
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
        ["General Grocery"] = "Grocery",
        ["RICE AND GRAM"] = "Grocery",
        ["RICE & GRAM"] = "Grocery",
        ["SPICES"] = "Grocery",
        ["OIL"] = "Grocery",
        ["SUGAR"] = "Grocery",
        ["FLOUR"] = "Grocery",
        ["PASTA"] = "Grocery",
        ["BISCUITS"] = "Grocery",
        ["SNACKS"] = "Grocery",
        ["CONFECTIONERY"] = "Grocery",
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

    public static string NormalizeCategory(
        string? rawCategory,
        string? productName = null,
        string? departmentCode = null,
        string? subDepartmentCode = null)
    {
        var trimmedRaw = rawCategory?.Trim();

        // 1. Specific Keells sub-department overrides before generic department codes
        if (!string.IsNullOrWhiteSpace(subDepartmentCode))
        {
            var sub = subDepartmentCode.Trim().ToUpperInvariant();
            if (sub == "GC3") return "Dairy & Eggs"; // Eggs
            if (sub is "KW2" or "GW2") return "Bakery";
            if (sub == "B0G") return "Dairy & Eggs"; // Powdered & Liquid Milk
            if (sub.StartsWith("H2") || sub.StartsWith("HP")) return "Personal Care";
        }

        // 2. Exact match on raw retailer category / sub-department name
        if (!string.IsNullOrWhiteSpace(trimmedRaw) && ExactCategoryMap.TryGetValue(trimmedRaw, out var mapped))
        {
            // If mapped to a generic bucket ("Grocery" or "Household"), check if productName gives a sharper, unambiguous category
            if ((mapped == "Grocery" || mapped == "Household") && !string.IsNullOrWhiteSpace(productName))
            {
                var inferred = InferFromProductName(productName);
                if (inferred != null)
                {
                    // Only override Household -> Personal Care (since Keells puts Personal Care under Dept H)
                    // or Grocery -> specific category when clearly identifiable
                    if (mapped == "Household" && inferred == "Personal Care")
                        return inferred;
                    if (mapped == "Grocery")
                        return inferred;
                }
            }
            return mapped;
        }

        // 3. Keells departmentCode fallback
        if (!string.IsNullOrWhiteSpace(departmentCode) && KeellsDeptCodeMap.TryGetValue(departmentCode.Trim(), out var deptMapped))
        {
            if ((deptMapped == "Grocery" || deptMapped == "Household") && !string.IsNullOrWhiteSpace(productName))
            {
                var inferred = InferFromProductName(productName);
                if (inferred != null)
                {
                    if (deptMapped == "Household" && inferred == "Personal Care")
                        return inferred;
                    if (deptMapped == "Grocery")
                        return inferred;
                }
            }
            return deptMapped;
        }

        // 4. Substring heuristic on rawCategory
        if (!string.IsNullOrWhiteSpace(trimmedRaw))
        {
            var lower = trimmedRaw.ToLowerInvariant();
            if (lower.Contains("fruit")) return "Fruits";
            if (lower.Contains("veg")) return "Vegetables";
            if (lower.Contains("meat") || lower.Contains("chicken") || lower.Contains("poultry") || lower.Contains("beef") || lower.Contains("pork") || lower.Contains("mutton")) return "Meat";
            if (lower.Contains("seafood") || lower.Contains("sea food") || lower.Contains("fish") || lower.Contains("prawn")) return "Seafood";
            if (lower.Contains("dairy") || lower.Contains("egg") || lower.Contains("milk") || lower.Contains("cheese") || lower.Contains("yoghurt") || lower.Contains("yogurt") || lower.Contains("butter") || lower.Contains("curd")) return "Dairy & Eggs";
            if (lower.Contains("bak") || lower.Contains("bread") || lower.Contains("cake") || lower.Contains("pastry")) return "Bakery";
            if (lower.Contains("frozen") || lower.Contains("ice cream")) return "Frozen Food";
            if (lower.Contains("bever") || lower.Contains("drink") || lower.Contains("juice") || lower.Contains("tea") || lower.Contains("coffee") || lower.Contains("water") || lower.Contains("soda")) return "Beverages";
            if (lower.Contains("personal") || lower.Contains("beauty") || lower.Contains("skin") || lower.Contains("hair") || lower.Contains("oral") || lower.Contains("shampoo") || lower.Contains("soap") || lower.Contains("hygiene") || lower.Contains("baby care") || lower.Contains("pharmacy")) return "Personal Care";
            if (lower.Contains("house") || lower.Contains("clean") || lower.Contains("laundry") || lower.Contains("detergent") || lower.Contains("paper") || lower.Contains("pet")) return "Household";
        }

        // 5. Product name inference fallback
        if (!string.IsNullOrWhiteSpace(productName))
        {
            var inferred = InferFromProductName(productName);
            if (inferred != null) return inferred;
        }

        return "Grocery";
    }

    public static string? InferFromProductName(string productName)
    {
        if (string.IsNullOrWhiteSpace(productName))
            return null;

        var n = productName.ToLowerInvariant();

        if (Regex.IsMatch(n, @"\b(ice cream|frozen|nuggets|french fries|paratha|roti|sausage|meatballs|bacon|ham|salami)\b"))
            return n.Contains("ice cream") || n.Contains("frozen") || n.Contains("nuggets") || n.Contains("french fries") || n.Contains("paratha")
                ? "Frozen Food"
                : "Meat";

        if (Regex.IsMatch(n, @"\b(shampoo|conditioner|toothpaste|toothbrush|mouthwash|body wash|face wash|face cream|body lotion|body milk|deodorant|perfume|cologne|sanitary|razor|shaving|talc|lipstick|soap|sunscreen|moisturiz)\b")
            && !Regex.IsMatch(n, @"\b(dish|laundry|washing powder|floor|toilet)\b"))
            return "Personal Care";

        if (Regex.IsMatch(n, @"\b(detergent|washing powder|dishwash|dish wash|floor cleaner|toilet cleaner|bleach|harpic|surf excel|sunlight|vim|fabric softener|tissue|toilet roll|serviette|mosquito|air freshener|garbage bag)\b"))
            return "Household";

        if (Regex.IsMatch(n, @"\b(fresh milk|uht milk|milk powder|condensed milk|yoghurt|yogurt|curd|cheese|butter|margarine|eggs|brown eggs|white eggs|cream|ghee)\b")
            && !Regex.IsMatch(n, @"\b(biscuit|cracker|chocolate|tea|soap|body milk)\b"))
            return "Dairy & Eggs";

        if (Regex.IsMatch(n, @"\b(bread|bun|buns|cake|pastry|croissant|muffin|donut|doughnut|rusk|sandwich)\b")
            && !Regex.IsMatch(n, @"\b(ice cream|biscuit|flour|crumbs)\b"))
            return "Bakery";

        if (Regex.IsMatch(n, @"\b(prawns|shrimp|tuna|salmon|mackerel|seer|thalapath|kelawalla|sprats|cuttlefish|crab|squid|dry fish|dryfish|maldive fish)\b"))
            return "Seafood";

        if (Regex.IsMatch(n, @"\b(chicken|beef|pork|mutton|lamb|turkey|duck)\b")
            && !Regex.IsMatch(n, @"\b(noodles|soup|cube|flavour|flavor|soya|biscuit|cat food|dog food)\b"))
            return "Meat";

        if (Regex.IsMatch(n, @"\b(apple|banana|orange|mandarin|mango|papaya|pineapple|watermelon|grapes|pear|kiwi|strawberry|avocado|guava|woodapple|pomegranate|lemon|lime)\b")
            && !Regex.IsMatch(n, @"\b(juice|jam|cordial|nectar|flavour|flavor|tea|yoghurt|soap|shampoo|jelly|vinegar)\b"))
            return "Fruits";

        if (Regex.IsMatch(n, @"\b(tomato|potato|onion|carrot|cabbage|leeks|beans|brinjal|okra|pumpkin|beetroot|cucumber|capsicum|garlic|ginger|spinach|gotukola|mukunuwenna|bitter gourd|snake gourd|drumstick)\b")
            && !Regex.IsMatch(n, @"\b(sauce|ketchup|chips|crisp|soup|powder|paste|pickle)\b"))
            return "Vegetables";

        if (Regex.IsMatch(n, @"\b(tea|coffee|nescafe|dilmah|watawala|lipton|zesta|juice|nectar|cordial|cola|pepsi|sprite|fanta|necto|egb|ginger beer|soda|mineral water|drinking water|milo|nestomalt|horlicks|viva|energy drink)\b")
            && !Regex.IsMatch(n, @"\b(biscuit|cake|ice cream|soap)\b"))
            return "Beverages";

        return null;
    }
}

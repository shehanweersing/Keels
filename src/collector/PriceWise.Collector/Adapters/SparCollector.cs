using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using PriceWise.Collector.Matching;
using PriceWise.Collector.Models;
using PriceWise.Collector.Validation;

namespace PriceWise.Collector.Adapters;

public class SparCollector : ISupermarketCollector
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<SparCollector> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static readonly (string Handle, string CategoryHint)[] PriorityCollections =
    {
        ("fruit-imported", "Fruits"),
        ("fruit-local", "Fruits"),
        ("up-country", "Vegetables"),
        ("low-country", "Vegetables"),
        ("pola", "Vegetables"),
        ("chicken", "Meat"),
        ("beef", "Meat"),
        ("pork", "Meat"),
        ("mutton", "Meat"),
        ("frozen-fish", "Seafood"),
        ("seafood", "Seafood"),
        ("eggs", "Dairy & Eggs"),
        ("dairy", "Dairy & Eggs"),
        ("milk-powder", "Dairy & Eggs"),
        ("bakery", "Bakery"),
        ("bread", "Bakery"),
        ("buns", "Bakery"),
        ("cakes", "Bakery"),
        ("frozen-food", "Frozen Food"),
        ("ice-cream", "Frozen Food"),
        ("biscuits", "Snacks & Confectionery"),
        ("confectionery-s-s", "Snacks & Confectionery"),
        ("breakfast-snacks", "Snacks & Confectionery"),
        ("rice", "Grocery"),
        ("dhal", "Grocery"),
        ("spices", "Grocery"),
        ("noodles-pasta", "Grocery"),
        ("oils-fats", "Grocery"),
        ("sugar-sweeteners", "Grocery"),
        ("beverages", "Beverages"),
        ("household", "Household"),
        ("air-fresheners", "Household"),
        ("baby-care", "Personal Care"),
        ("body-wash-shower-gel", "Personal Care"),
        ("personal-care", "Personal Care")
    };

    public string SupermarketSlug => "spar";
    public string SupermarketName => "SPAR Supermarket";
    public string WebsiteUrl => "https://spar2u.lk/";
    public string IntegrationStatus => "active";
    public string? StatusReason => "Live public Shopify JSON catalog (/collections.json + /collections/{handle}/products.json) permitted under robots.txt.";

    public SparCollector(HttpClient httpClient, ILogger<SparCollector> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<CollectorResult> CollectProductsAsync(IEnumerable<string> searchTerms, CancellationToken cancellationToken = default)
    {
        var collected = new List<RawProductItem>();
        var seenIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        int totalChecked = 0;

        _logger.LogInformation("Starting SPAR Supermarket Shopify JSON collection...");

        try
        {
            // Step 1: Discover active collections from /collections.json
            var discoveredMap = await FetchDiscoveredCollectionsAsync(cancellationToken);
            var handlesToCrawl = new List<(string Handle, string CategoryHint)>();
            var addedHandles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var (handle, hint) in PriorityCollections)
            {
                if (discoveredMap.Count == 0 || discoveredMap.ContainsKey(handle))
                {
                    if (addedHandles.Add(handle))
                        handlesToCrawl.Add((handle, hint));
                }
            }

            // Include any additional non-empty collections discovered that aren't already queued (up to 45 total)
            foreach (var kv in discoveredMap.Values.OrderByDescending(c => c.ProductsCount))
            {
                if (handlesToCrawl.Count >= 45)
                    break;
                if (kv.ProductsCount > 0 && !string.IsNullOrWhiteSpace(kv.Handle) && addedHandles.Add(kv.Handle))
                {
                    handlesToCrawl.Add((kv.Handle, kv.Title ?? "Grocery"));
                }
            }

            _logger.LogInformation("SPAR discovered {Total} collections; crawling {Selected} collections.",
                discoveredMap.Count, handlesToCrawl.Count);

            // Step 2: Crawl each collection with pagination & rate limiting
            foreach (var (handle, categoryHint) in handlesToCrawl)
            {
                if (cancellationToken.IsCancellationRequested)
                    break;

                for (int page = 1; page <= 2; page++)
                {
                    if (cancellationToken.IsCancellationRequested)
                        break;

                    var url = $"https://spar2u.lk/collections/{Uri.EscapeDataString(handle)}/products.json?limit=250&page={page}";
                    var json = await FetchWithRetryAsync(url, cancellationToken);
                    if (string.IsNullOrWhiteSpace(json))
                        break;

                    var parsed = ParseCollectionProducts(json, categoryHint, DateTime.UtcNow);
                    totalChecked += parsed.RawCount;

                    int added = 0;
                    foreach (var item in parsed.ValidatedItems)
                    {
                        if (seenIds.Add(item.SourceProductId))
                        {
                            collected.Add(item);
                            added++;
                        }
                    }

                    _logger.LogInformation("SPAR collection '{Handle}' page {Page}: raw={Raw}, newUnique={Added}.",
                        handle, page, parsed.RawCount, added);

                    if (parsed.RawCount < 250 || added == 0)
                        break;

                    await Task.Delay(900, cancellationToken);
                }

                await Task.Delay(800, cancellationToken);
            }

            _logger.LogInformation("SPAR collection finished. Validated {Count} unique products out of {Checked} checked.",
                collected.Count, totalChecked);

            return new CollectorResult
            {
                SupermarketSlug = SupermarketSlug,
                Success = true,
                Status = "success",
                Products = collected,
                ProductsChecked = totalChecked,
                ProductsUpdated = collected.Count
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to collect products from SPAR: {Message}", ex.Message);
            return new CollectorResult
            {
                SupermarketSlug = SupermarketSlug,
                Success = false,
                Status = "failed",
                ErrorMessage = ex.Message,
                Products = collected,
                ProductsChecked = totalChecked,
                ProductsUpdated = collected.Count
            };
        }
    }

    public (int RawCount, List<RawProductItem> ValidatedItems) ParseCollectionProducts(
        string json,
        string categoryHint,
        DateTime observedAt)
    {
        var validated = new List<RawProductItem>();
        if (string.IsNullOrWhiteSpace(json))
            return (0, validated);

        ShopifyProductsEnvelope? envelope;
        try
        {
            envelope = JsonSerializer.Deserialize<ShopifyProductsEnvelope>(json, JsonOptions);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to deserialize SPAR Shopify products JSON.");
            return (0, validated);
        }

        var list = envelope?.Products;
        if (list == null || list.Count == 0)
            return (0, validated);

        foreach (var dto in list)
        {
            var sourceId = dto.Id > 0 ? dto.Id.ToString() : dto.Handle;
            if (string.IsNullOrWhiteSpace(sourceId) || string.IsNullOrWhiteSpace(dto.Handle))
                continue;

            var cleanName = DataValidator.NormalizeName(dto.Title ?? string.Empty);
            if (string.IsNullOrWhiteSpace(cleanName))
                continue;

            var variants = dto.Variants ?? new List<ShopifyVariantDto>();
            var activeVariant = variants.FirstOrDefault(v => v.Available && ParseDecimal(v.Price) > 0)
                             ?? variants.FirstOrDefault(v => ParseDecimal(v.Price) > 0);
            if (activeVariant == null)
                continue;

            var currentPrice = ParseDecimal(activeVariant.Price);
            if (currentPrice <= 0)
                continue;

            var compareAt = ParseDecimal(activeVariant.CompareAtPrice);
            decimal? originalPrice = (compareAt > currentPrice) ? compareAt : null;

            var availability = variants.Any(v => v.Available) ? "in_stock" : "out_of_stock";
            var imageUrl = dto.Images?.FirstOrDefault(i => !string.IsNullOrWhiteSpace(i.Src))?.Src?.Trim();
            var productUrl = $"https://spar2u.lk/products/{Uri.EscapeDataString(dto.Handle.Trim())}";

            var (quantity, unit) = DataValidator.ParseQuantityAndUnit(cleanName, 0, "pcs");
            if (quantity == 0 && activeVariant.Grams > 0)
            {
                quantity = activeVariant.Grams;
                unit = "g";
            }

            var brand = ProductMatcher.ExtractBrandFromName(cleanName);
            if (brand == "Unknown" && !string.IsNullOrWhiteSpace(dto.Vendor) &&
                !dto.Vendor.Contains("SPAR", StringComparison.OrdinalIgnoreCase))
            {
                brand = dto.Vendor.Trim();
            }

            var rawCategory = !string.IsNullOrWhiteSpace(categoryHint) ? categoryHint : dto.ProductType;
            var normalizedCategory = CategoryNormalizer.NormalizeCategory(rawCategory, cleanName);

            var rawItem = new RawProductItem
            {
                SourceSupermarketSlug = SupermarketSlug,
                SourceProductId = sourceId,
                SourceProductName = cleanName,
                Price = currentPrice,
                OriginalPrice = originalPrice,
                Currency = "LKR",
                ProductUrl = productUrl,
                ImageUrl = imageUrl,
                Brand = brand,
                Barcode = null,
                Quantity = quantity,
                Unit = unit,
                Category = normalizedCategory,
                AvailabilityStatus = availability,
                ObservedAt = observedAt
            };

            if (DataValidator.ValidateRawProduct(rawItem, out var reason))
            {
                validated.Add(rawItem);
            }
            else
            {
                _logger.LogWarning("Validation rejected SPAR item '{Name}': {Reason}", cleanName, reason);
            }
        }

        return (list.Count, validated);
    }

    private async Task<Dictionary<string, ShopifyCollectionDto>> FetchDiscoveredCollectionsAsync(CancellationToken cancellationToken)
    {
        var map = new Dictionary<string, ShopifyCollectionDto>(StringComparer.OrdinalIgnoreCase);
        var json = await FetchWithRetryAsync("https://spar2u.lk/collections.json?limit=250", cancellationToken);
        if (string.IsNullOrWhiteSpace(json))
            return map;

        try
        {
            var envelope = JsonSerializer.Deserialize<ShopifyCollectionsEnvelope>(json, JsonOptions);
            foreach (var c in envelope?.Collections ?? new List<ShopifyCollectionDto>())
            {
                if (!string.IsNullOrWhiteSpace(c.Handle))
                    map[c.Handle.Trim()] = c;
            }
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to deserialize SPAR collections.json.");
        }

        return map;
    }

    private async Task<string?> FetchWithRetryAsync(string url, CancellationToken cancellationToken)
    {
        for (int attempt = 0; attempt <= 2; attempt++)
        {
            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Get, url);
                req.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) PriceWiseLK/1.0 (+https://github.com/shehanweersing/Keels)");
                req.Headers.Add("Accept", "application/json");

                using var resp = await _httpClient.SendAsync(req, cancellationToken);
                if (resp.IsSuccessStatusCode)
                    return await resp.Content.ReadAsStringAsync(cancellationToken);

                if (((int)resp.StatusCode == 429 || (int)resp.StatusCode >= 500) && attempt < 2)
                {
                    await Task.Delay(1000 * (attempt + 1), cancellationToken);
                    continue;
                }

                _logger.LogWarning("SPAR request {Url} returned HTTP {Status}.", url, resp.StatusCode);
                return null;
            }
            catch (Exception ex) when (attempt < 2 && !cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning("Transient error fetching SPAR {Url}: {Message}", url, ex.Message);
                await Task.Delay(1000 * (attempt + 1), cancellationToken);
            }
        }
        return null;
    }

    private static decimal ParseDecimal(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return 0m;
        return decimal.TryParse(raw.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out var val) ? val : 0m;
    }

    private class ShopifyCollectionsEnvelope
    {
        [JsonPropertyName("collections")]
        public List<ShopifyCollectionDto>? Collections { get; set; }
    }

    private class ShopifyCollectionDto
    {
        [JsonPropertyName("handle")]
        public string? Handle { get; set; }

        [JsonPropertyName("title")]
        public string? Title { get; set; }

        [JsonPropertyName("products_count")]
        public int ProductsCount { get; set; }
    }

    private class ShopifyProductsEnvelope
    {
        [JsonPropertyName("products")]
        public List<ShopifyProductDto>? Products { get; set; }
    }

    private class ShopifyProductDto
    {
        [JsonPropertyName("id")]
        public long Id { get; set; }

        [JsonPropertyName("title")]
        public string? Title { get; set; }

        [JsonPropertyName("handle")]
        public string? Handle { get; set; }

        [JsonPropertyName("vendor")]
        public string? Vendor { get; set; }

        [JsonPropertyName("product_type")]
        public string? ProductType { get; set; }

        [JsonPropertyName("variants")]
        public List<ShopifyVariantDto>? Variants { get; set; }

        [JsonPropertyName("images")]
        public List<ShopifyImageDto>? Images { get; set; }
    }

    private class ShopifyVariantDto
    {
        [JsonPropertyName("price")]
        public string? Price { get; set; }

        [JsonPropertyName("compare_at_price")]
        public string? CompareAtPrice { get; set; }

        [JsonPropertyName("available")]
        public bool Available { get; set; }

        [JsonPropertyName("grams")]
        public decimal Grams { get; set; }
    }

    private class ShopifyImageDto
    {
        [JsonPropertyName("src")]
        public string? Src { get; set; }
    }
}

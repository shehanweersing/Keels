using System;
using System.Collections.Generic;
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

public class GlomarkCollector : ISupermarketCollector
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<GlomarkCollector> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static readonly (int DeptId, string DeptHint)[] DepartmentRoutes =
    {
        (16, "Fresh"),
        (22, "Bakery"),
        (13, "Beverages"),
        (18, "Dairy & Eggs"),
        (19, "Frozen Food"),
        (15, "Grocery"),
        (14, "Household"),
        (20, "Personal Care"),
        (17, "Household")
    };

    public string SupermarketSlug => "glomark";
    public string SupermarketName => "Glomark";
    public string WebsiteUrl => "https://glomark.lk/";
    public string IntegrationStatus => "active";
    public string? StatusReason => "Live public department JSON catalog (/ajax_products_by_department) permitted under robots.txt.";

    public GlomarkCollector(HttpClient httpClient, ILogger<GlomarkCollector> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<CollectorResult> CollectProductsAsync(IEnumerable<string> searchTerms, CancellationToken cancellationToken = default)
    {
        var collected = new List<RawProductItem>();
        var seenIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        int totalChecked = 0;

        _logger.LogInformation("Starting Glomark department JSON collection across {Count} departments...", DepartmentRoutes.Length);

        try
        {
            foreach (var (deptId, deptHint) in DepartmentRoutes)
            {
                if (cancellationToken.IsCancellationRequested)
                    break;

                var url = $"https://glomark.lk/ajax_products_by_department?depId={deptId}";
                _logger.LogInformation("Fetching Glomark department {DeptId} ({Hint})...", deptId, deptHint);

                string? json = await FetchWithRetryAsync(url, cancellationToken);
                if (string.IsNullOrWhiteSpace(json))
                    continue;

                var parsed = ParseDepartmentResponse(json, deptHint, DateTime.UtcNow);
                totalChecked += parsed.RawCount;

                int added = 0;
                foreach (var item in parsed.ValidatedItems)
                {
                    if (added >= 100)
                        break;
                    if (seenIds.Add(item.SourceProductId))
                    {
                        collected.Add(item);
                        added++;
                    }
                }

                _logger.LogInformation("Glomark dept {DeptId} ({Hint}): raw={Raw}, newUnique={Added}.",
                    deptId, deptHint, parsed.RawCount, added);

                await Task.Delay(1200, cancellationToken);
            }

            _logger.LogInformation("Glomark collection finished. Validated {Count} unique products out of {Checked} checked.",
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
            _logger.LogError(ex, "Failed to collect products from Glomark: {Message}", ex.Message);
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

    public (int RawCount, List<RawProductItem> ValidatedItems) ParseDepartmentResponse(
        string json,
        string deptHint,
        DateTime observedAt)
    {
        var validated = new List<RawProductItem>();
        if (string.IsNullOrWhiteSpace(json))
            return (0, validated);

        GlomarkDeptEnvelope? envelope;
        try
        {
            envelope = JsonSerializer.Deserialize<GlomarkDeptEnvelope>(json, JsonOptions);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to deserialize Glomark department JSON.");
            return (0, validated);
        }

        var list = envelope?.Data?.ProductsList;
        if (list == null || list.Count == 0)
            return (0, validated);

        foreach (var dto in list)
        {
            var sourceId = dto.Id > 0 ? dto.Id.ToString() : dto.ErpCode?.Trim();
            if (string.IsNullOrWhiteSpace(sourceId))
                continue;

            var cleanName = DataValidator.NormalizeName(dto.Name ?? string.Empty);
            if (string.IsNullOrWhiteSpace(cleanName))
                continue;

            var basePrice = dto.BasePrice ?? dto.PriceDetails?.Price ?? 0m;
            var promoPrice = dto.PromoPrice ?? dto.PriceDetails?.PromoPrice ?? basePrice;
            var currentPrice = promoPrice > 0 ? promoPrice : basePrice;
            if (currentPrice <= 0)
                continue;

            decimal? originalPrice = (basePrice > currentPrice) ? basePrice : null;

            var slugName = Uri.EscapeDataString(
                cleanName.ToLowerInvariant()
                    .Replace(" & ", "-")
                    .Replace(" ", "-")
                    .Replace("/", "-"));
            var productUrl = $"https://glomark.lk/{slugName}/p/{sourceId}";

            string? imageUrl = null;
            if (!string.IsNullOrWhiteSpace(dto.Image) && !dto.Image.Equals("not_available.jpg", StringComparison.OrdinalIgnoreCase))
            {
                imageUrl = $"https://objectstorage.ap-mumbai-1.oraclecloud.com/n/softlogicbicloud/b/cdn/o/products/{Uri.EscapeDataString(dto.Image.Trim())}";
            }

            var availability = (dto.IsOutOfStock == true || (dto.Stock.HasValue && dto.Stock.Value <= 0 && dto.OutOfStockSelling != true))
                ? "out_of_stock"
                : "in_stock";

            var (quantity, unit) = DataValidator.ParseQuantityAndUnit(cleanName, 0, "pcs");

            // For Fresh department (16), let CategoryNormalizer infer Fruits/Vegetables/Meat/Seafood from productName
            var categoryInput = string.Equals(deptHint, "Fresh", StringComparison.OrdinalIgnoreCase)
                ? "General Grocery"
                : deptHint;
            var normalizedCategory = CategoryNormalizer.NormalizeCategory(categoryInput, cleanName);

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
                Brand = ProductMatcher.ExtractBrandFromName(cleanName),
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
                _logger.LogWarning("Validation rejected Glomark item '{Name}': {Reason}", cleanName, reason);
            }
        }

        return (list.Count, validated);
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
                req.Headers.Add("Referer", "https://glomark.lk/");

                using var resp = await _httpClient.SendAsync(req, cancellationToken);
                if (resp.IsSuccessStatusCode)
                    return await resp.Content.ReadAsStringAsync(cancellationToken);

                if (((int)resp.StatusCode == 429 || (int)resp.StatusCode >= 500) && attempt < 2)
                {
                    await Task.Delay(1000 * (attempt + 1), cancellationToken);
                    continue;
                }

                _logger.LogWarning("Glomark request {Url} returned HTTP {Status}.", url, resp.StatusCode);
                return null;
            }
            catch (Exception ex) when (attempt < 2 && !cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning("Transient error fetching Glomark {Url}: {Message}", url, ex.Message);
                await Task.Delay(1000 * (attempt + 1), cancellationToken);
            }
        }
        return null;
    }

    private class GlomarkDeptEnvelope
    {
        [JsonPropertyName("status")]
        public bool Status { get; set; }

        [JsonPropertyName("data")]
        public GlomarkDeptData? Data { get; set; }
    }

    private class GlomarkDeptData
    {
        [JsonPropertyName("products_list")]
        public List<GlomarkProductDto>? ProductsList { get; set; }
    }

    private class GlomarkProductDto
    {
        [JsonPropertyName("id")]
        public long Id { get; set; }

        [JsonPropertyName("erpCode")]
        public string? ErpCode { get; set; }

        [JsonPropertyName("name")]
        public string? Name { get; set; }

        [JsonPropertyName("image")]
        public string? Image { get; set; }

        [JsonPropertyName("basePrice")]
        public decimal? BasePrice { get; set; }

        [JsonPropertyName("promoPrice")]
        public decimal? PromoPrice { get; set; }

        [JsonPropertyName("priceDetails")]
        public GlomarkPriceDetails? PriceDetails { get; set; }

        [JsonPropertyName("stock")]
        public decimal? Stock { get; set; }

        [JsonPropertyName("isOutOfStock")]
        public bool? IsOutOfStock { get; set; }

        [JsonPropertyName("outOfStockSelling")]
        public bool? OutOfStockSelling { get; set; }
    }

    private class GlomarkPriceDetails
    {
        [JsonPropertyName("price")]
        public decimal? Price { get; set; }

        [JsonPropertyName("promoPrice")]
        public decimal? PromoPrice { get; set; }
    }
}

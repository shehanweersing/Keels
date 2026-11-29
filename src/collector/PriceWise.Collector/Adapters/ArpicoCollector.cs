using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using HtmlAgilityPack;
using Microsoft.Extensions.Logging;
using PriceWise.Collector.Models;
using PriceWise.Collector.Validation;

namespace PriceWise.Collector.Adapters;

public class ArpicoCollector : ISupermarketCollector
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<ArpicoCollector> _logger;

    public string SupermarketSlug => "arpico";
    public string SupermarketName => "Arpico Supercentre";
    public string WebsiteUrl => "https://myarpico.com/shop/";
    public string IntegrationStatus => "active";
    public string? StatusReason => "Live public OpenCart search catalog permitted under robots.txt content signals.";

    public ArpicoCollector(HttpClient httpClient, ILogger<ArpicoCollector> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    private static readonly (string Path, string CategoryHint)[] CategoryRoutes =
    {
        ("75", "Fruits"),
        ("77", "Vegetables"),
        ("78", "Meat"),
        ("76", "Seafood"),
        ("73", "Dairy & Eggs"),
        ("71_178", "Dairy & Eggs"),
        ("71_175", "Bakery"),
        ("71_130", "Beverages"),
        ("71_133", "Beverages"),
        ("71_101", "Beverages"),
        ("72_143", "Household"),
        ("72_148", "Household"),
        ("72_107", "Household"),
        ("72_111", "Personal Care"),
        ("72_113", "Personal Care"),
        ("72_114", "Personal Care"),
        ("71_180", "Grocery"),
        ("71_132", "Grocery"),
        ("71_179", "Grocery"),
        ("71_137", "Snacks & Confectionery"),
        ("71_103", "Snacks & Confectionery"),
        ("71_102", "Snacks & Confectionery"),
        ("78_163", "Frozen Food")
    };

    public async Task<CollectorResult> CollectProductsAsync(IEnumerable<string> searchTerms, CancellationToken cancellationToken = default)
    {
        var collected = new List<RawProductItem>();
        var seenProductIds = new HashSet<string>();
        int totalChecked = 0;

        _logger.LogInformation("Starting Arpico Supercentre category and search price collection...");

        try
        {
            // Step 1: Collect across Arpico's public OpenCart category routes (paginated, permitted by robots.txt)
            foreach (var (catPath, categoryHint) in CategoryRoutes)
            {
                if (cancellationToken.IsCancellationRequested)
                    break;

                for (int page = 1; page <= 2; page++)
                {
                    if (cancellationToken.IsCancellationRequested)
                        break;

                    var catUrl = $"https://myarpico.com/index.php?route=product/category&language=en-gb&path={catPath}&page={page}";
                    _logger.LogInformation("Fetching Arpico category '{Category}' (path={Path}, page={Page})...", categoryHint, catPath, page);

                    var html = await FetchHtmlWithRetryAsync(catUrl, cancellationToken);
                    if (string.IsNullOrWhiteSpace(html))
                        break;

                    var (added, checkedCount, hasNext) = ParseAndCollectHtml(html, categoryHint, seenProductIds, collected);
                    totalChecked += checkedCount;

                    if (checkedCount == 0 || added == 0 || !hasNext)
                        break;

                    await Task.Delay(1200, cancellationToken);
                }

                await Task.Delay(1200, cancellationToken);
            }

            // Step 2: Search terms (including frozen food keywords since Arpico has no top-level Frozen category)
            var allTerms = new HashSet<string>(searchTerms ?? Array.Empty<string>(), StringComparer.OrdinalIgnoreCase)
            {
                "ice cream",
                "frozen"
            };

            foreach (var term in allTerms)
            {
                if (string.IsNullOrWhiteSpace(term) || cancellationToken.IsCancellationRequested)
                    continue;

                var searchUrl = $"https://myarpico.com/index.php?route=product/search&language=en-gb&search={Uri.EscapeDataString(term.Trim())}";
                _logger.LogInformation("Fetching Arpico search: {Url}", searchUrl);

                var html = await FetchHtmlWithRetryAsync(searchUrl, cancellationToken);
                if (!string.IsNullOrWhiteSpace(html))
                {
                    var (_, checkedCount, _) = ParseAndCollectHtml(html, null, seenProductIds, collected);
                    totalChecked += checkedCount;
                }

                // Friendly delay
                await Task.Delay(1500, cancellationToken);
            }

            _logger.LogInformation("Arpico collection finished. Validated {Count} unique products out of {Checked} checked.", collected.Count, totalChecked);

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
            _logger.LogError(ex, "Failed to collect products from Arpico: {Message}", ex.Message);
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

    private async Task<string?> FetchHtmlWithRetryAsync(string url, CancellationToken cancellationToken)
    {
        for (int attempt = 0; attempt <= 2; attempt++)
        {
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) PriceWiseLK/1.0 (+https://github.com/pricewise-lk)");

                using var response = await _httpClient.SendAsync(request, cancellationToken);
                if (response.IsSuccessStatusCode)
                {
                    return await response.Content.ReadAsStringAsync(cancellationToken);
                }

                if (((int)response.StatusCode == 429 || (int)response.StatusCode >= 500) && attempt < 2)
                {
                    await Task.Delay(1000 * (attempt + 1), cancellationToken);
                    continue;
                }

                _logger.LogWarning("Arpico request {Url} returned HTTP {StatusCode}.", url, response.StatusCode);
                return null;
            }
            catch (Exception ex) when (attempt < 2 && !cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning("Transient error fetching Arpico {Url}: {Message}", url, ex.Message);
                await Task.Delay(1000 * (attempt + 1), cancellationToken);
            }
        }
        return null;
    }

    private (int Added, int CheckedCount, bool HasNextPage) ParseAndCollectHtml(
        string html,
        string? categoryHint,
        HashSet<string> seenProductIds,
        List<RawProductItem> collected)
    {
        var doc = new HtmlDocument();
        doc.LoadHtml(html);

        var productNodes = doc.DocumentNode.SelectNodes("//div[contains(@class, 'product-thumb')]");
        if (productNodes == null || productNodes.Count == 0)
            return (0, 0, false);

        int checkedCount = 0;
        int added = 0;

        foreach (var node in productNodes)
        {
            checkedCount++;

            var titleNode = node.SelectSingleNode(".//h4[contains(@class, 'product-title')]//a")
                         ?? node.SelectSingleNode(".//h4//a");
            if (titleNode == null)
                continue;

            var rawTitle = HtmlEntity.DeEntitize(titleNode.InnerText).Trim();
            var cleanTitle = DataValidator.NormalizeName(rawTitle);
            if (string.IsNullOrWhiteSpace(cleanTitle))
                continue;

            var productUrl = titleNode.GetAttributeValue("href", string.Empty);
            if (string.IsNullOrWhiteSpace(productUrl))
                continue;

            var matchId = Regex.Match(productUrl, @"product_id=(\d+)", RegexOptions.IgnoreCase);
            var sourceProductId = matchId.Success ? matchId.Groups[1].Value : cleanTitle.ToLowerInvariant().Replace(" ", "-");

            if (seenProductIds.Contains(sourceProductId))
                continue;

            var imgNode = node.SelectSingleNode(".//div[contains(@class, 'image')]//img");
            var imageUrl = imgNode?.GetAttributeValue("src", string.Empty);

            decimal currentPrice = 0;
            decimal? originalPrice = null;

            var priceNewNode = node.SelectSingleNode(".//span[contains(@class, 'price-new')]");
            var priceOldNode = node.SelectSingleNode(".//span[contains(@class, 'price-old')]");

            if (priceNewNode != null)
            {
                currentPrice = ParsePrice(priceNewNode.InnerText);
                if (priceOldNode != null)
                {
                    var old = ParsePrice(priceOldNode.InnerText);
                    if (old > currentPrice)
                        originalPrice = old;
                }
            }
            else
            {
                var priceBlock = node.SelectSingleNode(".//p[contains(@class, 'price')]");
                if (priceBlock != null)
                {
                    currentPrice = ParsePrice(priceBlock.InnerText);
                }
            }

            if (currentPrice <= 0)
                continue;

            var (quantity, unit) = DataValidator.ParseQuantityAndUnit(cleanTitle, 0, "pcs");
            var normalizedCategory = CategoryNormalizer.NormalizeCategory(categoryHint, cleanTitle);

            var rawItem = new RawProductItem
            {
                SourceSupermarketSlug = SupermarketSlug,
                SourceProductId = sourceProductId,
                SourceProductName = cleanTitle,
                Price = currentPrice,
                OriginalPrice = originalPrice,
                Currency = "LKR",
                ProductUrl = productUrl,
                ImageUrl = imageUrl,
                Brand = Matching.ProductMatcher.ExtractBrandFromName(cleanTitle),
                Barcode = null,
                Quantity = quantity,
                Unit = unit,
                Category = normalizedCategory,
                AvailabilityStatus = "unknown",
                ObservedAt = DateTime.UtcNow
            };

            if (DataValidator.ValidateRawProduct(rawItem, out var reason))
            {
                collected.Add(rawItem);
                seenProductIds.Add(sourceProductId);
                added++;
            }
            else
            {
                _logger.LogWarning("Validation rejected Arpico item: {Reason}", reason);
            }
        }

        var nextNode = doc.DocumentNode.SelectSingleNode("//ul[contains(@class, 'pagination')]//a[contains(text(), '>')]");
        return (added, checkedCount, nextNode != null);
    }

    private static decimal ParsePrice(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return 0;

        // Examples: "₨ 140.00", "₨ 1,250.00", "140.00"
        var clean = Regex.Replace(text, @"[^\d\.]", "");
        if (decimal.TryParse(clean, NumberStyles.Any, CultureInfo.InvariantCulture, out var price))
            return price;

        return 0;
    }

    private static string ExtractBrandFromName(string name)
    {
        var knownBrands = new[] { "Milkmaid", "Ambev", "Ambewela", "Maliban", "Munchee", "Dilmah", "Watawala", "Highland", "Kotmale", "Anchor", "Elephant House", "Kist", "Maggi", "Prima", "Sunlight", "Dettol", "Lifebuoy", "Signal", "Astra", "Flora", "MD", "Harischandra", "Iodex", "Samahan" };
        foreach (var brand in knownBrands)
        {
            if (name.StartsWith(brand, StringComparison.OrdinalIgnoreCase) || name.Contains($" {brand} ", StringComparison.OrdinalIgnoreCase))
                return brand;
        }
        return "Generic";
    }
}

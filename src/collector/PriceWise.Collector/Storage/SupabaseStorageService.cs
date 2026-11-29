using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using PriceWise.Collector.Matching;
using PriceWise.Collector.Models;

namespace PriceWise.Collector.Storage;

public class SupabaseStorageService : IStorageService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        PropertyNameCaseInsensitive = true
    };

    private readonly HttpClient _httpClient;
    private readonly string _supabaseUrl;
    private readonly string _serviceRoleKey;
    private readonly ProductMatcher _matcher;
    private readonly ILogger<SupabaseStorageService> _logger;

    public SupabaseStorageService(
        HttpClient httpClient,
        string supabaseUrl,
        string serviceRoleKey,
        ProductMatcher matcher,
        ILogger<SupabaseStorageService> logger)
    {
        _httpClient = httpClient;
        _supabaseUrl = (supabaseUrl ?? string.Empty).Trim().Trim('"', '\'').TrimEnd('/');
        _serviceRoleKey = (serviceRoleKey ?? string.Empty).Trim().Trim('"', '\'');
        _matcher = matcher;
        _logger = logger;
    }

    internal SupabaseStorageService(string supabaseUrl, string serviceRoleKey)
        : this(new HttpClient(), supabaseUrl, serviceRoleKey, new ProductMatcher(), null!)
    {
    }

    internal HttpRequestMessage CreatePostgRestRequest(HttpMethod method, string tablePath)
    {
        var request = new HttpRequestMessage(method, $"{_supabaseUrl}/rest/v1/{tablePath}");
        
        // Supabase requires the 'apikey' header for all API requests
        request.Headers.Add("apikey", _serviceRoleKey);

        // Crucial: Supabase's new 'sb_secret_...' keys are opaque secret keys, NOT JWTs.
        // Sending 'Authorization: Bearer sb_secret_...' causes PostgREST to attempt JWT validation and return HTTP 401 Unauthorized!
        // Only attach 'Authorization: Bearer' for legacy JWT keys (which start with 'ey').
        if (_serviceRoleKey.StartsWith("ey", StringComparison.OrdinalIgnoreCase))
        {
            request.Headers.Add("Authorization", $"Bearer {_serviceRoleKey}");
        }

        // Set backend User-Agent so Supabase gateway does not mistake collector for a browser
        request.Headers.Add("User-Agent", "PriceWiseLK-Collector/1.0");

        return request;
    }

    private async Task<HttpResponseMessage> SendWithTransientRetryAsync(
        Func<HttpRequestMessage> requestFactory,
        CancellationToken cancellationToken)
    {
        for (int attempt = 0; attempt <= 2; attempt++)
        {
            using var req = requestFactory();
            try
            {
                var resp = await _httpClient.SendAsync(req, cancellationToken);
                if (((int)resp.StatusCode == 429 || (int)resp.StatusCode >= 500) && attempt < 2)
                {
                    resp.Dispose();
                    await Task.Delay(1200 * (attempt + 1), cancellationToken);
                    continue;
                }
                return resp;
            }
            catch (Exception ex) when ((ex is HttpRequestException || ex is TaskCanceledException) && !cancellationToken.IsCancellationRequested && attempt < 2)
            {
                _logger?.LogWarning("Transient Supabase HTTP error (attempt {Attempt}/3): {Message}", attempt + 1, ex.Message);
                await Task.Delay(1200 * (attempt + 1), cancellationToken);
            }
        }

        using var finalReq = requestFactory();
        return await _httpClient.SendAsync(finalReq, cancellationToken);
    }

    public async Task<List<Product>> GetCanonicalProductsAsync(CancellationToken cancellationToken = default)
    {
        try
        {
            const int pageSize = 1000;
            var allProducts = new List<Product>();
            int offset = 0;

            while (true)
            {
                using var request = CreatePostgRestRequest(HttpMethod.Get, $"products?select=*&order=created_at.asc&limit={pageSize}&offset={offset}");

                using var response = await _httpClient.SendAsync(request, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    var err = await response.Content.ReadAsStringAsync(cancellationToken);
                    _logger.LogError("Failed to fetch products from Supabase: HTTP {Status} - {Error}", response.StatusCode, err);
                    throw new InvalidOperationException($"Failed to fetch products from Supabase: HTTP {response.StatusCode} - {err}");
                }

                var json = await response.Content.ReadAsStringAsync(cancellationToken);
                var batch = JsonSerializer.Deserialize<List<Product>>(json, JsonOptions) ?? new List<Product>();
                allProducts.AddRange(batch);

                if (batch.Count < pageSize)
                    break;

                offset += pageSize;
            }

            return allProducts;
        }
        catch (Exception ex) when (ex is not InvalidOperationException)
        {
            _logger.LogError(ex, "Error getting products from Supabase: {Message}", ex.Message);
            throw new InvalidOperationException($"Error retrieving canonical products from Supabase: {ex.Message}", ex);
        }
    }

    public async Task<List<Supermarket>> GetSupermarketsAsync(CancellationToken cancellationToken = default)
    {
        try
        {
            using var request = CreatePostgRestRequest(HttpMethod.Get, "supermarkets?select=*");
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogError("Failed to fetch supermarkets from Supabase: HTTP {Status} - {Error}", response.StatusCode, err);
                throw new InvalidOperationException($"Failed to fetch supermarkets from Supabase: HTTP {response.StatusCode} - {err}");
            }

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            var list = JsonSerializer.Deserialize<List<Supermarket>>(json, JsonOptions) ?? new List<Supermarket>();
            var defaults = GetDefaultSupermarkets();
            var missing = defaults
                .Where(d => !list.Any(existing => string.Equals(existing.Slug, d.Slug, StringComparison.OrdinalIgnoreCase)))
                .ToList();
            if (missing.Count > 0)
            {
                var seeded = await SeedSupermarketsAsync(missing, cancellationToken);
                list.AddRange(seeded);
            }
            return list;
        }
        catch (Exception ex) when (ex is not InvalidOperationException)
        {
            _logger.LogError(ex, "Error getting supermarkets from Supabase: {Message}", ex.Message);
            throw new InvalidOperationException($"Error retrieving supermarkets from Supabase: {ex.Message}", ex);
        }
    }

    private static List<Supermarket> GetDefaultSupermarkets() => new()
    {
        new Supermarket
        {
            Id = Guid.Parse("a1000000-0000-0000-0000-000000000001"),
            Name = "Cargills Food City",
            Slug = "cargills",
            WebsiteUrl = "https://cargillsonline.com/Web/",
            IntegrationStatus = "active",
            StatusReason = "Verified live public JSON search API with full product metadata and exact LKR pricing."
        },
        new Supermarket
        {
            Id = Guid.Parse("a2000000-0000-0000-0000-000000000002"),
            Name = "Arpico Supercentre",
            Slug = "arpico",
            WebsiteUrl = "https://myarpico.com/shop/",
            IntegrationStatus = "active",
            StatusReason = "Verified live public OpenCart search catalog permitted under robots.txt content signals."
        },
        new Supermarket
        {
            Id = Guid.Parse("a3000000-0000-0000-0000-000000000003"),
            Name = "Keells Super",
            Slug = "keells",
            WebsiteUrl = "https://www.keellssuper.com/",
            IntegrationStatus = "pending",
            StatusReason = "Pending initial verified Guest Browsing collection."
        },
        new Supermarket
        {
            Id = Guid.Parse("a4000000-0000-0000-0000-000000000004"),
            Name = "Glomark",
            Slug = "glomark",
            WebsiteUrl = "https://glomark.lk/",
            IntegrationStatus = "pending",
            StatusReason = "Pending initial verified department JSON collection."
        },
        new Supermarket
        {
            Id = Guid.Parse("a5000000-0000-0000-0000-000000000005"),
            Name = "SPAR Supermarket",
            Slug = "spar",
            WebsiteUrl = "https://spar2u.lk/",
            IntegrationStatus = "pending",
            StatusReason = "Pending initial verified Shopify JSON catalog collection."
        }
    };

    private async Task<List<Supermarket>> SeedSupermarketsAsync(List<Supermarket> toSeed, CancellationToken cancellationToken)
    {
        try
        {
            using var req = CreatePostgRestRequest(HttpMethod.Post, "supermarkets?on_conflict=slug");
            req.Headers.Add("Prefer", "resolution=merge-duplicates,return=representation");
            var payload = toSeed.Select(s => new
            {
                id = s.Id,
                name = s.Name,
                slug = s.Slug,
                website_url = s.WebsiteUrl,
                integration_status = s.IntegrationStatus,
                status_reason = s.StatusReason
            });
            req.Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json");
            var resp = await _httpClient.SendAsync(req, cancellationToken);
            if (resp.IsSuccessStatusCode)
            {
                _logger.LogInformation("Successfully initialized {Count} missing supermarket(s) in Supabase database.", toSeed.Count);
                return toSeed;
            }
            else
            {
                var err = await resp.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogError("Supabase returned error when auto-seeding supermarkets: HTTP {Status} - {Error}", resp.StatusCode, err);
                throw new InvalidOperationException($"Failed to auto-seed supermarkets into Supabase: HTTP {resp.StatusCode} - {err}");
            }
        }
        catch (Exception ex) when (ex is not InvalidOperationException)
        {
            _logger.LogError(ex, "Could not auto-seed supermarkets into Supabase: {Message}", ex.Message);
            throw;
        }
    }

    public async Task UpdateSupermarketStatusAsync(
        Guid supermarketId,
        string integrationStatus,
        string statusReason,
        CancellationToken cancellationToken = default)
    {
        using var req = CreatePostgRestRequest(HttpMethod.Patch, $"supermarkets?id=eq.{supermarketId}");
        req.Headers.Add("Prefer", "return=representation");

        var payload = new
        {
            integration_status = integrationStatus,
            status_reason = statusReason
        };
        req.Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json");

        using var response = await _httpClient.SendAsync(req, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var err = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Failed to update supermarket {SupermarketId} status to '{Status}': HTTP {HttpStatus} - {Error}",
                supermarketId, integrationStatus, response.StatusCode, err);
            throw new InvalidOperationException($"Failed to update supermarket status: HTTP {response.StatusCode} - {err}");
        }

        _logger.LogInformation("Updated supermarket {SupermarketId} integration_status to '{Status}'.", supermarketId, integrationStatus);
    }

    public async Task SaveCollectorRunAsync(CollectorRun run, CancellationToken cancellationToken = default)
    {
        using var request = CreatePostgRestRequest(HttpMethod.Post, "collector_runs");
        var payload = new
        {
            id = run.Id,
            supermarket_id = run.SupermarketId,
            started_at = run.StartedAt,
            finished_at = run.FinishedAt,
            status = run.Status,
            products_checked = run.ProductsChecked,
            products_updated = run.ProductsUpdated,
            error_message = run.ErrorMessage
        };

        request.Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json");
        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var err = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogError("Failed to save collector run to Supabase: HTTP {Status} - {Error}", response.StatusCode, err);
            throw new InvalidOperationException($"Failed to save collector run to Supabase: HTTP {response.StatusCode} - {err}");
        }
    }

    public async Task SaveCollectedProductsAsync(
        Supermarket supermarket,
        IReadOnlyList<RawProductItem> items,
        CancellationToken cancellationToken = default)
    {
        var existingCatalog = await GetCanonicalProductsAsync(cancellationToken);

        // Fetch store location for this supermarket (if configured)
        Guid? storeLocationId = null;
        try
        {
            using var locReq = CreatePostgRestRequest(HttpMethod.Get, $"store_locations?supermarket_id=eq.{supermarket.Id}&select=id&limit=1");
            using var locResp = await _httpClient.SendAsync(locReq, cancellationToken);
            if (locResp.IsSuccessStatusCode)
            {
                var locJson = await locResp.Content.ReadAsStringAsync(cancellationToken);
                var locList = JsonSerializer.Deserialize<List<StoreLocationDto>>(locJson, JsonOptions);
                storeLocationId = locList?.FirstOrDefault()?.Id;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not fetch store location for supermarket {Name}: {Message}", supermarket.Name, ex.Message);
        }

        // Fetch existing store_products for this supermarket (paginated) to:
        // 1. Reuse existing canonical product_id for already-known source_product_id (prevents duplicate/orphan products!)
        // 2. Prevent same-supermarket multiple offers on one canonical product
        var existingBySourceId = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
        var existingProductIds = new HashSet<Guid>();
        var catalogById = existingCatalog.ToDictionary(p => p.Id);

        try
        {
            const int pageSize = 1000;
            int offset = 0;
            while (true)
            {
                using var req = CreatePostgRestRequest(HttpMethod.Get, $"store_products?supermarket_id=eq.{supermarket.Id}&select=source_product_id,product_id&limit={pageSize}&offset={offset}");
                using var resp = await _httpClient.SendAsync(req, cancellationToken);
                if (!resp.IsSuccessStatusCode)
                {
                    var err = await resp.Content.ReadAsStringAsync(cancellationToken);
                    throw new InvalidOperationException($"Failed to fetch existing store products for {supermarket.Name}: HTTP {resp.StatusCode} - {err}");
                }

                var json = await resp.Content.ReadAsStringAsync(cancellationToken);
                var list = JsonSerializer.Deserialize<List<StoreProductRefDto>>(json, JsonOptions) ?? new List<StoreProductRefDto>();
                foreach (var item in list)
                {
                    if (item.ProductId.HasValue)
                    {
                        existingProductIds.Add(item.ProductId.Value);
                        if (!string.IsNullOrWhiteSpace(item.SourceProductId))
                        {
                            existingBySourceId[item.SourceProductId.Trim()] = item.ProductId.Value;
                        }
                    }
                }

                if (list.Count < pageSize)
                    break;

                offset += pageSize;
            }
        }
        catch (Exception ex) when (ex is not InvalidOperationException)
        {
            throw new InvalidOperationException($"Failed to load existing store products for {supermarket.Name}: {ex.Message}", ex);
        }

        int persistedCount = 0;
        foreach (var rawItem in items)
        {
            Product canonical;
            ProductMatcher.MatchEvaluationResult? matchResult = null;

            if (existingBySourceId.TryGetValue(rawItem.SourceProductId.Trim(), out var existingProdId) &&
                catalogById.TryGetValue(existingProdId, out var existingCanonical))
            {
                // Reuse existing canonical product identity — idempotent across repeated runs
                canonical = existingCanonical;

                // Update canonical category and/or missing weight/volume if re-classification improved it
                bool needsCatUpdate = !string.IsNullOrWhiteSpace(rawItem.Category) &&
                    !string.Equals(existingCanonical.Category, rawItem.Category, StringComparison.Ordinal);
                bool needsQtyUpdate = existingCanonical.Quantity <= 1 &&
                    string.Equals(existingCanonical.Unit, "pcs", StringComparison.OrdinalIgnoreCase) &&
                    rawItem.Quantity > 0 &&
                    !string.Equals(rawItem.Unit, "pcs", StringComparison.OrdinalIgnoreCase);

                if (needsCatUpdate || needsQtyUpdate)
                {
                    try
                    {
                        using var catReq = CreatePostgRestRequest(HttpMethod.Patch, $"products?id=eq.{existingCanonical.Id}");
                        var patchObj = new Dictionary<string, object>();
                        if (needsCatUpdate) patchObj["category"] = rawItem.Category;
                        if (needsQtyUpdate)
                        {
                            patchObj["quantity"] = rawItem.Quantity;
                            patchObj["unit"] = rawItem.Unit;
                        }

                        catReq.Content = new StringContent(
                            JsonSerializer.Serialize(patchObj, JsonOptions),
                            Encoding.UTF8,
                            "application/json");
                        using var catResp = await _httpClient.SendAsync(catReq, cancellationToken);
                        if (catResp.IsSuccessStatusCode)
                        {
                            if (needsCatUpdate) existingCanonical.Category = rawItem.Category;
                            if (needsQtyUpdate)
                            {
                                existingCanonical.Quantity = rawItem.Quantity;
                                existingCanonical.Unit = rawItem.Unit;
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Could not update metadata for product {ProductId}: {Message}", existingCanonical.Id, ex.Message);
                    }
                }
            }
            else
            {
                // Only consider canonical products that do NOT already have an offer from this supermarket
                var candidateProducts = existingCatalog
                    .Where(p => !existingProductIds.Contains(p.Id))
                    .ToList();

                matchResult = _matcher.MatchOrCreateProduct(rawItem, candidateProducts);
                canonical = matchResult.CanonicalProduct;
                existingProductIds.Add(canonical.Id);
                existingBySourceId[rawItem.SourceProductId.Trim()] = canonical.Id;

                if (matchResult.IsNewProduct)
                {
                    // Insert new canonical product
                    using var pReq = CreatePostgRestRequest(HttpMethod.Post, "products");
                    var pPayload = new
                    {
                        id = canonical.Id,
                        canonical_name = canonical.CanonicalName,
                        brand = canonical.Brand,
                        barcode = canonical.Barcode,
                        quantity = canonical.Quantity,
                        unit = canonical.Unit,
                        category = canonical.Category
                    };
                    pReq.Content = new StringContent(JsonSerializer.Serialize(pPayload, JsonOptions), Encoding.UTF8, "application/json");
                    using var pResp = await _httpClient.SendAsync(pReq, cancellationToken);
                    if (pResp.IsSuccessStatusCode)
                    {
                        existingCatalog.Add(canonical);
                        catalogById[canonical.Id] = canonical;
                    }
                    else
                    {
                        var pErr = await pResp.Content.ReadAsStringAsync(cancellationToken);
                        _logger.LogError("Failed to insert canonical product '{Name}': HTTP {Status} - {Error}", canonical.CanonicalName, pResp.StatusCode, pErr);
                        throw new InvalidOperationException($"Failed to insert canonical product '{canonical.CanonicalName}': HTTP {pResp.StatusCode} - {pErr}");
                    }
                }
            }

            // Upsert store_products
            using var spResp = await SendWithTransientRetryAsync(() =>
            {
                var spReq = CreatePostgRestRequest(HttpMethod.Post, "store_products?on_conflict=supermarket_id,source_product_id");
                spReq.Headers.Add("Prefer", "resolution=merge-duplicates,return=representation");
                var spPayload = new
                {
                    supermarket_id = supermarket.Id,
                    store_location_id = storeLocationId,
                    product_id = canonical.Id,
                    source_product_id = rawItem.SourceProductId,
                    source_product_name = rawItem.SourceProductName,
                    product_url = rawItem.ProductUrl,
                    image_url = rawItem.ImageUrl,
                    availability_status = rawItem.AvailabilityStatus,
                    last_observed_at = rawItem.ObservedAt
                };
                spReq.Content = new StringContent(JsonSerializer.Serialize(spPayload, JsonOptions), Encoding.UTF8, "application/json");
                return spReq;
            }, cancellationToken);

            Guid storeProductId = Guid.Empty;
            if (spResp.IsSuccessStatusCode)
            {
                var spJson = await spResp.Content.ReadAsStringAsync(cancellationToken);
                try
                {
                    var insertedList = JsonSerializer.Deserialize<List<StoreProductDto>>(spJson, JsonOptions);
                    storeProductId = insertedList?.FirstOrDefault()?.Id ?? Guid.Empty;
                }
                catch (JsonException jex)
                {
                    _logger.LogError(jex, "Could not parse store_products response as list: {Json}", spJson);
                    throw new InvalidOperationException($"Could not parse store_products response as list: {spJson}", jex);
                }
            }
            else
            {
                var spErr = await spResp.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogError("Failed to upsert store product '{Name}' (SKU {SKU}): HTTP {Status} - {Error}", 
                    rawItem.SourceProductName, rawItem.SourceProductId, spResp.StatusCode, spErr);
                throw new InvalidOperationException($"Failed to upsert store product '{rawItem.SourceProductName}' (SKU {rawItem.SourceProductId}): HTTP {spResp.StatusCode} - {spErr}");
            }

            if (storeProductId == Guid.Empty)
            {
                throw new InvalidOperationException($"Supabase upsert did not return a valid StoreProductId for SKU {rawItem.SourceProductId}");
            }

            // Insert price observation
            using var obsResp = await SendWithTransientRetryAsync(() =>
            {
                var obsReq = CreatePostgRestRequest(HttpMethod.Post, "price_observations");
                var obsPayload = new
                {
                    store_product_id = storeProductId,
                    price = rawItem.Price,
                    original_price = rawItem.OriginalPrice,
                    currency = rawItem.Currency,
                    observed_at = rawItem.ObservedAt,
                    source_url = rawItem.ProductUrl
                };
                obsReq.Content = new StringContent(JsonSerializer.Serialize(obsPayload, JsonOptions), Encoding.UTF8, "application/json");
                return obsReq;
            }, cancellationToken);
            if (!obsResp.IsSuccessStatusCode)
            {
                var obsErr = await obsResp.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogError("Failed to insert price observation for SKU {SKU}: HTTP {Status} - {Error}", 
                    rawItem.SourceProductId, obsResp.StatusCode, obsErr);
                throw new InvalidOperationException($"Failed to insert price observation for SKU {rawItem.SourceProductId}: HTTP {obsResp.StatusCode} - {obsErr}");
            }

            // Upsert product_matches audit record for cross-supermarket matches (only for newly matched products)
            if (matchResult != null && !matchResult.IsNewProduct && !string.Equals(matchResult.MatchMethod, "new_product", StringComparison.OrdinalIgnoreCase))
            {
                using var pmReq = CreatePostgRestRequest(HttpMethod.Post, "product_matches?on_conflict=product_id,store_product_id");
                pmReq.Headers.Add("Prefer", "resolution=merge-duplicates,return=representation");
                var pmPayload = new
                {
                    product_id = canonical.Id,
                    store_product_id = storeProductId,
                    match_method = matchResult.MatchMethod,
                    confidence = matchResult.Confidence,
                    verification_status = matchResult.VerificationStatus
                };
                pmReq.Content = new StringContent(JsonSerializer.Serialize(pmPayload, JsonOptions), Encoding.UTF8, "application/json");
                using var pmResp = await _httpClient.SendAsync(pmReq, cancellationToken);
                if (!pmResp.IsSuccessStatusCode)
                {
                    var pmErr = await pmResp.Content.ReadAsStringAsync(cancellationToken);
                    _logger.LogError("Failed to upsert product match for product {ProdId} and store product {StoreProdId}: HTTP {Status} - {Error}",
                        canonical.Id, storeProductId, pmResp.StatusCode, pmErr);
                    throw new InvalidOperationException($"Failed to upsert product match for product {canonical.Id}: HTTP {pmResp.StatusCode} - {pmErr}");
                }
            }

            persistedCount++;
        }

        _logger.LogInformation("Successfully persisted {Count} verified store products, observations, and matches to Supabase for {Name}.",
            persistedCount, supermarket.Name);
    }

    private class StoreLocationDto
    {
        [JsonPropertyName("id")]
        public Guid Id { get; set; }
    }

    private class StoreProductDto
    {
        [JsonPropertyName("id")]
        public Guid Id { get; set; }
    }

    private class StoreProductRefDto
    {
        [JsonPropertyName("source_product_id")]
        public string? SourceProductId { get; set; }

        [JsonPropertyName("product_id")]
        public Guid? ProductId { get; set; }
    }
}

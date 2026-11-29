using System;
using System.Net.Http;
using Microsoft.Extensions.Logging.Abstractions;
using PriceWise.Collector.Adapters;
using Xunit;

namespace PriceWise.Collector.Tests;

public class GlomarkAndSparTests
{
    [Fact]
    public void GlomarkCollector_ParseDepartmentResponse_ExtractsRealFieldsAndPromo()
    {
        const string json = """
        {
          "status": true,
          "data": {
            "products_list": [
              {
                "id": 126266,
                "erpCode": "340346",
                "name": "Norwegian Smoked Salmon 200 G",
                "image": "340346--01--1737629870.jpeg",
                "basePrice": 5500,
                "promoPrice": 4950,
                "stock": 21,
                "isOutOfStock": false
              },
              {
                "id": 999999,
                "name": "Zero Price Invalid Item",
                "basePrice": 0,
                "promoPrice": 0
              }
            ]
          }
        }
        """;

        var collector = new GlomarkCollector(new HttpClient(), NullLogger<GlomarkCollector>.Instance);
        var (rawCount, items) = collector.ParseDepartmentResponse(json, "Fresh", DateTime.UtcNow);

        Assert.Equal(2, rawCount);
        Assert.Single(items);

        var salmon = items[0];
        Assert.Equal("glomark", salmon.SourceSupermarketSlug);
        Assert.Equal("126266", salmon.SourceProductId);
        Assert.Equal(4950m, salmon.Price);
        Assert.Equal(5500m, salmon.OriginalPrice);
        Assert.Equal(200m, salmon.Quantity);
        Assert.Equal("g", salmon.Unit);
        Assert.Equal("Seafood", salmon.Category);
        Assert.Equal("in_stock", salmon.AvailabilityStatus);
        Assert.Contains("oraclecloud.com", salmon.ImageUrl);
    }

    [Fact]
    public void SparCollector_ParseCollectionProducts_ExtractsShopifyFieldsAndBrand()
    {
        const string json = """
        {
          "products": [
            {
              "id": 9120472137893,
              "title": "NEW RATHNA Nadu, 5Kg",
              "handle": "new-rathna-nadu-5kg",
              "vendor": "SPAR Sri Lanka",
              "product_type": "Grocery",
              "variants": [
                { "price": "1150.00", "compare_at_price": "1250.00", "available": true, "grams": 0 }
              ],
              "images": [
                { "src": "https://cdn.shopify.com/s/files/1/0001/rice.jpg" }
              ]
            }
          ]
        }
        """;

        var collector = new SparCollector(new HttpClient(), NullLogger<SparCollector>.Instance);
        var (rawCount, items) = collector.ParseCollectionProducts(json, "Rice", DateTime.UtcNow);

        Assert.Equal(1, rawCount);
        Assert.Single(items);

        var rice = items[0];
        Assert.Equal("spar", rice.SourceSupermarketSlug);
        Assert.Equal("9120472137893", rice.SourceProductId);
        Assert.Equal(1150m, rice.Price);
        Assert.Equal(1250m, rice.OriginalPrice);
        Assert.Equal(5m, rice.Quantity);
        Assert.Equal("kg", rice.Unit);
        Assert.Equal("Grocery", rice.Category);
        Assert.Equal("in_stock", rice.AvailabilityStatus);
        Assert.Equal("https://spar2u.lk/products/new-rathna-nadu-5kg", rice.ProductUrl);
    }
}

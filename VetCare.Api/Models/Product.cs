namespace VetCare.Api.Models;

public static class StockStatus
{
    public const string Dostupno = "Dostupno";
    public const string OgraniceneZalihe = "Ograničene zalihe";
    public const string Nedostupno = "Nedostupno";

    public static readonly string[] All = [Dostupno, OgraniceneZalihe, Nedostupno];
}

public class Product
{
    public int Id { get; set; }

    public required string Name { get; set; }

    public required string Slug { get; set; }

    public decimal? Price { get; set; }

    public bool PriceOnRequest { get; set; }

    public decimal? SalePrice { get; set; }

    public DateTime? SaleStartDate { get; set; }

    public DateTime? SaleEndDate { get; set; }

    public string Description { get; set; } = string.Empty;

    public string? PackageSize { get; set; }

    public string? Brand { get; set; }

    public string StockStatus { get; set; } = Models.StockStatus.Dostupno;

    public string? VariantGroup { get; set; }

    public string? OlxAdId { get; set; }

    public bool IsActive { get; set; } = true;

    public bool IsFeatured { get; set; }

    public bool RequiresPrescription { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public List<ProductImage> Images { get; set; } = [];

    public List<ProductCategory> ProductCategories { get; set; } = [];
}

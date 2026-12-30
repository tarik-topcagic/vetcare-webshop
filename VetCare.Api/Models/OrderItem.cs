namespace VetCare.Api.Models;

public class OrderItem
{
    public int Id { get; set; }

    public int OrderId { get; set; }

    public Order Order { get; set; } = null!;

    public int? ProductId { get; set; }

    public Product? Product { get; set; }

    public required string ProductNameSnapshot { get; set; }

    public string? PackageSizeSnapshot { get; set; }

    public decimal UnitPriceSnapshot { get; set; }

    public bool IsSalePrice { get; set; }

    public bool RequiresPrescription { get; set; }

    public int Quantity { get; set; }

    public decimal LineTotal { get; set; }
}

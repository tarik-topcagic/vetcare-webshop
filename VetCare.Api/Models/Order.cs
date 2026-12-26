namespace VetCare.Api.Models;

public static class OrderStatus
{
    public const string Nova = "Nova";
    public const string Potvrdjena = "Potvrđena";
    public const string Realizovana = "Realizovana";
    public const string Otkazana = "Otkazana";

    public static readonly IReadOnlyList<string> All = [Nova, Potvrdjena, Realizovana, Otkazana];
}

public class Order
{
    public int Id { get; set; }

    public required string OrderNumber { get; set; }

    public required string CustomerName { get; set; }

    public required string CustomerPhone { get; set; }

    public required string CustomerEmail { get; set; }

    public required string Address { get; set; }

    public required string City { get; set; }

    public string? Note { get; set; }

    public string Status { get; set; } = OrderStatus.Nova;

    public DateTime? StatusChangedAt { get; set; }

    public decimal TotalAmount { get; set; }

    public DateTime? OwnerEmailSentAt { get; set; }

    public string? OwnerEmailError { get; set; }

    public DateTime? CustomerEmailSentAt { get; set; }

    public string? CustomerEmailError { get; set; }

    public DateTime CreatedAt { get; set; }

    public List<OrderItem> Items { get; set; } = [];
}

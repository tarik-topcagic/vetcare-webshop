using System.Linq.Expressions;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public enum SaleState
{
    None,
    Active,
    Upcoming,
}

public interface ISalePricingService
{
    SaleState GetSaleState(decimal? price, bool priceOnRequest, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now);

    Expression<Func<Product, bool>> IsSaleActiveExpression(DateTime now);

    bool IsSaleActive(decimal? price, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now);

    bool IsOnSaleAdmin(decimal? price, decimal? salePrice, DateTime? saleEnd, DateTime now);

    decimal? GetEffectivePrice(decimal? price, bool priceOnRequest, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now);

    decimal? GetDisplayOldPrice(decimal? price, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now);

    int? GetDiscountPercent(decimal? price, decimal? salePrice);

    decimal? GetSavings(decimal? price, decimal? salePrice);

    Expression<Func<Product, decimal>> DiscountFractionExpression(DateTime now);

    Expression<Func<Product, int>> RecommendedRankExpression(DateTime now);

    Expression<Func<Product, decimal>> RecommendedDiscountExpression(DateTime now);

    Expression<Func<Product, decimal?>> EffectivePriceExpression(DateTime now);

    Expression<Func<Product, bool>> EffectivePriceAtLeastExpression(decimal min, DateTime now);

    Expression<Func<Product, bool>> EffectivePriceAtMostExpression(decimal max, DateTime now);
}

public class SalePricingService : ISalePricingService
{
    public SaleState GetSaleState(decimal? price, bool priceOnRequest, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now)
    {
        if (priceOnRequest || price is null || salePrice is null || salePrice.Value >= price.Value)
        {
            return SaleState.None;
        }

        if (saleStart is not null && saleStart.Value > now)
        {
            return SaleState.Upcoming;
        }

        if (saleEnd is not null && saleEnd.Value < now)
        {
            return SaleState.None;
        }

        return SaleState.Active;
    }

    public Expression<Func<Product, bool>> IsSaleActiveExpression(DateTime now) => product =>
        product.SalePrice != null
        && product.Price != null
        && product.SalePrice.Value < product.Price.Value
        && (product.SaleStartDate == null || product.SaleStartDate <= now)
        && (product.SaleEndDate == null || product.SaleEndDate >= now);

    public bool IsSaleActive(decimal? price, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now) =>
        salePrice != null
        && price != null
        && salePrice.Value < price.Value
        && (saleStart == null || saleStart <= now)
        && (saleEnd == null || saleEnd >= now);

    public bool IsOnSaleAdmin(decimal? price, decimal? salePrice, DateTime? saleEnd, DateTime now) =>
        salePrice != null
        && price != null
        && salePrice.Value < price.Value
        && (saleEnd == null || saleEnd >= now);

    public decimal? GetEffectivePrice(decimal? price, bool priceOnRequest, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now)
    {
        if (priceOnRequest) return null;
        return IsSaleActive(price, salePrice, saleStart, saleEnd, now) ? salePrice : price;
    }

    public decimal? GetDisplayOldPrice(decimal? price, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now) =>
        IsSaleActive(price, salePrice, saleStart, saleEnd, now) ? price : null;

    public int? GetDiscountPercent(decimal? price, decimal? salePrice)
    {
        if (price is null || salePrice is null || salePrice.Value >= price.Value) return null;
        var percent = (int)Math.Round((price.Value - salePrice.Value) / price.Value * 100m, MidpointRounding.AwayFromZero);
        return percent >= 1 ? percent : null;
    }

    public decimal? GetSavings(decimal? price, decimal? salePrice) =>
        price is not null && salePrice is not null && salePrice.Value < price.Value ? price.Value - salePrice.Value : null;

    public Expression<Func<Product, decimal>> DiscountFractionExpression(DateTime now) => product =>
        product.SalePrice != null
        && product.Price != null
        && product.SalePrice.Value < product.Price.Value
        && (product.SaleStartDate == null || product.SaleStartDate <= now)
        && (product.SaleEndDate == null || product.SaleEndDate >= now)
            ? (product.Price.Value - product.SalePrice.Value) / product.Price.Value
            : 0m;

    public Expression<Func<Product, int>> RecommendedRankExpression(DateTime now) => product =>
        product.StockStatus == Models.StockStatus.Nedostupno
            ? 2
            : (product.SalePrice != null
                && product.Price != null
                && product.SalePrice.Value < product.Price.Value
                && (product.SaleStartDate == null || product.SaleStartDate <= now)
                && (product.SaleEndDate == null || product.SaleEndDate >= now)
                ? 0
                : 1);

    public Expression<Func<Product, decimal>> RecommendedDiscountExpression(DateTime now) => product =>
        product.StockStatus != Models.StockStatus.Nedostupno
        && product.SalePrice != null
        && product.Price != null
        && product.SalePrice.Value < product.Price.Value
        && (product.SaleStartDate == null || product.SaleStartDate <= now)
        && (product.SaleEndDate == null || product.SaleEndDate >= now)
            ? (product.Price.Value - product.SalePrice.Value) / product.Price.Value
            : 0m;

    public Expression<Func<Product, decimal?>> EffectivePriceExpression(DateTime now) => product =>
        product.PriceOnRequest
            ? (decimal?)null
            : (product.SalePrice != null
                && product.Price != null
                && product.SalePrice.Value < product.Price.Value
                && (product.SaleStartDate == null || product.SaleStartDate <= now)
                && (product.SaleEndDate == null || product.SaleEndDate >= now)
                ? product.SalePrice
                : product.Price);

    public Expression<Func<Product, bool>> EffectivePriceAtLeastExpression(decimal min, DateTime now) => product =>
        (product.SalePrice != null
            && product.Price != null
            && product.SalePrice.Value < product.Price.Value
            && (product.SaleStartDate == null || product.SaleStartDate <= now)
            && (product.SaleEndDate == null || product.SaleEndDate >= now)
            ? product.SalePrice
            : product.Price) >= min;

    public Expression<Func<Product, bool>> EffectivePriceAtMostExpression(decimal max, DateTime now) => product =>
        (product.SalePrice != null
            && product.Price != null
            && product.SalePrice.Value < product.Price.Value
            && (product.SaleStartDate == null || product.SaleStartDate <= now)
            && (product.SaleEndDate == null || product.SaleEndDate >= now)
            ? product.SalePrice
            : product.Price) <= max;
}

using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Models;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class OrderEndpoints
{
    public const string Path = "/api/orders";
    public const string CartItemsPath = "/api/cart/items";
    public const int MaxBodyBytes = 16 * 1024;
    public const int MinFormMilliseconds = 3000;
    public const int MaxLines = 30;
    public const int MaxQuantity = 20;
    public const int MaxOrdersPerEmailPerDay = 5;
    public const int CartLookupMaxIds = 50;

    private const int AddressMin = 3;
    private const int AddressMax = 200;
    private const int CityMin = 2;
    private const int CityMax = 100;
    private const int NoteMax = 1000;
    private const int NumberAttempts = 3;
    private const string NextNumberSql = "SELECT nextval('\"" + VetCareDbContext.OrderNumberSequence + "\"') AS \"Value\"";

    public static void MapOrderEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost(Path, Submit).AllowAnonymous();
        app.MapGet(CartItemsPath, GetCartItems).AllowAnonymous();
    }

    private static bool IsOrderable(decimal? price, bool priceOnRequest, string stockStatus) =>
        !priceOnRequest && price is not null && stockStatus != StockStatus.Nedostupno;

    private static async Task<IResult> GetCartItems(string? ids, VetCareDbContext db, ISalePricingService pricing)
    {
        var parsed = new List<int>();
        foreach (var part in (ids ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (!int.TryParse(part, out var id) || id <= 0)
            {
                return Results.BadRequest(new { error = "Neispravan popis proizvoda." });
            }

            if (!parsed.Contains(id))
            {
                parsed.Add(id);
            }
        }

        if (parsed.Count > CartLookupMaxIds)
        {
            return Results.BadRequest(new { error = "Neispravan popis proizvoda." });
        }

        if (parsed.Count == 0)
        {
            return Results.Ok(new List<CartProductDto>());
        }

        var now = DateTime.UtcNow;
        var rows = await db.Products
            .AsNoTracking()
            .Where(p => parsed.Contains(p.Id) && p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.StockStatus,
                p.PackageSize,
                p.RequiresPrescription,
                MainImageUrl = p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
            })
            .ToListAsync();

        var items = rows.Select(r =>
        {
            var price = pricing.GetEffectivePrice(r.Price, r.PriceOnRequest, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now);
            return new CartProductDto(
                r.Id,
                r.Name,
                r.Slug,
                price,
                pricing.GetDisplayOldPrice(r.Price, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
                r.PriceOnRequest,
                r.StockStatus,
                r.PackageSize,
                r.MainImageUrl,
                IsOrderable(price, r.PriceOnRequest, r.StockStatus),
                r.RequiresPrescription);
        }).ToList();

        return Results.Ok(items);
    }

    private static async Task<IResult> Submit(
        HttpContext httpContext,
        VetCareDbContext db,
        ISalePricingService pricing,
        EmailQueue emailQueue,
        OrderEmailResendGate emailGate,
        IOptionsMonitor<EmailSettings> emailOptions,
        IOptions<JsonOptions> jsonOptions,
        ILoggerFactory loggerFactory)
    {
        var logger = loggerFactory.CreateLogger("VetCare.Api.Orders");

        if (!httpContext.Request.HasJsonContentType())
        {
            return Results.Json(new { error = "Neispravan format zahtjeva." }, statusCode: StatusCodes.Status415UnsupportedMediaType);
        }

        var body = await LimitedBodyReader.ReadAsync(httpContext.Request, MaxBodyBytes, httpContext.RequestAborted);
        if (body is null)
        {
            return Results.Json(new { error = "Narudžba je prevelika." }, statusCode: StatusCodes.Status413PayloadTooLarge);
        }

        OrderRequest? req;
        try
        {
            req = JsonSerializer.Deserialize<OrderRequest>(body, jsonOptions.Value.SerializerOptions);
        }
        catch (JsonException)
        {
            req = null;
        }

        if (req is null)
        {
            return Results.BadRequest(new { error = "Neispravan format zahtjeva." });
        }

        if (!string.IsNullOrWhiteSpace(req.Website))
        {
            logger.LogInformation("Narudžba: zahtjev odbačen kao spam.");
            return Results.Ok(new OrderCreatedDto(string.Empty, 0m, [], false));
        }

        if ((req.ElapsedMs ?? 0) < MinFormMilliseconds)
        {
            logger.LogInformation("Narudžba: zahtjev odbijen jer je forma poslana prebrzo.");
            return Results.BadRequest(new { error = "Narudžba nije poslana. Pričekajte nekoliko sekundi i pokušajte ponovo." });
        }

        var name = TextSanitizer.SingleLine(req.Name);
        var phone = TextSanitizer.SingleLine(req.Phone);
        var email = TextSanitizer.SingleLine(req.Email);
        var address = TextSanitizer.SingleLine(req.Address);
        var city = TextSanitizer.SingleLine(req.City);
        var note = TextSanitizer.MultiLine(req.Note);

        var errors = new Dictionary<string, List<string>>();

        CustomerFieldRules.ValidateName(errors, "name", name);
        CustomerFieldRules.ValidatePhone(errors, "phone", phone);
        CustomerFieldRules.ValidateEmail(errors, "email", email);

        if (address.Length == 0)
        {
            CustomerFieldRules.AddError(errors, "address", "Unesite adresu.");
        }
        else if (address.Length < AddressMin)
        {
            CustomerFieldRules.AddError(errors, "address", $"Adresa mora imati najmanje {AddressMin} znaka.");
        }
        else if (address.Length > AddressMax)
        {
            CustomerFieldRules.AddError(errors, "address", $"Adresa može imati najviše {AddressMax} znakova.");
        }

        if (city.Length == 0)
        {
            CustomerFieldRules.AddError(errors, "city", "Unesite grad.");
        }
        else if (city.Length < CityMin)
        {
            CustomerFieldRules.AddError(errors, "city", $"Naziv grada mora imati najmanje {CityMin} znaka.");
        }
        else if (city.Length > CityMax)
        {
            CustomerFieldRules.AddError(errors, "city", $"Naziv grada može imati najviše {CityMax} znakova.");
        }

        if (note.Length > NoteMax)
        {
            CustomerFieldRules.AddError(errors, "note", $"Napomena može imati najviše {NoteMax} znakova.");
        }

        var lines = MergeLines(req.Items, errors);

        if (errors.Count > 0)
        {
            return Results.BadRequest(new { errors });
        }

        var since = DateTime.UtcNow.AddDays(-1);
        var emailKey = email.ToLowerInvariant();
        var recentForEmail = await db.Orders
            .AsNoTracking()
            .CountAsync(o => o.CustomerEmail.ToLower() == emailKey && o.CreatedAt > since);
        if (recentForEmail >= MaxOrdersPerEmailPerDay)
        {
            logger.LogInformation("Narudžba: dnevno ograničenje po email adresi je dostignuto.");
            httpContext.Response.Headers.RetryAfter = "3600";
            return Results.Json(
                new { error = "Poslali ste previše narudžbi u kratkom vremenu. Pokušajte ponovo kasnije ili nas nazovite telefonom." },
                statusCode: StatusCodes.Status429TooManyRequests);
        }

        var ids = lines.Select(l => l.ProductId).ToList();
        var products = await db.Products
            .AsNoTracking()
            .Where(p => ids.Contains(p.Id))
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.PackageSize,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.StockStatus,
                p.IsActive,
                p.RequiresPrescription,
            })
            .ToDictionaryAsync(p => p.Id);

        var now = DateTime.UtcNow;
        var problems = new List<OrderLineProblemDto>();
        var items = new List<OrderItem>();

        foreach (var line in lines)
        {
            if (!products.TryGetValue(line.ProductId, out var product))
            {
                problems.Add(new OrderLineProblemDto(line.ProductId, "Jedan od proizvoda iz korpe više ne postoji. Uklonite ga iz korpe."));
                continue;
            }

            if (!product.IsActive)
            {
                problems.Add(new OrderLineProblemDto(line.ProductId, $"Proizvod „{product.Name}“ više nije dostupan u web shopu."));
                continue;
            }

            var unitPrice = pricing.GetEffectivePrice(product.Price, product.PriceOnRequest, product.SalePrice, product.SaleStartDate, product.SaleEndDate, now);
            if (product.PriceOnRequest || unitPrice is null)
            {
                problems.Add(new OrderLineProblemDto(line.ProductId, $"Proizvod „{product.Name}“ nema cijenu i ne može se naručiti putem web stranice."));
                continue;
            }

            if (product.StockStatus == StockStatus.Nedostupno)
            {
                problems.Add(new OrderLineProblemDto(line.ProductId, $"Proizvod „{product.Name}“ trenutno nije dostupan."));
                continue;
            }

            items.Add(new OrderItem
            {
                ProductId = product.Id,
                ProductNameSnapshot = product.Name,
                PackageSizeSnapshot = string.IsNullOrWhiteSpace(product.PackageSize) ? null : product.PackageSize.Trim(),
                UnitPriceSnapshot = unitPrice.Value,
                IsSalePrice = pricing.IsSaleActive(product.Price, product.SalePrice, product.SaleStartDate, product.SaleEndDate, now),
                RequiresPrescription = product.RequiresPrescription,
                Quantity = line.Quantity,
                LineTotal = unitPrice.Value * line.Quantity,
            });
        }

        if (problems.Count > 0)
        {
            return Results.Json(
                new { error = "Neke proizvode iz korpe nije moguće naručiti.", problems },
                statusCode: StatusCodes.Status409Conflict);
        }

        var order = new Order
        {
            OrderNumber = string.Empty,
            CustomerName = name,
            CustomerPhone = phone,
            CustomerEmail = email,
            Address = address,
            City = city,
            Note = note.Length == 0 ? null : note,
            Status = OrderStatus.Nova,
            TotalAmount = items.Sum(i => i.LineTotal),
            CreatedAt = now,
            Items = items,
        };

        db.Orders.Add(order);

        for (var attempt = 1; ; attempt++)
        {
            order.OrderNumber = FormatOrderNumber(await NextOrderNumberAsync(db));
            try
            {
                await db.SaveChangesAsync(CancellationToken.None);
                break;
            }
            catch (DbUpdateException ex) when (attempt < NumberAttempts
                && ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                logger.LogWarning("Broj narudžbe je već zauzet, pokušaj {Attempt}.", attempt);
            }
        }

        logger.LogInformation("Narudžba {OrderNumber} (id {OrderId}) je sačuvana.", order.OrderNumber, order.Id);

        var customerSent = false;
        var emailJob = EmailJob.ForOrder(order.Id, sendOwner: true, sendCustomer: true);
        emailGate.MarkSending(order.Id, owner: true, customer: true);

        if (emailQueue.TryEnqueue(emailJob, out var rejection))
        {
            var outcome = await emailJob.WaitAsync(emailOptions.CurrentValue.RequestWait);
            customerSent = outcome?.Customer?.Status == EmailSendStatus.Sent;
            if (outcome is null)
            {
                logger.LogInformation("Narudžba {OrderNumber}: slanje e-mailova se nastavlja u pozadini.", order.OrderNumber);
            }
        }
        else
        {
            emailGate.Exit(order.Id);
            var error = OrderEmailTracking.ErrorText(rejection);
            order.OwnerEmailError = error;
            order.CustomerEmailError = error;
            logger.LogWarning("Narudžba {OrderNumber}: e-mailovi nisu stavljeni u red: {EmailError}", order.OrderNumber, error);

            try
            {
                await db.SaveChangesAsync(CancellationToken.None);
            }
            catch (Exception ex) when (ex is not OutOfMemoryException)
            {
                logger.LogWarning("Status slanja emailova za narudžbu {OrderNumber} nije sačuvan ({ExceptionType}).", order.OrderNumber, ex.GetType().Name);
            }
        }

        return Results.Ok(new OrderCreatedDto(
            order.OrderNumber,
            order.TotalAmount,
            items.Select(i => new OrderLineDto(
                i.ProductId ?? 0,
                i.ProductNameSnapshot,
                i.PackageSizeSnapshot,
                i.UnitPriceSnapshot,
                i.IsSalePrice,
                i.Quantity,
                i.LineTotal)).ToList(),
            customerSent));
    }

    private sealed record MergedLine(int ProductId, int Quantity);

    private static List<MergedLine> MergeLines(List<OrderItemRequest?>? requested, Dictionary<string, List<string>> errors)
    {
        if (requested is null || requested.Count == 0)
        {
            CustomerFieldRules.AddError(errors, "items", "Korpa je prazna.");
            return [];
        }

        if (requested.Count > MaxLines)
        {
            CustomerFieldRules.AddError(errors, "items", $"Narudžba može sadržavati najviše {MaxLines} stavki.");
            return [];
        }

        var merged = new List<MergedLine>();
        foreach (var item in requested)
        {
            if (item?.ProductId is not int productId || productId <= 0)
            {
                CustomerFieldRules.AddError(errors, "items", "Korpa sadrži neispravnu stavku.");
                return [];
            }

            if (item.Quantity is not int quantity || quantity < 1 || quantity > MaxQuantity)
            {
                CustomerFieldRules.AddError(errors, "items", $"Količina mora biti od 1 do {MaxQuantity} komada.");
                return [];
            }

            var index = merged.FindIndex(m => m.ProductId == productId);
            if (index >= 0)
            {
                merged[index] = merged[index] with { Quantity = Math.Min(MaxQuantity, merged[index].Quantity + quantity) };
            }
            else
            {
                merged.Add(new MergedLine(productId, quantity));
            }
        }

        return merged;
    }

    private static async Task<long> NextOrderNumberAsync(VetCareDbContext db) =>
        await db.Database
            .SqlQueryRaw<long>(NextNumberSql)
            .SingleAsync();

    private static string FormatOrderNumber(long value) => $"VC-{value:D4}";
}

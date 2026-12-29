using Microsoft.Extensions.Options;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public interface IOrderNotifier
{
    Task<EmailSendResult> SendOwnerAsync(Order order, CancellationToken cancellationToken = default);

    Task<EmailSendResult> SendCustomerAsync(Order order, CancellationToken cancellationToken = default);
}

public class OrderNotifier(
    IEmailSender emailSender,
    IOptionsMonitor<EmailSettings> emailOptions,
    IOptionsMonitor<ShopSettings> shopOptions) : IOrderNotifier
{
    public Task<EmailSendResult> SendOwnerAsync(Order order, CancellationToken cancellationToken = default) =>
        SendSafeAsync(
            () => OrderEmailComposer.ComposeOwner(order) with { LogContext = $"narudzba {order.OrderNumber} (apoteka)" },
            cancellationToken);

    public Task<EmailSendResult> SendCustomerAsync(Order order, CancellationToken cancellationToken = default) =>
        SendSafeAsync(
            () => OrderEmailComposer.ComposeCustomer(order, shopOptions.CurrentValue.Phone, emailOptions.CurrentValue.To)
                with { LogContext = $"narudzba {order.OrderNumber} (kupac)" },
            cancellationToken);

    private async Task<EmailSendResult> SendSafeAsync(Func<OutgoingEmail> compose, CancellationToken cancellationToken)
    {
        try
        {
            return await emailSender.SendAsync(compose(), cancellationToken);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            return EmailSendResult.Failed("Slanje emaila nije uspjelo.");
        }
    }
}

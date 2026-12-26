using Microsoft.Extensions.Options;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public record OrderNotificationResult(EmailSendResult Owner, EmailSendResult Customer);

public interface IOrderNotifier
{
    Task<OrderNotificationResult> NotifyAsync(Order order, CancellationToken cancellationToken = default);

    Task<EmailSendResult> SendOwnerAsync(Order order, CancellationToken cancellationToken = default);

    Task<EmailSendResult> SendCustomerAsync(Order order, CancellationToken cancellationToken = default);
}

public class OrderNotifier(
    IEmailSender emailSender,
    IOptionsMonitor<EmailSettings> emailOptions,
    IOptionsMonitor<ShopSettings> shopOptions) : IOrderNotifier
{
    public async Task<OrderNotificationResult> NotifyAsync(Order order, CancellationToken cancellationToken = default)
    {
        var ownerTask = SendOwnerAsync(order, cancellationToken);
        var customerTask = SendCustomerAsync(order, cancellationToken);
        await Task.WhenAll(ownerTask, customerTask);

        return new OrderNotificationResult(ownerTask.Result, customerTask.Result);
    }

    public Task<EmailSendResult> SendOwnerAsync(Order order, CancellationToken cancellationToken = default) =>
        SendSafeAsync(() => OrderEmailComposer.ComposeOwner(order), cancellationToken);

    public Task<EmailSendResult> SendCustomerAsync(Order order, CancellationToken cancellationToken = default) =>
        SendSafeAsync(
            () => OrderEmailComposer.ComposeCustomer(order, shopOptions.CurrentValue.Phone, emailOptions.CurrentValue.To),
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

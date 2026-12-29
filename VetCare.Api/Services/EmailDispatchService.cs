using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;

namespace VetCare.Api.Services;

public sealed class EmailDispatchService(
    EmailQueue queue,
    IServiceScopeFactory scopeFactory,
    OrderEmailResendGate gate,
    ILogger<EmailDispatchService> logger) : BackgroundService
{
    public const int Workers = 3;
    public static readonly TimeSpan ShutdownGrace = TimeSpan.FromSeconds(10);

    private readonly CancellationTokenSource abort = new();

    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.WhenAll(Enumerable.Range(0, Workers).Select(_ => Task.Run(() => RunWorkerAsync(stoppingToken), CancellationToken.None)));

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        queue.Close();
        abort.CancelAfter(ShutdownGrace);

        try
        {
            await base.StopAsync(cancellationToken);
        }
        finally
        {
            await DrainAsync();
        }
    }

    public override void Dispose()
    {
        abort.Dispose();
        base.Dispose();
    }

    private async Task RunWorkerAsync(CancellationToken stoppingToken)
    {
        try
        {
            while (await queue.Reader.WaitToReadAsync(stoppingToken))
            {
                while (!stoppingToken.IsCancellationRequested && queue.Reader.TryRead(out var job))
                {
                    await ProcessAsync(job, abort.Token);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    private async Task DrainAsync()
    {
        var count = 0;
        while (queue.Reader.TryRead(out var job))
        {
            count++;
            var interrupted = EmailSendResult.Interrupted();
            var outcome = new EmailJobOutcome(
                job.SendOwner ? interrupted : null,
                job.SendCustomer ? interrupted : null);

            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<VetCareDbContext>();
                await PersistAsync(db, job, outcome);
            }
            catch (Exception ex) when (ex is not OutOfMemoryException)
            {
                logger.LogWarning("Email red: stanje za {Kind} {Id} nije sačuvano pri gašenju ({ExceptionType}).", job.Kind, job.Id, ex.GetType().Name);
            }
            finally
            {
                Finish(job, outcome);
            }
        }

        if (count > 0)
        {
            logger.LogWarning("Email red: {Count} neposlanih stavki označeno kao prekinuto zbog gašenja servera.", count);
        }
    }

    private async Task ProcessAsync(EmailJob job, CancellationToken cancellationToken)
    {
        var outcome = new EmailJobOutcome(null, null);
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<VetCareDbContext>();

            outcome = job.Kind == EmailJobKind.Order
                ? await SendOrderAsync(db, scope.ServiceProvider.GetRequiredService<IOrderNotifier>(), job, cancellationToken)
                : await SendContactAsync(db, scope.ServiceProvider.GetRequiredService<IEmailSender>(), job, cancellationToken);

            await PersistAsync(db, job, outcome);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            logger.LogWarning("Email red: obrada za {Kind} {Id} nije uspjela ({ExceptionType}).", job.Kind, job.Id, ex.GetType().Name);
            var failed = EmailSendResult.Failed("Slanje emaila nije uspjelo.");
            outcome = new EmailJobOutcome(
                job.SendOwner ? outcome.Owner ?? failed : null,
                job.SendCustomer ? outcome.Customer ?? failed : null);
        }
        finally
        {
            Finish(job, outcome);
        }
    }

    private async Task<EmailJobOutcome> SendOrderAsync(
        VetCareDbContext db,
        IOrderNotifier notifier,
        EmailJob job,
        CancellationToken cancellationToken)
    {
        var order = await db.Orders
            .AsNoTracking()
            .Include(o => o.Items.OrderBy(i => i.Id))
            .FirstOrDefaultAsync(o => o.Id == job.Id, CancellationToken.None);

        if (order is null)
        {
            logger.LogInformation("Email red: narudžba id {Id} više ne postoji, slanje preskočeno.", job.Id);
            return new EmailJobOutcome(null, null);
        }

        var ownerTask = job.SendOwner ? notifier.SendOwnerAsync(order, cancellationToken) : null;
        var customerTask = job.SendCustomer ? notifier.SendCustomerAsync(order, cancellationToken) : null;
        await Task.WhenAll(new[] { ownerTask, customerTask }.OfType<Task<EmailSendResult>>());

        var outcome = new EmailJobOutcome(ownerTask?.Result, customerTask?.Result);

        logger.LogInformation(
            "Narudžba {OrderNumber} (id {OrderId}): obavijest apoteci {OwnerResult}, potvrda kupcu {CustomerResult}.",
            order.OrderNumber,
            order.Id,
            Summarize(outcome.Owner),
            Summarize(outcome.Customer));

        return outcome;
    }

    private async Task<EmailJobOutcome> SendContactAsync(
        VetCareDbContext db,
        IEmailSender emailSender,
        EmailJob job,
        CancellationToken cancellationToken)
    {
        var message = await db.ContactMessages
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == job.Id, CancellationToken.None);

        if (message is null)
        {
            logger.LogInformation("Email red: kontakt poruka {Id} više ne postoji, slanje preskočeno.", job.Id);
            return new EmailJobOutcome(null, null);
        }

        EmailSendResult result;
        try
        {
            result = await emailSender.SendAsync(
                ContactEmailComposer.Compose(message) with { LogContext = $"kontakt poruka {message.Id}" },
                cancellationToken);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            result = EmailSendResult.Failed("Slanje emaila nije uspjelo.");
        }

        if (result.Status != EmailSendStatus.Sent)
        {
            logger.LogWarning(
                "Kontakt poruka {MessageId} je sačuvana, ali obavijest emailom nije poslana: {EmailError}",
                message.Id,
                OrderEmailTracking.ErrorText(result));
        }

        return new EmailJobOutcome(result, null);
    }

    private static async Task PersistAsync(VetCareDbContext db, EmailJob job, EmailJobOutcome outcome)
    {
        var now = DateTime.UtcNow;

        if (job.Kind == EmailJobKind.Contact)
        {
            if (outcome.Owner is { } contact)
            {
                if (contact.Status == EmailSendStatus.Sent)
                {
                    await db.ContactMessages
                        .Where(m => m.Id == job.Id)
                        .ExecuteUpdateAsync(s => s.SetProperty(m => m.EmailSentAt, now).SetProperty(m => m.EmailError, (string?)null), CancellationToken.None);
                }
                else
                {
                    var error = OrderEmailTracking.ErrorText(contact);
                    await db.ContactMessages
                        .Where(m => m.Id == job.Id && m.EmailSentAt == null)
                        .ExecuteUpdateAsync(s => s.SetProperty(m => m.EmailError, error), CancellationToken.None);
                }
            }

            return;
        }

        if (outcome.Owner is { } owner)
        {
            if (owner.Status == EmailSendStatus.Sent)
            {
                await db.Orders
                    .Where(o => o.Id == job.Id)
                    .ExecuteUpdateAsync(s => s.SetProperty(o => o.OwnerEmailSentAt, now).SetProperty(o => o.OwnerEmailError, (string?)null), CancellationToken.None);
            }
            else
            {
                var error = OrderEmailTracking.ErrorText(owner);
                await db.Orders
                    .Where(o => o.Id == job.Id && o.OwnerEmailSentAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(o => o.OwnerEmailError, error), CancellationToken.None);
            }
        }

        if (outcome.Customer is { } customer)
        {
            if (customer.Status == EmailSendStatus.Sent)
            {
                await db.Orders
                    .Where(o => o.Id == job.Id)
                    .ExecuteUpdateAsync(s => s.SetProperty(o => o.CustomerEmailSentAt, now).SetProperty(o => o.CustomerEmailError, (string?)null), CancellationToken.None);
            }
            else
            {
                var error = OrderEmailTracking.ErrorText(customer);
                await db.Orders
                    .Where(o => o.Id == job.Id && o.CustomerEmailSentAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(o => o.CustomerEmailError, error), CancellationToken.None);
            }
        }
    }

    private void Finish(EmailJob job, EmailJobOutcome outcome)
    {
        if (job.Kind == EmailJobKind.Order)
        {
            gate.Exit(job.Id);
        }

        queue.Finished(job);
        job.Complete(outcome);
    }

    private static string Summarize(EmailSendResult? result) => result switch
    {
        null => "-",
        { Status: EmailSendStatus.Sent } => "poslana",
        _ => $"nije poslana ({OrderEmailTracking.ErrorText(result)})",
    };
}

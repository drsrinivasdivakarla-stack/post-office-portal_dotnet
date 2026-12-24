using Microsoft.AspNetCore.Mvc;
using System.Text.Json;
using Npgsql;

[ApiController]
[Route("api/health")]
public sealed class HealthController(NpgsqlDataSource dataSource) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        await using var connection = await dataSource.OpenConnectionAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1";
        await command.ExecuteScalarAsync();
        return Ok(new { storage = "postgres", database = "connected" });
    }
}

[ApiController]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    private static readonly Dictionary<string, (string Role, string Username)> Sessions = new();
    [HttpPost("login")]
    public IActionResult Login([FromBody] JsonElement body)
    {
        var username = body.TryGetProperty("username", out var u) ? u.GetString() : null;
        var password = body.TryGetProperty("password", out var p) ? p.GetString() : null;
        var valid = (username == "admin" && password == "admin@123") || (username == "user" && password == "user@123");
        if (!valid) throw new ApiException(401, "Invalid username or password");
        var role = username == "admin" ? "ADMIN" : "USER";
        var token = Guid.NewGuid().ToString("N");
        Sessions[token] = (role, username!);
        AuthControllerSessions.Add(token);
        return Ok(new { token, username, role });
    }
    [HttpPost("logout")]
    public IActionResult Logout()
    {
        var token = Request.Headers.Authorization.ToString().Replace("Bearer ", "");
        Sessions.Remove(token);
        AuthControllerSessions.Remove(token);
        return NoContent();
    }
}

public abstract class ApiControllerBase : ControllerBase
{
    protected void RequireAuth()
    {
        var token = Request.Headers.Authorization.ToString().Replace("Bearer ", "");
        if (!AuthControllerSessions.Contains(token)) throw new ApiException(401, "Authentication required");
    }
}

public static class AuthControllerSessions
{
    private static readonly HashSet<string> Tokens = new();
    public static bool Contains(string token) => Tokens.Contains(token);
    public static void Add(string token) => Tokens.Add(token);
    public static void Remove(string token) => Tokens.Remove(token);
}

[ApiController]
[Route("api/countries")]
public sealed class CountriesController(PostOfficeStore store) : ControllerBase
{
    [HttpGet] public IActionResult List() => Ok(store.Countries());
    [HttpGet("suggest/{code}")]
    public IActionResult Suggest(string code) => Ok(store.GetCountry(code));
    [HttpPost]
    public IActionResult Add([FromBody] JsonElement body)
    {
        var country = store.AddCountry(body);
        return StatusCode(201, new { code = country.Code });
    }
    [HttpDelete("{code}")]
    public IActionResult Delete(string code)
    {
        store.RemoveCountry(code);
        return NoContent();
    }
    [HttpGet("/api/lookup/{country}/{zip}")]
    public IActionResult Lookup(string country, string zip) =>
        Ok(new { zipCode = zip, street = "", city = "", municipality = "", province = "", country = country.ToUpperInvariant(), displayName = $"{zip}, {country.ToUpperInvariant()}" });
}

[ApiController]
[Route("api/master")]
public sealed class MasterController(PostOfficeStore store) : ControllerBase
{
    [HttpGet] public IActionResult Get() => Ok(store.Master);
    [HttpPut("{kind}")]
    public IActionResult Replace(string kind, [FromBody] JsonElement body)
    {
        if (kind is not ("types" or "statuses" or "weightBands")) throw new ApiException(404, "Unknown master data list");
        store.ReplaceMaster(kind, body);
        return Ok(store.Master);
    }
}

[ApiController]
[Route("api/stats")]
public sealed class StatsController(PostOfficeStore store) : ControllerBase
{
    [HttpGet]
    public IActionResult Get([FromQuery] string? country)
    {
        var offices = store.Offices(country).ToList();
        var shipments = store.AllShipments(country: country).ToList();
        var statusCounts = store.Master.Statuses.Select(x => new { key = x.Code, count = shipments.Count(s => s.Status == x.Code) });
        var typeCounts = store.Master.Types.Select(x => new { key = x.Code, count = shipments.Count(s => s.Type == x.Code) });
        var bandCounts = store.Master.WeightBands.Select(x => new { key = x.Code, count = shipments.Count(s => s.WeightBand == x.Code) });
        var locationCounts = offices.Select(o => new { key = $"{o.ZipCode} - {o.Name}", count = shipments.Count(s => s.LocationId == o.Id) });
        var zips = store.Offices().ToDictionary(o => o.Id, o => o.ZipCode);
        var routes = shipments.GroupBy(s => $"{zips.GetValueOrDefault(s.OriginId)} → {zips.GetValueOrDefault(s.DestinationId)}").Select(g => new { key = g.Key, count = g.Count() }).OrderByDescending(x => x.count).Take(6);
        return Ok(new
        {
            total = shipments.Count, offices = offices.Count,
            delivered = shipments.Count(s => store.Master.Statuses.Any(x => x.Code == s.Status && x.Final)),
            inTransit = shipments.Count(s => store.Master.Statuses.Any(x => x.Code == s.Status && !x.Final)),
            byStatus = statusCounts, byType = typeCounts, byWeightBand = bandCounts, byLocation = locationCounts, byRoute = routes,
            avgWeightKg = shipments.Count == 0 ? 0 : Math.Round(shipments.Average(s => s.WeightKg), 1),
            recent = shipments.Take(5)
        });
    }
}

[ApiController]
[Route("api/post-offices")]
public sealed class PostOfficesController(PostOfficeStore store) : ControllerBase
{
    [HttpGet] public IActionResult List([FromQuery] string? country) => Ok(store.Offices(country));
    [HttpGet("{id}")] public IActionResult Get(string id) => Ok(store.GetOffice(id));
    [HttpPost] public IActionResult Add([FromBody] JsonElement body) => StatusCode(201, store.AddOffice(body));
    [HttpPut("{id}")] public IActionResult Update(string id, [FromBody] JsonElement body) => Ok(store.UpdateOffice(id, body));
    [HttpDelete("{id}")] public IActionResult Delete(string id) { store.RemoveOffice(id); return NoContent(); }
}

[ApiController]
[Route("api/shipments")]
public sealed class ShipmentsController(PostOfficeStore store) : ControllerBase
{
    [HttpGet]
    public IActionResult List([FromQuery] string? status, [FromQuery] string? locationId, [FromQuery] string? weightBand, [FromQuery] string? type, [FromQuery] string? country, [FromQuery] string? shipmentNumber, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 100);
        var all = store.AllShipments(status, locationId, weightBand, type, country, shipmentNumber).ToList();
        return Ok(new Page<Shipment> { Items = all.Skip((page - 1) * pageSize).Take(pageSize).ToList(), Total = all.Count, PageNumber = page, PageSize = pageSize });
    }
    [HttpGet("{id}")] public IActionResult Get(string id) => Ok(store.GetShipment(id));
    [HttpPost] public IActionResult Add([FromBody] JsonElement body) => StatusCode(201, store.AddShipment(body));
    [HttpPut("{id}")] public IActionResult Update(string id, [FromBody] JsonElement body) => Ok(store.UpdateShipment(id, body));
    [HttpDelete("{id}")] public IActionResult Delete(string id) { store.RemoveShipment(id); return NoContent(); }
}

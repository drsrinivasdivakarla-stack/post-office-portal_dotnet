using System.Text.Json.Serialization;

public sealed class OfficeEntity
{
    public string Id { get; set; } = "";
    public string Country { get; set; } = "";
    public string ZipCode { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Street { get; set; }
    public string? City { get; set; }
    public string? Municipality { get; set; }
    public string? Province { get; set; }
    public double? Lat { get; set; }
    public double? Lon { get; set; }
}

public sealed class Shipment
{
    public string Id { get; set; } = "";
    public string ShipmentNumber { get; set; } = "";
    public string Type { get; set; } = "";
    public string Status { get; set; } = "";
    public double WeightKg { get; set; }
    public string WeightBand { get; set; } = "";
    public string OriginId { get; set; } = "";
    public string DestinationId { get; set; } = "";
    public string LocationId { get; set; } = "";
    public string CreatedAt { get; set; } = "";
    public string UpdatedAt { get; set; } = "";
}

public sealed class Page<T>
{
    public List<T> Items { get; set; } = [];
    public int Total { get; set; }
    [JsonPropertyName("page")]
    public int PageNumber { get; set; }
    public int PageSize { get; set; }
}

public sealed class MasterData
{
    public List<MasterItem> Types { get; set; } = [];
    public List<StatusItem> Statuses { get; set; } = [];
    public List<BandItem> WeightBands { get; set; } = [];
}

public sealed class MasterItem { public string Code { get; set; } = ""; public string Label { get; set; } = ""; }
public sealed class StatusItem { public string Code { get; set; } = ""; public string Label { get; set; } = ""; public bool Final { get; set; } }
public sealed class BandItem { public string Code { get; set; } = ""; public string Label { get; set; } = ""; public double? MaxKg { get; set; } public bool Inclusive { get; set; } }

public sealed class Country
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string PostalLabel { get; set; } = "";
    public string Example { get; set; } = "";
    public bool Builtin { get; set; }
}

public sealed class ApiException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

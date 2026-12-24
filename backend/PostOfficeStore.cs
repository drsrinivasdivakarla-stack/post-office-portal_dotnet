using System.Text.Json;
using Npgsql;

public sealed class PostOfficeStore
{
    private readonly NpgsqlDataSource _dataSource;
    private readonly ILogger<PostOfficeStore> _logger;

    public MasterData Master { get; private set; } = new();

    public PostOfficeStore(NpgsqlDataSource dataSource, ILogger<PostOfficeStore> logger)
    {
        _dataSource = dataSource;
        _logger = logger;
        LoadMaster();
    }

    public List<OfficeEntity> Offices(string? country = null) => Execute("List offices", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT id, country_code, zip_code, name, street, city, municipality, province, lat, lon
            FROM "PO_SAMPLE".post_offices
            """ + (country is null ? "" : " WHERE country_code::text = @country::text") + " ORDER BY zip_code";
        if (country is not null) command.Parameters.AddWithValue("country", country);
        using var reader = command.ExecuteReader();
        var result = new List<OfficeEntity>();
        while (reader.Read()) result.Add(ReadOffice(reader));
        return result;
    });

    public OfficeEntity GetOffice(string id) => Execute("Get office", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT id, country_code, zip_code, name, street, city, municipality, province, lat, lon
            FROM "PO_SAMPLE".post_offices WHERE id = $1
            """;
        command.Parameters.AddWithValue(Guid.Parse(id));
        using var reader = command.ExecuteReader();
        if (!reader.Read()) throw new ApiException(404, "Post office not found");
        return ReadOffice(reader);
    });

    public OfficeEntity AddOffice(JsonElement input) => Execute("Add office", () =>
    {
        var name = StringValue(input, "name")?.Trim();
        var zip = StringValue(input, "zipCode")?.Trim();
        var country = (StringValue(input, "country") ?? "NL").ToUpperInvariant();
        if (string.IsNullOrEmpty(zip) || string.IsNullOrEmpty(name)) throw new ApiException(400, "zipCode and name are required");
        zip = country == "NL" ? zip.Replace(" ", "").ToUpperInvariant() : zip.Replace(" ", "");

        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO "PO_SAMPLE".post_offices
            (country_code, zip_code, name, street, city, municipality, province, lat, lon)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            RETURNING id, country_code, zip_code, name, street, city, municipality, province, lat, lon
            """;
        command.Parameters.AddWithValue(country);
        command.Parameters.AddWithValue(zip);
        command.Parameters.AddWithValue(name);
        command.Parameters.AddWithValue((object?)StringValue(input, "street") ?? DBNull.Value);
        command.Parameters.AddWithValue((object?)StringValue(input, "city") ?? DBNull.Value);
        command.Parameters.AddWithValue((object?)StringValue(input, "municipality") ?? DBNull.Value);
        command.Parameters.AddWithValue((object?)StringValue(input, "province") ?? DBNull.Value);
        command.Parameters.AddWithValue((object?)DoubleValue(input, "lat") ?? DBNull.Value);
        command.Parameters.AddWithValue((object?)DoubleValue(input, "lon") ?? DBNull.Value);
        try
        {
            using var reader = command.ExecuteReader();
            if (!reader.Read()) throw new InvalidOperationException("Post office insert returned no row.");
            return ReadOffice(reader);
        }
        catch (PostgresException exception) when (exception.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new ApiException(409, "ZIP code or post office name already exists");
        }
    });

    public OfficeEntity UpdateOffice(string id, JsonElement input) => Execute("Update office", () =>
    {
        var existing = GetOffice(id);
        var name = input.TryGetProperty("name", out var nameElement) && nameElement.ValueKind != JsonValueKind.Null
            ? nameElement.GetString()?.Trim() : existing.Name;
        if (string.IsNullOrEmpty(name)) throw new ApiException(400, "name cannot be empty");
        if (input.TryGetProperty("country", out var countryElement) && countryElement.GetString()?.ToUpperInvariant() != existing.Country)
            throw new ApiException(400, "Country cannot be changed once the post office is added");
        if (input.TryGetProperty("zipCode", out var zipElement))
        {
            var zip = (existing.Country == "NL" ? zipElement.GetString()?.Replace(" ", "").ToUpperInvariant() : zipElement.GetString()?.Replace(" ", ""));
            if (zip != existing.ZipCode) throw new ApiException(400, "ZIP code cannot be changed once the post office is added");
        }
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE "PO_SAMPLE".post_offices SET name=$2, street=$3, city=$4, municipality=$5,
            province=$6, lat=$7, lon=$8, updated_at=now()
            WHERE id=$1
            RETURNING id, country_code, zip_code, name, street, city, municipality, province, lat, lon
            """;
        command.Parameters.AddWithValue(Guid.Parse(id));
        command.Parameters.AddWithValue(name);
        command.Parameters.AddWithValue(input.TryGetProperty("street", out _) ? (object?)StringValue(input, "street") ?? DBNull.Value : existing.Street is null ? DBNull.Value : existing.Street);
        command.Parameters.AddWithValue(input.TryGetProperty("city", out _) ? (object?)StringValue(input, "city") ?? DBNull.Value : existing.City is null ? DBNull.Value : existing.City);
        command.Parameters.AddWithValue(input.TryGetProperty("municipality", out _) ? (object?)StringValue(input, "municipality") ?? DBNull.Value : existing.Municipality is null ? DBNull.Value : existing.Municipality);
        command.Parameters.AddWithValue(input.TryGetProperty("province", out _) ? (object?)StringValue(input, "province") ?? DBNull.Value : existing.Province is null ? DBNull.Value : existing.Province);
        command.Parameters.AddWithValue(input.TryGetProperty("lat", out _) ? (object?)DoubleValue(input, "lat") ?? DBNull.Value : existing.Lat is null ? DBNull.Value : existing.Lat);
        command.Parameters.AddWithValue(input.TryGetProperty("lon", out _) ? (object?)DoubleValue(input, "lon") ?? DBNull.Value : existing.Lon is null ? DBNull.Value : existing.Lon);
        try
        {
            using var reader = command.ExecuteReader();
            if (!reader.Read()) throw new ApiException(404, "Post office not found");
            return ReadOffice(reader);
        }
        catch (PostgresException exception) when (exception.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new ApiException(409, "A post office with this name already exists");
        }
    });

    public Shipment GetShipment(string id) => Execute("Get shipment", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = ShipmentSelectSql + " WHERE s.id=@id";
        command.Parameters.AddWithValue("id", Guid.Parse(id));
        using var reader = command.ExecuteReader();
        if (!reader.Read()) throw new ApiException(404, "Shipment not found");
        return ReadShipment(reader);
    });

    public List<Shipment> AllShipments(string? status = null, string? locationId = null, string? weightBand = null, string? type = null, string? country = null, string? shipmentNumber = null) => Execute("List shipments", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        var clauses = new List<string>();
        if (!string.IsNullOrWhiteSpace(status)) { clauses.Add("s.status_code=@status"); command.Parameters.AddWithValue("status", status); }
        if (!string.IsNullOrWhiteSpace(locationId)) { clauses.Add("s.location_id=@location::uuid"); command.Parameters.AddWithValue("location", Guid.Parse(locationId)); }
        if (!string.IsNullOrWhiteSpace(weightBand)) { clauses.Add("s.weight_band_code=@band"); command.Parameters.AddWithValue("band", weightBand); }
        if (!string.IsNullOrWhiteSpace(type)) { clauses.Add("s.type_code=@type"); command.Parameters.AddWithValue("type", type); }
        if (!string.IsNullOrWhiteSpace(country)) { clauses.Add("o.country_code::text=@country::text"); command.Parameters.AddWithValue("country", country); }
        if (!string.IsNullOrWhiteSpace(shipmentNumber)) { clauses.Add("s.shipment_number ILIKE '%' || @number || '%'"); command.Parameters.AddWithValue("number", shipmentNumber.Trim()); }
        command.CommandText = ShipmentSelectSql + (clauses.Count == 0 ? "" : " WHERE " + string.Join(" AND ", clauses)) + " ORDER BY s.created_at DESC";
        using var reader = command.ExecuteReader();
        var result = new List<Shipment>();
        while (reader.Read()) result.Add(ReadShipment(reader));
        return result;
    });

    public Shipment AddShipment(JsonElement input) => Execute("Add shipment", () =>
    {
        var type = StringValue(input, "type");
        var weight = DoubleValue(input, "weightKg");
        var originId = StringValue(input, "originId");
        var destinationId = StringValue(input, "destinationId");
        var status = StringValue(input, "status") ?? Master.Statuses.First().Code;
        var locationId = StringValue(input, "locationId") ?? originId;
        if (type is null || !Master.Types.Any(x => x.Code == type)) throw new ApiException(400, "Invalid type");
        if (weight is null or <= 0) throw new ApiException(400, "weightKg must be a positive number");
        if (originId is null || destinationId is null) throw new ApiException(400, "originId and destinationId are required");
        if (!Master.Statuses.Any(x => x.Code == status)) throw new ApiException(400, "Invalid status");
        if (input.TryGetProperty("shipmentNumber", out var number) && number.ValueKind != JsonValueKind.Null) throw new ApiException(400, "Shipment number is generated automatically");

        using var connection = _dataSource.OpenConnection();
        using var transaction = connection.BeginTransaction();
        using var originCommand = connection.CreateCommand();
        originCommand.Transaction = transaction;
        originCommand.CommandText = "SELECT country_code FROM \"PO_SAMPLE\".post_offices WHERE id=@id";
        originCommand.Parameters.AddWithValue("id", Guid.Parse(originId));
        var country = originCommand.ExecuteScalar()?.ToString();
        if (country is null) throw new ApiException(404, "Post office not found");
        EnsureOffice(connection, transaction, destinationId);
        EnsureOffice(connection, transaction, locationId);
        using var numberCommand = connection.CreateCommand();
        numberCommand.Transaction = transaction;
        numberCommand.CommandText = "SELECT \"PO_SAMPLE\".next_shipment_number(@country)";
        numberCommand.Parameters.AddWithValue("country", country);
        var shipmentNumber = (string)numberCommand.ExecuteScalar()!;
        using var insert = connection.CreateCommand();
        insert.Transaction = transaction;
        insert.CommandText = """
            INSERT INTO "PO_SAMPLE".shipments (shipment_number,type_code,status_code,weight_kg,weight_band_code,origin_id,destination_id,location_id)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
            RETURNING id
            """;
        insert.Parameters.AddWithValue(shipmentNumber);
        insert.Parameters.AddWithValue(type);
        insert.Parameters.AddWithValue(status);
        insert.Parameters.AddWithValue((decimal)weight.Value);
        insert.Parameters.AddWithValue(BandOf(weight.Value));
        insert.Parameters.AddWithValue(Guid.Parse(originId));
        insert.Parameters.AddWithValue(Guid.Parse(destinationId));
        insert.Parameters.AddWithValue(Guid.Parse(locationId!));
        var shipmentId = (Guid)insert.ExecuteScalar()!;
        transaction.Commit();
        return GetShipment(shipmentId.ToString());
    });

    public Shipment UpdateShipment(string id, JsonElement input) => Execute("Update shipment", () =>
    {
        var current = GetShipment(id);
        if (input.TryGetProperty("shipmentNumber", out var numberElement) && numberElement.ValueKind != JsonValueKind.Null && numberElement.GetString() != current.ShipmentNumber)
            throw new ApiException(400, "Shipment number cannot be changed");

        var type = input.TryGetProperty("type", out var typeElement) ? typeElement.GetString() : current.Type;
        var status = input.TryGetProperty("status", out var statusElement) ? statusElement.GetString() : current.Status;
        var weight = input.TryGetProperty("weightKg", out var weightElement) ? weightElement.GetDouble() : current.WeightKg;
        var originId = input.TryGetProperty("originId", out var originElement) ? originElement.GetString()! : current.OriginId;
        var destinationId = input.TryGetProperty("destinationId", out var destinationElement) ? destinationElement.GetString()! : current.DestinationId;
        var locationId = input.TryGetProperty("locationId", out var locationElement) ? locationElement.GetString()! : current.LocationId;
        if (type is null || !Master.Types.Any(x => x.Code == type)) throw new ApiException(400, "Invalid type");
        if (status is null || !Master.Statuses.Any(x => x.Code == status)) throw new ApiException(400, "Invalid status");
        if (weight <= 0) throw new ApiException(400, "weightKg must be a positive number");

        using var connection = _dataSource.OpenConnection();
        EnsureOffice(connection, null, originId);
        EnsureOffice(connection, null, destinationId);
        EnsureOffice(connection, null, locationId);
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE "PO_SAMPLE".shipments
            SET type_code=$2,status_code=$3,weight_kg=$4,
                weight_band_code=$5,origin_id=$6,destination_id=$7,location_id=$8,updated_at=now()
            WHERE id=$1
            """;
        command.Parameters.AddWithValue(Guid.Parse(id));
        command.Parameters.AddWithValue(type);
        command.Parameters.AddWithValue(status);
        command.Parameters.AddWithValue((decimal)weight);
        command.Parameters.AddWithValue(BandOf(weight));
        command.Parameters.AddWithValue(Guid.Parse(originId));
        command.Parameters.AddWithValue(Guid.Parse(destinationId));
        command.Parameters.AddWithValue(Guid.Parse(locationId));
        if (command.ExecuteNonQuery() == 0) throw new ApiException(404, "Shipment not found");
        return GetShipment(id);
    });

    public void RemoveShipment(string id) => Execute("Remove shipment", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM \"PO_SAMPLE\".shipments WHERE id=@id RETURNING id";
        command.Parameters.AddWithValue("id", Guid.Parse(id));
        if (command.ExecuteScalar() is null) throw new ApiException(404, "Shipment not found");
    });

    public void RemoveOffice(string id) => Execute("Remove office", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM \"PO_SAMPLE\".post_offices WHERE id=@id RETURNING id";
        command.Parameters.AddWithValue("id", Guid.Parse(id));
        try
        {
            if (command.ExecuteScalar() is null) throw new ApiException(404, "Post office not found");
        }
        catch (PostgresException exception) when (exception.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            throw new ApiException(409, "Post office still has shipments");
        }
    });

    public string BandOf(double kg) => Execute("Calculate weight band", () =>
        Master.WeightBands.FirstOrDefault(x => x.MaxKg is null || (x.Inclusive ? kg <= x.MaxKg : kg < x.MaxKg))?.Code
        ?? Master.WeightBands[^1].Code);

    public List<Country> Countries() => Execute("List countries", () =>
    {
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT code,name,postal_label,example,is_builtin FROM \"PO_SAMPLE\".countries ORDER BY code";
        using var reader = command.ExecuteReader();
        var result = new List<Country>();
        while (reader.Read()) result.Add(new Country
        {
            Code = reader.GetString(0), Name = reader.GetString(1), PostalLabel = reader.GetString(2),
            Example = reader.GetString(3), Builtin = reader.GetBoolean(4)
        });
        return result;
    });

    public Country GetCountry(string code) =>
        Countries().FirstOrDefault(x => x.Code.Equals(code, StringComparison.OrdinalIgnoreCase))
        ?? throw new ApiException(404, "Country not found");

    public Country AddCountry(JsonElement input) => Execute("Add country", () =>
    {
        var code = input.TryGetProperty("code", out var codeElement) ? codeElement.GetString()?.ToUpperInvariant() : null;
        if (string.IsNullOrEmpty(code)) throw new ApiException(400, "Country code is required");
        var name = input.TryGetProperty("name", out var nameElement) ? nameElement.GetString() ?? code : code;
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO "PO_SAMPLE".countries (code,name,postal_label,example,pattern,is_builtin)
            VALUES (@code,@name,'Postal code','','^[A-Za-z0-9][A-Za-z0-9 \-]{2,9}$',false)
            """;
        command.Parameters.AddWithValue("code", code);
        command.Parameters.AddWithValue("name", name);
        try { command.ExecuteNonQuery(); }
        catch (PostgresException exception) when (exception.SqlState == PostgresErrorCodes.UniqueViolation)
        { throw new ApiException(409, "Country already exists"); }
        return new Country { Code = code, Name = name, PostalLabel = "Postal code", Example = "", Builtin = false };
    });

    public void RemoveCountry(string code) => Execute("Remove country", () =>
    {
        var country = GetCountry(code);
        if (country.Builtin) throw new ApiException(400, "Built-in countries cannot be removed");
        using var connection = _dataSource.OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM \"PO_SAMPLE\".countries WHERE code::text=@code::text";
        command.Parameters.AddWithValue("code", country.Code);
        try { command.ExecuteNonQuery(); }
        catch (PostgresException exception) when (exception.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        { throw new ApiException(409, "Country is in use"); }
    });

    public void ReplaceMaster(string kind, JsonElement body) => Execute("Replace master data", () =>
    {
        if (body.ValueKind != JsonValueKind.Array || body.GetArrayLength() == 0) throw new ApiException(400, "At least one item is required");
        using var connection = _dataSource.OpenConnection();
        using var transaction = connection.BeginTransaction();
        try
        {
            if (kind == "types")
            {
                foreach (var item in body.EnumerateArray())
                {
                    var label = item.GetProperty("label").GetString()?.Trim() ?? "";
                    var code = item.TryGetProperty("code", out var codeElement) && codeElement.ValueKind == JsonValueKind.String ? codeElement.GetString()! : Slug(label);
                    using var command = connection.CreateCommand();
                    command.Transaction = transaction;
                    command.CommandText = "INSERT INTO \"PO_SAMPLE\".shipment_types(code,label) VALUES(@code,@label) ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label";
                    command.Parameters.AddWithValue("code", code); command.Parameters.AddWithValue("label", label);
                    command.ExecuteNonQuery();
                }
            }
            else if (kind == "statuses")
            {
                foreach (var item in body.EnumerateArray())
                {
                    var label = item.GetProperty("label").GetString()?.Trim() ?? "";
                    var code = item.TryGetProperty("code", out var codeElement) && codeElement.ValueKind == JsonValueKind.String ? codeElement.GetString()! : Slug(label);
                    var final = item.TryGetProperty("final", out var finalElement) && finalElement.ValueKind == JsonValueKind.True;
                    using var command = connection.CreateCommand();
                    command.Transaction = transaction;
                    command.CommandText = "INSERT INTO \"PO_SAMPLE\".shipment_statuses(code,label,is_final) VALUES(@code,@label,@final) ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label,is_final=EXCLUDED.is_final";
                    command.Parameters.AddWithValue("code", code); command.Parameters.AddWithValue("label", label); command.Parameters.AddWithValue("final", final);
                    command.ExecuteNonQuery();
                }
                if (!body.EnumerateArray().Any(x => x.TryGetProperty("final", out var f) && f.ValueKind == JsonValueKind.True))
                    throw new ApiException(400, "At least one status must be marked as final");
            }
            else
            {
                foreach (var item in body.EnumerateArray())
                {
                    var label = item.GetProperty("label").GetString()?.Trim() ?? "";
                    var code = item.TryGetProperty("code", out var codeElement) && codeElement.ValueKind == JsonValueKind.String ? codeElement.GetString()! : Slug(label);
                    var max = item.TryGetProperty("maxKg", out var maxElement) && maxElement.ValueKind == JsonValueKind.Number ? (object)maxElement.GetDecimal() : DBNull.Value;
                    var inclusive = item.TryGetProperty("inclusive", out var inclusiveElement) && inclusiveElement.ValueKind == JsonValueKind.True;
                    using var command = connection.CreateCommand();
                    command.Transaction = transaction;
                    command.CommandText = "INSERT INTO \"PO_SAMPLE\".weight_bands(code,label,max_kg,inclusive) VALUES(@code,@label,@max,@inclusive) ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label,max_kg=EXCLUDED.max_kg,inclusive=EXCLUDED.inclusive";
                    command.Parameters.AddWithValue("code", code); command.Parameters.AddWithValue("label", label); command.Parameters.AddWithValue("max", max); command.Parameters.AddWithValue("inclusive", inclusive);
                    command.ExecuteNonQuery();
                }
            }
            transaction.Commit();
            LoadMaster();
        }
        catch
        {
            transaction.Rollback();
            throw;
        }
    });

    private void LoadMaster()
    {
        using var connection = _dataSource.OpenConnection();
        var master = new MasterData();
        master.Types = ReadRows(connection, "SELECT code,label FROM \"PO_SAMPLE\".shipment_types ORDER BY sort_order", r => new MasterItem { Code = r.GetString(0), Label = r.GetString(1) });
        master.Statuses = ReadRows(connection, "SELECT code,label,is_final FROM \"PO_SAMPLE\".shipment_statuses ORDER BY sort_order", r => new StatusItem { Code = r.GetString(0), Label = r.GetString(1), Final = r.GetBoolean(2) });
        master.WeightBands = ReadRows(connection, "SELECT code,label,max_kg,inclusive FROM \"PO_SAMPLE\".weight_bands ORDER BY sort_order", r => new BandItem
        {
            Code = r.GetString(0), Label = r.GetString(1),
            MaxKg = r.IsDBNull(2) ? null : Convert.ToDouble(r.GetDecimal(2)), Inclusive = r.GetBoolean(3)
        });
        Master = master;
    }

    private static List<T> ReadRows<T>(NpgsqlConnection connection, string sql, Func<NpgsqlDataReader,T> read)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        using var reader = command.ExecuteReader();
        var rows = new List<T>();
        while (reader.Read()) rows.Add(read(reader));
        return rows;
    }

    private static OfficeEntity ReadOffice(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetGuid(0).ToString(), Country = reader.GetString(1).Trim(), ZipCode = reader.GetString(2),
        Name = reader.GetString(3), Street = reader.IsDBNull(4) ? null : reader.GetString(4),
        City = reader.IsDBNull(5) ? null : reader.GetString(5), Municipality = reader.IsDBNull(6) ? null : reader.GetString(6),
        Province = reader.IsDBNull(7) ? null : reader.GetString(7), Lat = reader.IsDBNull(8) ? null : reader.GetDouble(8),
        Lon = reader.IsDBNull(9) ? null : reader.GetDouble(9)
    };

    private const string ShipmentSelectSql = """
        SELECT s.id,s.shipment_number,s.type_code,s.status_code,s.weight_kg,s.weight_band_code,s.origin_id,s.destination_id,s.location_id,s.created_at,s.updated_at,
               o.country_code
        FROM "PO_SAMPLE".shipments s JOIN "PO_SAMPLE".post_offices o ON o.id=s.origin_id
        """;

    private static Shipment ReadShipment(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetGuid(0).ToString(), ShipmentNumber = reader.GetString(1), Type = reader.GetString(2),
        Status = reader.GetString(3), WeightKg = (double)reader.GetDecimal(4), WeightBand = reader.GetString(5),
        OriginId = reader.GetGuid(6).ToString(), DestinationId = reader.GetGuid(7).ToString(), LocationId = reader.GetGuid(8).ToString(),
        CreatedAt = reader.GetDateTime(9).ToString("O"), UpdatedAt = reader.GetDateTime(10).ToString("O")
    };

    private static void EnsureOffice(NpgsqlConnection connection, NpgsqlTransaction? transaction, string? id)
    {
        if (id is null) throw new ApiException(400, "originId and destinationId are required");
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT 1 FROM \"PO_SAMPLE\".post_offices WHERE id=@id";
        command.Parameters.AddWithValue("id", Guid.Parse(id));
        if (command.ExecuteScalar() is null) throw new ApiException(404, "Post office not found");
    }

    private static string? StringValue(JsonElement input, string name) =>
        input.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    private static double? DoubleValue(JsonElement input, string name) =>
        input.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number ? value.GetDouble() : null;
    private static string Slug(string value) =>
        System.Text.RegularExpressions.Regex.Replace(value.Trim().ToUpperInvariant(), "[^A-Z0-9]+", "_").Trim('_');

    private T Execute<T>(string operation, Func<T> action)
    {
        try { return action(); }
        catch (ApiException) { throw; }
        catch (Exception exception) { _logger.LogError(exception, "PostOfficeStore operation failed: {Operation}", operation); throw; }
    }
    private void Execute(string operation, Action action)
    {
        try { action(); }
        catch (ApiException) { throw; }
        catch (Exception exception) { _logger.LogError(exception, "PostOfficeStore operation failed: {Operation}", operation); throw; }
    }
}

<?php
// =========================================
// Funciones compartidas por todos los endpoints
// =========================================

const API_VERSION = '3.0.0';

// Cualquier error no controlado (ej. falla de MySQL) se responde como JSON 500,
// sin mostrar detalles internos al cliente. El detalle queda en el log de PHP.
set_exception_handler(function (Throwable $e): void {
    error_log($e->getMessage());
    json_response(500, ['success' => false, 'message' => 'Error del servidor']);
});

/**
 * Envía las cabeceras CORS/JSON y valida el método HTTP.
 * Las peticiones preflight (OPTIONS) se responden aquí mismo.
 */
function setup_api(array $allowedMethods): void
{
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: ' . implode(', ', $allowedMethods) . ', OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Content-Type: application/json; charset=UTF-8');

    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(200);
        exit;
    }

    if (!in_array($_SERVER['REQUEST_METHOD'], $allowedMethods, true)) {
        json_response(405, ['success' => false, 'message' => 'Método no permitido']);
    }
}

/** Responde con un código HTTP y un cuerpo JSON, y termina el script. */
function json_response(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Atajo para responder un error: { success: false, message }. */
function error_response(int $status, string $message): never
{
    json_response($status, ['success' => false, 'message' => $message]);
}

/** Lee el cuerpo JSON enviado por la app como arreglo asociativo. */
function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === '') {
        return [];
    }

    $data = json_decode($raw, true);
    if (!is_array($data)) {
        error_response(400, 'El cuerpo de la petición no es un JSON válido');
    }
    return $data;
}

/**
 * Devuelve el parámetro ?id= como entero, o null si no viene.
 * Se lee de $_GET (y no con filter_input, que solo ve la URL original): así funciona igual con
 * Apache (.htaccess), con el servidor de PHP y con cualquier router que agregue el parámetro.
 */
function query_id(string $name = 'id'): ?int
{
    $id = filter_var($_GET[$name] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    return $id ?: null;
}

/** Lee un campo de texto del cuerpo. Si viene con otro tipo (número, arreglo...) responde 400. */
function body_string(array $data, string $field): string
{
    $value = $data[$field] ?? '';
    if (!is_string($value)) {
        error_response(400, "El campo {$field} debe ser texto");
    }
    return $value;
}

/** Igual que query_id(), pero responde 400 si falta. */
function require_query_id(): int
{
    return query_id() ?? error_response(400, 'Falta el parámetro id');
}

/**
 * client_id opcional que la app genera (UUID) para cada operación hecha sin conexión.
 * Si la app reenvía la misma operación (ej. se perdió la respuesta), el servidor la reconoce
 * y no la duplica (idempotencia). Responde 400 si el formato no es válido.
 */
function client_id(array $data): ?string
{
    $clientId = $data['client_id'] ?? null;
    if ($clientId === null || $clientId === '') {
        return null;
    }
    if (!is_string($clientId) || !preg_match('/^[A-Za-z0-9-]{8,36}$/', $clientId)) {
        error_response(400, 'El client_id no es válido');
    }
    return $clientId;
}

/** Extrae el token del header "Authorization: Bearer <token>". */
function bearer_token(): string
{
    $headers = array_change_key_case(getallheaders(), CASE_LOWER);
    // Respaldo: algunas configuraciones de Apache solo lo pasan como variable (ver .htaccess)
    $header = $headers['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    return str_replace('Bearer ', '', $header);
}

/**
 * Valida el token contra la tabla user_tokens.
 * Devuelve el id del usuario o responde 401 si el token no es válido o expiró.
 */
function require_auth(PDO $pdo): int
{
    $stmt = $pdo->prepare('SELECT user_id FROM user_tokens WHERE token = :token AND expires_at > NOW() LIMIT 1');
    $stmt->execute(['token' => bearer_token()]);
    $userId = $stmt->fetchColumn();

    if (!$userId) {
        error_response(401, 'Sesión inválida o expirada');
    }
    return (int) $userId;
}

// Consulta base de cuyos: datos + foto + puntaje y nivel de su evaluación más reciente
const CUYO_SELECT = '
    SELECT c.id, c.name, c.sex, c.age_months, c.weight_g, c.photo, c.photo_type,
           e.score AS last_score, e.level AS last_level
    FROM cuyos c
    LEFT JOIN evaluations e ON e.id = (SELECT MAX(id) FROM evaluations WHERE cuyo_id = c.id)';

/**
 * Busca un cuyo que pertenezca al usuario (con el puntaje de su última evaluación).
 * Devuelve null si no existe o es de otro usuario.
 */
function find_cuyo(PDO $pdo, int $userId, int $cuyoId): ?array
{
    $stmt = $pdo->prepare(CUYO_SELECT . ' WHERE c.user_id = :user_id AND c.id = :id');
    $stmt->execute(['user_id' => $userId, 'id' => $cuyoId]);
    $row = $stmt->fetch();
    return $row ? format_cuyo($row) : null;
}

/**
 * Prepara un cuyo para el JSON: la foto (BLOB) se envía como data URL
 * ("data:image/jpeg;base64,...") para que la app la muestre y la guarde sin conexión.
 */
function format_cuyo(array $row): array
{
    $row['photo'] = $row['photo'] === null
        ? null
        : 'data:' . $row['photo_type'] . ';base64,' . base64_encode($row['photo']);
    unset($row['photo_type']);
    return $row;
}

<?php
// =========================================
// Endpoint: /api/cuyos  -> CRUD de los cuyos del usuario
// Requiere header: Authorization: Bearer <token>
//
// GET    /api/cuyos     -> Lista de cuyos (con el puntaje de su última evaluación)
// GET    /api/cuyos/5   -> Un cuyo
// POST   /api/cuyos     -> Crea     Body: { "name", "sex", "age_months", "weight_g", "photo"?, "client_id"? }
//                           photo: data URL de una imagen JPG/PNG/WEBP (máx. 512 KB); null la quita
//                           Si el client_id ya existe (reintento de la sincronización), devuelve 200 con el cuyo ya creado
// PUT    /api/cuyos/5   -> Actualiza (mismo body)
// DELETE /api/cuyos/5   -> Elimina el cuyo y sus evaluaciones
// (/api/cuyos/5 lo traduce .htaccess a cuyos.php?id=5)
// =========================================

require_once __DIR__ . '/helpers.php';
setup_api(['GET', 'POST', 'PUT', 'DELETE']);
require_once __DIR__ . '/config.php';

// Tamaño máximo de la foto (la app la envía recortada a 480x480, ~40 KB)
const MAX_PHOTO_BYTES = 512 * 1024;

$userId = require_auth($pdo);
$id = query_id();

match ($_SERVER['REQUEST_METHOD']) {
    'GET' => $id ? show_cuyo($pdo, $userId, $id) : list_cuyos($pdo, $userId),
    'POST' => create_cuyo($pdo, $userId),
    'PUT' => update_cuyo($pdo, $userId, require_query_id()),
    'DELETE' => delete_cuyo($pdo, $userId, require_query_id()),
};

// --- READ ---

function list_cuyos(PDO $pdo, int $userId): never
{
    $stmt = $pdo->prepare(CUYO_SELECT . ' WHERE c.user_id = :user_id ORDER BY c.name');
    $stmt->execute(['user_id' => $userId]);

    json_response(200, ['success' => true, 'cuyos' => array_map('format_cuyo', $stmt->fetchAll())]);
}

function show_cuyo(PDO $pdo, int $userId, int $id): never
{
    json_response(200, ['success' => true, 'cuyo' => require_cuyo($pdo, $userId, $id)]);
}

// --- CREATE ---

function create_cuyo(PDO $pdo, int $userId): never
{
    $data = read_json_body();
    $cuyo = validate_cuyo($data);
    $photo = parse_photo($data) ?? ['photo' => null, 'photo_type' => null];
    $clientId = client_id($data);

    // Reintento de una operación offline que ya se guardó: se devuelve el mismo cuyo, sin duplicarlo
    if ($clientId) {
        $stmt = $pdo->prepare('SELECT id FROM cuyos WHERE user_id = :user_id AND client_id = :client_id');
        $stmt->execute(['user_id' => $userId, 'client_id' => $clientId]);
        $existingId = $stmt->fetchColumn();
        if ($existingId) {
            json_response(200, ['success' => true, 'cuyo' => find_cuyo($pdo, $userId, (int) $existingId)]);
        }
    }

    $stmt = $pdo->prepare(
        'INSERT INTO cuyos (user_id, name, sex, age_months, weight_g, photo, photo_type, client_id)
         VALUES (:user_id, :name, :sex, :age_months, :weight_g, :photo, :photo_type, :client_id)'
    );
    $stmt->execute(['user_id' => $userId, ...$cuyo, ...$photo, 'client_id' => $clientId]);

    $newId = (int) $pdo->lastInsertId();
    json_response(201, ['success' => true, 'cuyo' => find_cuyo($pdo, $userId, $newId)]);
}

// --- UPDATE ---

function update_cuyo(PDO $pdo, int $userId, int $id): never
{
    require_cuyo($pdo, $userId, $id);
    $data = read_json_body();
    $cuyo = validate_cuyo($data);

    $stmt = $pdo->prepare(
        'UPDATE cuyos SET name = :name, sex = :sex, age_months = :age_months, weight_g = :weight_g
         WHERE id = :id'
    );
    $stmt->execute(['id' => $id, ...$cuyo]);

    // La foto solo cambia si viene en el cuerpo (así no hay que reenviarla en cada edición)
    $photo = parse_photo($data);
    if ($photo !== null) {
        $stmt = $pdo->prepare('UPDATE cuyos SET photo = :photo, photo_type = :photo_type WHERE id = :id');
        $stmt->execute(['id' => $id, ...$photo]);
    }

    json_response(200, ['success' => true, 'cuyo' => find_cuyo($pdo, $userId, $id)]);
}

// --- DELETE ---

function delete_cuyo(PDO $pdo, int $userId, int $id): never
{
    require_cuyo($pdo, $userId, $id);

    // Sus evaluaciones se borran solas por la FK con ON DELETE CASCADE
    $stmt = $pdo->prepare('DELETE FROM cuyos WHERE id = :id');
    $stmt->execute(['id' => $id]);

    json_response(200, ['success' => true, 'message' => 'Cuyo eliminado']);
}

// --- Auxiliares ---

/** Devuelve el cuyo o responde 404 si no existe / no es del usuario. */
function require_cuyo(PDO $pdo, int $userId, int $id): array
{
    return find_cuyo($pdo, $userId, $id) ?? error_response(404, 'El cuyo no existe');
}

/**
 * Lee el campo "photo" del cuerpo:
 * - no viene        -> null (no se toca la foto)
 * - viene en null   -> se quita la foto
 * - data URL válida -> bytes de la imagen + su tipo MIME
 * Se revisa que realmente sea una imagen (no basta con la extensión) y su tamaño.
 */
function parse_photo(array $data): ?array
{
    if (!array_key_exists('photo', $data)) {
        return null;
    }
    if ($data['photo'] === null) {
        return ['photo' => null, 'photo_type' => null];
    }

    $invalid = 'La foto debe ser una imagen JPG, PNG o WEBP de máximo 512 KB';
    if (!is_string($data['photo']) || !preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $data['photo'], $m)) {
        error_response(400, $invalid);
    }
    $bytes = base64_decode($m[2], true);
    if ($bytes === false || strlen($bytes) > MAX_PHOTO_BYTES) {
        error_response(400, $invalid);
    }
    $info = @getimagesizefromstring($bytes);
    if ($info === false || $info['mime'] !== $m[1]) {
        error_response(400, $invalid);
    }
    return ['photo' => $bytes, 'photo_type' => $m[1]];
}

/** Valida los datos del formulario. Responde 400 con todos los errores encontrados. */
function validate_cuyo(array $data): array
{
    $cuyo = [
        'name' => trim(body_string($data, 'name')),
        'sex' => $data['sex'] ?? '',
        'age_months' => filter_var($data['age_months'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 120]]),
        'weight_g' => filter_var($data['weight_g'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 50, 'max_range' => 3000]]),
    ];

    $errors = [];
    if ($cuyo['name'] === '' || mb_strlen($cuyo['name']) > 50) {
        $errors[] = 'El nombre es obligatorio (máx. 50 caracteres)';
    }
    if (!in_array($cuyo['sex'], ['macho', 'hembra'], true)) {
        $errors[] = 'El sexo debe ser macho o hembra';
    }
    if ($cuyo['age_months'] === false) {
        $errors[] = 'La edad debe estar entre 0 y 120 meses';
    }
    if ($cuyo['weight_g'] === false) {
        $errors[] = 'El peso debe estar entre 50 y 3000 gramos';
    }

    if ($errors) {
        error_response(400, implode('. ', $errors));
    }
    return $cuyo;
}

<?php
// =========================================
// Endpoint: GET /api/health  -> Estado del servicio web
// No requiere token. La app lo usa para probar la URL del servidor (Perfil -> Servidor).
// =========================================

require_once __DIR__ . '/helpers.php';
setup_api(['GET']);
require_once __DIR__ . '/config.php'; // si MySQL no responde, config.php ya contesta 500

// La base debe tener el esquema actual (sql/cuyo_app.sql). Una base de una versión anterior
// responde a "SELECT 1", pero la app fallaría después al usar tablas o columnas que no tiene.
$required = ['cuyos' => ['photo', 'client_id'], 'evaluations' => ['client_id'], 'user_tokens' => ['expires_at']];
$stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :table AND column_name = :column');
foreach ($required as $table => $columns) {
    foreach ($columns as $column) {
        $stmt->execute(['table' => $table, 'column' => $column]);
        if ((int) $stmt->fetchColumn() === 0) {
            json_response(503, [
                'success' => false,
                'database' => 'desactualizada',
                'message' => "La base de datos es de una versión anterior (falta {$table}.{$column}). Importa sql/cuyo_app.sql en phpMyAdmin.",
            ]);
        }
    }
}

json_response(200, [
    'success' => true,
    'service' => 'Cuyo Saludable API',
    'version' => API_VERSION,
    'database' => 'ok',
    'server_time' => date('c'),
]);

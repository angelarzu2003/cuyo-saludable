<?php
// =========================================
// Router para probar la API con el servidor de PHP (sin Apache):
//   CUYO_DB_NAME=cuyo_app_test php -S 127.0.0.1:8099 docs/auditoria/router-pruebas.php
// Imita las reglas de api/.htaccess y ejecuta los archivos REALES de api/ (sin copias parchadas).
// =========================================

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
// CUYO_API_DIR permite probar otra copia de la API (ej. la versión anterior, para comparar)
$api = getenv('CUYO_API_DIR') ?: dirname(__DIR__, 2) . '/api';

if (!preg_match('#^/proyecto/api/(.*)$#', $path, $m)) {
    http_response_code(404);
    return true;
}

$route = rtrim($m[1], '/');
$method = $_SERVER['REQUEST_METHOD'];
$routes = [
    '#^auth/login$#' => ['login.php', []],
    '#^auth/logout$#' => ['logout.php', []],
    '#^health$#' => ['health.php', []],
    '#^foods$#' => ['foods.php', []],
    '#^cuyos$#' => ['cuyos.php', []],
    '#^cuyos/([0-9]+)$#' => ['cuyos.php', ['id']],
    '#^evaluations$#' => ['evaluations.php', []],
    '#^evaluations/([0-9]+)$#' => ['evaluations.php', ['id']],
];
// Igual que el .htaccess: el historial de un cuyo es solo de lectura
if (in_array($method, ['GET', 'OPTIONS'], true)) {
    $routes['#^cuyos/([0-9]+)/evaluations$#'] = ['evaluations.php', ['cuyo_id']];
}

foreach ($routes as $regex => [$script, $params]) {
    if (preg_match($regex, $route, $mm)) {
        foreach ($params as $i => $name) {
            $_GET[$name] = $mm[$i + 1]; // como "cuyos.php?id=5" en el .htaccess
        }
        chdir($api);
        require $api . '/' . $script;
        return true;
    }
}
require $api . '/not_found.php';
return true;

<?php
// =========================================
// Endpoint: POST /api/auth/login  (login.php)
// Body (JSON): { "email": "demo@correo.com", "password": "123456" }
// =========================================

require_once __DIR__ . '/helpers.php';
setup_api(['POST']);
require_once __DIR__ . '/config.php';

// --- Leer y validar datos ---
$data = read_json_body();
$email = trim(body_string($data, 'email'));
// La contraseña NO se recorta: " 123456 " es otra contraseña distinta de "123456"
$password = body_string($data, 'password');

if ($email === '' || $password === '') {
    error_response(400, 'Email y password son obligatorios');
}

// --- Buscar usuario ---
$stmt = $pdo->prepare('SELECT id, name, email, password, status FROM users WHERE email = :email LIMIT 1');
$stmt->execute(['email' => $email]);
$user = $stmt->fetch();

// Mismo mensaje si no existe o si la contraseña falla (no revelamos cuál de los dos)
if (!$user || !password_verify($password, $user['password'])) {
    error_response(401, 'Credenciales inválidas');
}

if ((int) $user['status'] !== 1) {
    error_response(403, 'Usuario inactivo');
}

// --- Limpieza: los tokens vencidos de este usuario ya no sirven ---
$pdo->prepare('DELETE FROM user_tokens WHERE user_id = :user_id AND expires_at <= NOW()')->execute(['user_id' => $user['id']]);

// --- Generar token de sesión (válido 7 días) ---
$token = bin2hex(random_bytes(32));
$expiresAt = date('Y-m-d H:i:s', strtotime('+7 days'));

$stmt = $pdo->prepare('INSERT INTO user_tokens (user_id, token, expires_at) VALUES (:user_id, :token, :expires_at)');
$stmt->execute([
    'user_id' => $user['id'],
    'token' => $token,
    'expires_at' => $expiresAt,
]);

json_response(200, [
    'success' => true,
    'message' => 'Login exitoso',
    'token' => $token,
    'expires_at' => $expiresAt,
    'user' => [
        'id' => $user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
    ],
]);
